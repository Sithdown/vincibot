// Robot falso para probar la página en el navegador sin Bluetooth: install(await import("./vinci.js"))
export async function install(lib) {
  const { pack, Unpacker } = lib;
  const R = { files: { '/main.py': '# programa antiguo ñ\nprint(1)\n' }, sent: [], bad: 0, corrupt: false, noread: false, compileFail: false, greet: 0, reject: null, delay: () => 2, ir: [] };
  let cur = null;
  const u = new Unpacker(), rx = new EventTarget(), enc = new TextEncoder();
  rx.startNotifications = async () => {};
  const emit = d => { const p = pack(d); for (let i = 0; i < p.length; i += 20) for (let k = 0; k < 2; k++) { rx.value = new DataView(p.slice(i, i + 20).buffer); rx.dispatchEvent(new Event('characteristicvaluechanged')); } };
  const run = c => {
    let m;
    if (R.reject?.test(c)) throw 1;
    if (/get_ir_code/.test(c)) return String(R.ir.shift() ?? 0);
    if (/get_version/.test(c)) return R.files['/extention/lego_motor.py']?.match(/version = ([\d.]+)/)[1] ?? 'None';
    if (/^compile/.test(c)) { if (R.compileFail && /open/.test(c)) throw 1; return '<code>'; }
    if (R.noread && /open|listdir\('\/'\)/.test(c)) throw 1;
    if (m = c.match(/^'(.+)' in .*listdir\('(.*)'\)$/)) return m[2].replace(/\/$/, '') + '/' + m[1] in R.files ? 'True' : 'False';
    if (m = c.match(/stat\('(.+)'\)\[6\]/)) return String(enc.encode(R.files[m[1]]).length);
    if (m = c.match(/open\('(.+)','rb'\)\.read\(\)\[(\d+):(\d+)\]/)) return [...enc.encode(R.files[m[1]]).slice(+m[2], +m[3])].map(b => b.toString(16).padStart(2, '0')).join('');
    if (m = c.match(/remove\('(.+)'\)/)) delete R.files[m[1]];
    return 'None';
  };
  const tx = { busy: false, async writeValueWithResponse(c) {
    if (this.busy) throw Error('GATT ocupado');
    if (c.length > 20) throw Error('trozo demasiado largo');
    this.busy = true; await null; this.busy = false;
    for (const d of u.push(c)) {
      if (d[0] === 0x7e) { R.greet++; setTimeout(() => emit([0x7e, 1, 0, 0]), 3100); }
      else if (d[0] === 1) emit([1, 1, 1, 2, 0]);
      else if (d[0] === 132) R.sent.push('STOP');
      else if (d[0] === 117) { cur = { n: d[3] * 2 ** 24 + (d[4] << 16) + (d[5] << 8) + d[6], path: String.fromCharCode(...d.slice(7)), b: [], i: 0 }; R.files[cur.path] = ''; emit([117, 112, 80, 0]); }
      else if (d[0] === 118) {
        const ok = ((d[3] << 8) | d[4]) === cur.i++ && d[5] === d.length - 6;
        if (!ok) R.bad++;
        cur.b.push(...d.slice(6));
        if (cur.b.length === cur.n) R.files[cur.path] = new TextDecoder().decode(Uint8Array.from(cur.b)) + (R.corrupt ? 'x' : '');
        emit([118, 112, 81, ok ? 0 : 1]);
      } else if (d[0] === 0x70) {
        const code = String.fromCharCode(...d.slice(3)); R.sent.push(code);
        let r, s = 0; try { r = run(code); } catch { r = 'exec error'; s = 255; }
        setTimeout(() => emit([0x70, 0, d[2], s, ...enc.encode(r)]), R.delay(code));
      }
    }
  } };
  const dev = new EventTarget();
  dev.name = 'VinciBot_SIM';
  dev.gatt = { connected: false,
    async connect() { this.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async id => id.startsWith('6e400003') ? rx : tx }) }; },
    disconnect() { this.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); } };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => dev } });
  return R;
}
