import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, Unpacker } from '../docs/vinci.js';

test('la respuesta real documentada tiene un CRC válido', () => {
  // fe 06 7e 01 00 00 0b 96: capturada de un robot por Dronakurl/vincibot
  const real = [0xfe, 6, 0x7e, 1, 0, 0, 0x0b, 0x96];
  assert.deepEqual([...pack([0x7e, 1, 0, 0])], real);
  assert.deepEqual(new Unpacker().push(real), [[0x7e, 1, 0, 0]]);
});
test('ida y vuelta con bytes escapados y trozos de 1 a 20', () => {
  for (let n = 1; n <= 250; n++) {
    const data = Array.from({ length: n }, (_, i) => (i * 7 + 0xfd) & 255), p = pack(data), u = new Unpacker(), got = [];
    for (let i = 0; i < p.length; i += (n % 20) + 1) got.push(...u.push(p.slice(i, i + (n % 20) + 1)));
    assert.deepEqual(got, [data]);
  }
});
test('descarta paquetes dañados y sigue', () => {
  const bad = pack([1, 2, 3]); bad[3] ^= 1;
  assert.deepEqual(new Unpacker().push([...bad, ...pack([9, 9])]), [[9, 9]]);
});
