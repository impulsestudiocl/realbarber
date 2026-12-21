// Reservas de Real Barber Shop: datos del local y reglas de horas. Sin dependencias (navegador y node:test).
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Reservas = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  // PENDIENTE: confirmar con el local el WhatsApp, la dirección, el horario, los servicios y los precios (hoy son de ejemplo).
  const BARBERIA = {
    nombre: 'Real Barber Shop',
    instagram: 'https://www.instagram.com/realbarbershop.bellavista/',
    whatsapp: '56900000000',
    direccion: 'Barrio Bellavista, Santiago',
    horario: { dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' }, // dias: 0 = domingo
    horarioTexto: 'Lunes a sábado, 10:00 a 20:00',
    paso: 30, // minutos entre horas ofrecidas
    anticipacion: 60, // minutos mínimos para reservar el mismo día
    diasReserva: 14, // días hacia adelante que se ofrecen
    servicios: [
      { id: 'corte', nombre: 'Corte', detalle: 'Tijera o máquina, lavado y peinado', minutos: 45, precio: 12000 },
      { id: 'barba', nombre: 'Barba', detalle: 'Perfilado con navaja y toalla caliente', minutos: 30, precio: 8000 },
      { id: 'corte-barba', nombre: 'Corte + barba', detalle: 'El servicio completo', minutos: 75, precio: 18000 },
      { id: 'afeitado', nombre: 'Afeitado clásico', detalle: 'Navaja, espuma caliente y toalla', minutos: 30, precio: 10000 },
    ],
  };

  const pad = (n) => String(n).padStart(2, '0');
  const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const aHora = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const aFecha = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const servicio = (id) => BARBERIA.servicios.find((s) => s.id === id);
  const masCorto = BARBERIA.servicios.reduce((a, b) => (b.minutos < a.minutos ? b : a)).id;

  // shortcut: no descuenta horas ya tomadas (no hay backend); el local confirma por WhatsApp. Conectar a una agenda real si el local la usa.
  function horas(fecha, servicioId, ahora) {
    const s = servicio(servicioId);
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) return [];
    const dia = aFecha(fecha);
    if (iso(dia) !== fecha) return []; // fechas imposibles como 2026-02-31
    const h = BARBERIA.horario;
    const hoy = iso(ahora);
    if (fecha < hoy || !h.dias.includes(dia.getDay())) return [];
    const minimo = fecha === hoy ? ahora.getHours() * 60 + ahora.getMinutes() + BARBERIA.anticipacion : 0;
    const lista = [];
    for (let m = aMin(h.abre); m + s.minutos <= aMin(h.cierra); m += BARBERIA.paso) if (m >= minimo) lista.push(aHora(m));
    return lista;
  }

  // Días de los próximos `n` días corridos que abren y todavía tienen horas.
  function diasAbiertos(ahora, n) {
    const lista = [];
    const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    for (let i = 0; i < n; i++, d.setDate(d.getDate() + 1)) if (horas(iso(d), masCorto, ahora).length) lista.push(iso(d));
    return lista;
  }

  // Celular chileno normalizado a +569XXXXXXXX, o null.
  function telefono(t) {
    const n = String(t || '').replace(/\D/g, '').replace(/^56/, '');
    return /^9\d{8}$/.test(n) ? '+56' + n : null;
  }

  function validar(r, ahora) {
    const e = [];
    if (!servicio(r.servicio)) e.push('Elige un servicio.');
    else if (!diasAbiertos(ahora, BARBERIA.diasReserva).includes(r.fecha)) e.push('Elige un día disponible.');
    else if (!horas(r.fecha, r.servicio, ahora).includes(r.hora)) e.push('Elige una hora disponible.');
    if (!String(r.nombre || '').trim()) e.push('Escribe tu nombre.');
    if (!telefono(r.telefono)) e.push('Escribe un celular válido (+56 9 …).');
    return e;
  }

  const pesos = (n) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fechaLarga = (f) => aFecha(f).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

  function mensaje(r) {
    const s = servicio(r.servicio);
    return [
      `Hola ${BARBERIA.nombre}, quiero reservar una hora:`,
      `Servicio: ${s.nombre} (${pesos(s.precio)}, ${s.minutos} min)`,
      `Día: ${fechaLarga(r.fecha)}`,
      `Hora: ${r.hora}`,
      `Nombre: ${String(r.nombre).trim()}`,
      `Teléfono: ${telefono(r.telefono)}`,
    ].join('\n');
  }

  const linkWhatsApp = (r) => `https://wa.me/${BARBERIA.whatsapp}?text=${encodeURIComponent(mensaje(r))}`;

  return { BARBERIA, horas, diasAbiertos, telefono, validar, mensaje, linkWhatsApp, pesos, fechaLarga, aFecha, servicio };
});
