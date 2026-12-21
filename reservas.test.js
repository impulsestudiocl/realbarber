const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./reservas.js');

const lunes = new Date(2026, 11, 21, 9, 0); // lunes 21-12-2026, 09:00

test('horas: horario, duración y anticipación', () => {
  const corte = R.horas('2026-12-21', 'corte', lunes);
  assert.equal(corte[0], '10:00');
  assert.equal(corte.at(-1), '19:00'); // 45 min: 19:30 se pasa de las 20:00
  assert.equal(R.horas('2026-12-21', 'corte-barba', lunes).at(-1), '18:30'); // 75 min
  assert.equal(R.horas('2026-12-21', 'barba', new Date(2026, 11, 21, 15, 10))[0], '16:30'); // 15:10 + 60 min
  assert.deepEqual(R.horas('2026-12-19', 'corte', lunes), []); // pasado
  assert.deepEqual(R.horas('2026-12-27', 'corte', lunes), []); // domingo
  assert.deepEqual(R.horas('2026-02-31', 'corte', lunes), []);
  assert.deepEqual(R.horas('2026-12-22', 'no-existe', lunes), []);
});

test('días abiertos: salta domingos y días sin horas', () => {
  const sabadoTarde = new Date(2026, 11, 19, 19, 30);
  assert.deepEqual(R.diasAbiertos(sabadoTarde, 9), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']);
});

test('validar y teléfono', () => {
  const ok = { servicio: 'corte', fecha: '2026-12-22', hora: '11:30', nombre: 'Ana', telefono: '9 1111 2222' };
  assert.deepEqual(R.validar(ok, lunes), []);
  assert.equal(R.validar({ ...ok, hora: '11:15' }, lunes).length, 1);
  assert.equal(R.validar({ ...ok, fecha: '2026-12-27' }, lunes).length, 1);
  assert.equal(R.validar({ ...ok, nombre: '  ' }, lunes).length, 1);
  assert.equal(R.validar({}, lunes).length, 3);
  assert.equal(R.telefono('+56 9 1111 2222'), '+56911112222');
  assert.equal(R.telefono('912345678'), '+56912345678');
  assert.equal(R.telefono('2 2222 3333'), null);
});

test('mensaje y link de WhatsApp', () => {
  const r = { servicio: 'corte-barba', fecha: '2026-12-22', hora: '11:30', nombre: ' Ana ', telefono: '+56 9 1111 2222' };
  const m = R.mensaje(r);
  assert.match(m, /Corte \+ barba \(\$18\.000, 75 min\)/);
  assert.match(m, /22 de diciembre/);
  assert.match(m, /Hora: 11:30/);
  assert.match(m, /Nombre: Ana\n/);
  assert.ok(R.linkWhatsApp(r).startsWith(`https://wa.me/${R.BARBERIA.whatsapp}?text=`));
  assert.equal(R.pesos(8000), '$8.000');
  assert.equal(R.pesos(124950), '$124.950');
});
