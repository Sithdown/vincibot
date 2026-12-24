// Conexión Bluetooth con VinciBot. Protocolo documentado por
// https://github.com/Dronakurl/vincibot (MIT) y contrastado con la web oficial.
export const UART = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const WRITE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const NOTIFY = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const pause = ms => new Promise(r => setTimeout(r, ms));

export function crc16(bytes, crc = 0xffff) {
  for (const b of bytes) {
    crc = ((crc >> 8) | (crc << 8)) & 0xffff;
    crc ^= b;
    crc ^= (crc & 0xff) >> 4;
    crc ^= (crc << 12) & 0xffff;
    crc ^= ((crc & 0xff) << 5) & 0xffff;
  }
  return crc;
}

// Paquete: FE | longitud | datos | CRC16, con FE y FD escapados.
export function pack(data) {
  if (data.length > 250) throw new Error('Comando demasiado largo (máximo 247 caracteres)');
  const body = [data.length + 2, ...data];
  const crc = crc16(body);
  const out = [0xfe];
  for (const b of [...body, crc >> 8, crc & 0xff]) {
    if (b === 0xfe) out.push(0xfd, 0xde);
    else if (b === 0xfd) out.push(0xfd, 0xdd);
    else out.push(b);
  }
  return Uint8Array.from(out);
}

// Como la web oficial: lo que no es ASCII viaja como \uXXXX.
export const toAscii = s => s.replace(/\r\n?/g, '\n').replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

export class Unpacker {
  raw = null;
  esc = false;
  push(bytes) {
    const found = [];
    for (let b of bytes) {
      if (b === 0xfe) { this.raw = []; this.esc = false; continue; }
      if (!this.raw) continue;
      if (b === 0xfd) { this.esc = true; continue; }
      if (this.esc) { b = b === 0xde ? 0xfe : 0xfd; this.esc = false; }
      this.raw.push(b);
      if (this.raw.length === this.raw[0] + 1) {
        const r = this.raw;
        this.raw = null;
        const crc = (r.at(-2) << 8) | r.at(-1);
        if (r.length > 3 && crc16(r.slice(0, -2)) === crc) found.push(r.slice(1, -2));
      }
    }
    return found;
  }
}

export class VinciBot extends EventTarget {
  device = null; tx = null; rx = null; firmware = null;
  #unpacker = new Unpacker();
  #waiting = null;      // respuesta pendiente: {match, resolve, reject}
  #writes = Promise.resolve();
  #queue = Promise.resolve();
  #last = ['', 0];
  #epoch = 0;           // cambia al detener: anula lo que hubiera en cola

  get connected() { return !!this.tx && !!this.device?.gatt.connected; }
  #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  #log(text) { this.#emit('log', text); }

  async connect() {
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [UART] }, { namePrefix: 'VinciBot' }],
      optionalServices: [UART],
    });
    this.#log(`Elegido: ${this.device.name}`);
    this.device.removeEventListener('gattserverdisconnected', this.#onGone);
    this.device.addEventListener('gattserverdisconnected', this.#onGone);
    try {
      const gatt = await this.device.gatt.connect();
      const service = await gatt.getPrimaryService(UART);
      this.rx = await service.getCharacteristic(NOTIFY);
      const tx = await service.getCharacteristic(WRITE);
      this.#unpacker = new Unpacker();
      this.rx.removeEventListener('characteristicvaluechanged', this.#onData);
      this.rx.addEventListener('characteristicvaluechanged', this.#onData);
      await this.rx.startNotifications();
      this.tx = tx;
      this.#log('Canal Bluetooth abierto');
      // La web oficial espera hasta 4 s y repite una vez: el robot tarda unos 3 s en saludar.
      if (!await this.#askTwice([0x7e, 2, 2, 0, 0], d => d[0] === 0x7e, 4500)) this.#log('Aviso: sin respuesta al saludo');
      const v = await this.#askTwice([1, 1], d => d[0] === 1 && d.length >= 5, 3500);
      this.firmware = v ? v.slice(2, 5).join('.') : null;
      this.#log(`Firmware: ${this.firmware ?? 'sin respuesta'}`);
    } catch (e) {
      this.disconnect();
      throw e;
    }
  }

  disconnect() {
    if (this.device?.gatt.connected) this.device.gatt.disconnect();
    else this.#onGone();
  }

  #onGone = () => {
    this.tx = null;
    this.#cancel('Conexión perdida');
    this.#emit('gone');
  };

  #cancel(why) {
    this.#epoch++;
    this.#waiting?.reject(new Error(why));
    this.#waiting = null;
  }

  #onData = e => {
    const v = e.target.value;
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    // El robot repite cada mensaje: se descarta la copia inmediata.
    const key = bytes.join(), now = performance.now();
    const copy = key === this.#last[0] && now - this.#last[1] < 60;
    this.#last = [key, now];
    if (copy) return;
    for (const d of this.#unpacker.push(bytes)) {
      if (d[0] === 0x74 && d.length >= 16) {
        this.#emit('sensors', {
          light: [d[1], d[2]], line: d.slice(3, 8), sound: d[8],
          color: d.slice(9, 12), distance: ((d[12] << 8) | d[13]) / 10, volume: d[14],
        });
      } else if (this.#waiting?.match(d)) {
        this.#waiting.resolve(d);
      } else if (d[0] !== 0x70 && d[0] !== 0x87) { // 0x87: aviso periódico con el tipo de robot
        this.#log(`Mensaje sin interpretar: ${d.map(b => b.toString(16).padStart(2, '0')).join(' ')}`);
      }
    }
  };

  #send(data) {
    const packet = pack(data);
    const job = this.#writes.then(async () => {
      if (!this.tx) throw new Error('No hay conexión con el robot');
      for (let i = 0; i < packet.length; i += 20) {
        // Antes del último trozo se olvida el mensaje anterior: la respuesta puede ser idéntica y no es una copia.
        if (i + 20 >= packet.length) this.#last = ['', 0];
        await this.tx.writeValueWithResponse(packet.slice(i, i + 20));
      }
    });
    this.#writes = job.catch(() => {});
    return job;
  }

  // Envía y espera; devuelve null si no hay respuesta a tiempo.
  async #ask(data, match, timeout) {
    let timer, entry;
    const answer = new Promise((resolve, reject) => {
      entry = { match, resolve, reject };
      this.#waiting = entry;
      timer = setTimeout(() => resolve(null), timeout);
    });
    answer.catch(() => {});
    try {
      await this.#send(data);
      return await answer;
    } finally {
      clearTimeout(timer);
      if (this.#waiting === entry) this.#waiting = null;
    }
  }

  async #askTwice(data, match, timeout) {
    return await this.#ask(data, match, timeout) ?? await this.#ask(data, match, timeout);
  }

  // Lee un archivo del robot por trozos. Devuelve null si no existe.
  async readFile(path, progress = () => {}) {
    const cut = path.lastIndexOf('/'), dir = path.slice(0, cut) || '/', name = path.slice(cut + 1);
    if (await this.run(`'${name}' in __import__('uos').listdir('${dir}')`, 255) !== 'True') return null;
    const size = Number(await this.run(`__import__('uos').stat('${path}')[6]`, 255));
    if (!Number.isInteger(size)) throw new Error('El robot no ha dado el tamaño del archivo');
    const bytes = [];
    while (bytes.length < size) {
      const hex = await this.run(`__import__('ubinascii').hexlify(open('${path}','rb').read()[${bytes.length}:${bytes.length + 90}]).decode()`, 255);
      if (!/^([0-9a-f]{2})+$/.test(hex)) throw new Error('El robot no ha devuelto el contenido del archivo');
      for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
      progress(bytes.length / size);
    }
    return new TextDecoder().decode(Uint8Array.from(bytes));
  }

  // Graba un archivo igual que la web oficial: parar, crear con su tamaño y enviar bloques.
  async writeFile(path, source, progress = () => {}) {
    const text = toAscii(source), bytes = new TextEncoder().encode(text), n = bytes.length;
    if (!n) throw new Error('El archivo está vacío');
    this.#log(`Grabando ${path} (${n} bytes)`);
    await this.#send([132]);
    await pause(1000);
    const step = async (data, type, what) => {
      const d = await this.#ask(data, a => a[0] === type, 6000);
      if (!d) throw new Error(`${what}: el robot no ha respondido`);
      if (d[3]) throw new Error(`${what}: error ${d[3]}`);
    };
    await step([117, 112, 80, n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...new TextEncoder().encode(path)], 117, 'Crear el archivo');
    for (let i = 0, at = 0; at < n; i++, at += 240) {
      const part = bytes.slice(at, at + 240);
      await step([118, 112, 81, i >> 8, i & 255, part.length, ...part], 118, `Bloque ${i + 1}`);
      progress(Math.min(1, (at + 240) / n));
    }
    this.#log('Grabación enviada');
    return text;
  }

  // Ejecuta una orden de MicroPython y devuelve su resultado como texto.
  // Con quiet no se anota en el registro (para consultas repetidas).
  run(code, seq = 0, timeout = 10000, quiet = false) {
    const epoch = this.#epoch;
    const job = this.#queue.then(async () => {
      if (epoch !== this.#epoch) throw new Error('Detenido');
      if (/[^\x20-\x7e]/.test(code)) throw new Error('Usa una sola línea, sin tildes ni eñes');
      if (!quiet) this.#log(`> ${code}`);
      const d = await this.#ask([0x70, 0, seq, ...new TextEncoder().encode(code)], a => a[0] === 0x70 && a[2] === seq, timeout);
      if (!d) throw new Error('El robot no ha respondido a tiempo');
      const text = new TextDecoder().decode(Uint8Array.from(d.slice(4)));
      if (!quiet || d[3] !== 0) this.#log(`< ${d[3] === 0 ? 'OK' : 'ERROR ' + d[3]} ${text}`);
      if (d[3] !== 0) throw new Error(`El robot ha rechazado la orden (${text || d[3]})`);
      await pause(80);
      return text;
    });
    this.#queue = job.catch(() => {});
    return job;
  }

  // Parada: el mismo mensaje que el botón rojo de la web oficial, y después las órdenes de paro.
  async stop() {
    this.#cancel('Detenido');
    this.#log('> PARAR');
    await this.#send([132]);
    await pause(150);
    const fails = [];
    for (const [code, seq] of [['motion.stop_moving()', 3], ['audio.play_stop()', 38]]) {
      try { await this.run(code, seq, 3000); } catch (e) { fails.push(e.message); }
    }
    if (fails.length) throw new Error(`Parada enviada, pero sin confirmar: ${fails[0]}`);
  }
}
