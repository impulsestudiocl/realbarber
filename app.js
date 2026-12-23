// Interfaz: servicios, formulario de reserva, mapa y herramientas WebMCP para agentes (p. ej. Claude en Chrome).
// Va aparte de escena.js para que todo funcione aunque el 3D no cargue.
(function () {
  const R = window.Reservas;
  const B = R.BARBERIA;
  const $ = (s) => document.querySelector(s);
  const form = $('#reserva');
  const ahora = () => new Date();

  $('#lista-servicios').innerHTML = B.servicios
    .map((s) => `<li><a href="#reservar" data-servicio="${s.id}"><h3>${s.nombre}</h3><span class="precio">${R.pesos(s.precio)}</span><p>${s.detalle}. ${s.minutos} min</p></a></li>`)
    .join('');
  $('#op-servicios').innerHTML = B.servicios
    .map((s) => `<label class="opcion"><input type="radio" name="servicio" value="${s.id}"><span><b>${s.nombre}</b><small>${s.minutos} min · ${R.pesos(s.precio)}</small></span></label>`)
    .join('');

  const datos = () => {
    const fd = new FormData(form);
    return { servicio: fd.get('servicio') || '', fecha: fd.get('fecha') || '', hora: fd.get('hora') || '', nombre: fd.get('nombre') || '', telefono: fd.get('telefono') || '' };
  };

  function pintarDias() {
    const elegido = datos().fecha;
    $('#op-dias').innerHTML = R.diasAbiertos(ahora(), B.diasReserva)
      .map((f) => {
        const d = R.aFecha(f);
        const dia = d.toLocaleDateString('es-CL', { weekday: 'short' }).replace('.', '');
        return `<label class="chip"><input type="radio" name="fecha" value="${f}" aria-label="${R.fechaLarga(f)}"${f === elegido ? ' checked' : ''}><span><small>${dia}</small>${d.getDate()}</span></label>`;
      })
      .join('');
  }

  function pintarHoras() {
    const { servicio, fecha, hora } = datos();
    if (!servicio || !fecha) {
      $('#op-horas').innerHTML = '<p class="nota">Elige servicio y día para ver las horas.</p>';
      return;
    }
    const lista = R.horas(fecha, servicio, ahora());
    const grupo = (titulo, hs) => (hs.length
      ? `<p class="turno">${titulo}</p><div class="chips">${hs.map((h) => `<label class="chip"><input type="radio" name="hora" value="${h}"${h === hora ? ' checked' : ''}><span>${h}</span></label>`).join('')}</div>`
      : '');
    $('#op-horas').innerHTML = lista.length
      ? grupo('Mañana', lista.filter((h) => h < '13:00')) + grupo('Tarde', lista.filter((h) => h >= '13:00'))
      : '<p class="nota">No quedan horas ese día. Prueba otro.</p>';
  }

  function pintarResumen() {
    const d = datos();
    const s = R.servicio(d.servicio);
    const falta = [!s && 'servicio', !d.fecha && 'día', !d.hora && 'hora'].filter(Boolean);
    $('#resumen').textContent = falta.length ? `Falta elegir ${falta.join(', ').replace(/, ([^,]*)$/, ' y $1')}.` : `${s.nombre}, ${R.fechaLarga(d.fecha)} a las ${d.hora}`;
    $('#total').textContent = s ? R.pesos(s.precio) : '';
  }

  pintarDias();
  pintarHoras();
  pintarResumen();

  // Tocar un servicio del tablero lo deja elegido en la reserva (el enlace hace el scroll).
  $('#lista-servicios').addEventListener('click', (e) => {
    const a = e.target.closest('[data-servicio]');
    if (!a) return;
    form.querySelector(`input[name=servicio][value="${a.dataset.servicio}"]`).checked = true;
    pintarHoras();
    pintarResumen();
  });

  form.addEventListener('change', (e) => {
    if (e.target.name === 'servicio' || e.target.name === 'fecha') pintarHoras();
    pintarResumen();
    $('#errores').textContent = '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = datos();
    const errores = R.validar(d, ahora());
    $('#errores').textContent = errores.join(' ');
    if (errores.length) return;
    window.open(R.linkWhatsApp(d), '_blank', 'noopener');
    $('#resumen').textContent = `Listo, ${d.nombre.trim()}. Envía el mensaje en WhatsApp y el local te confirma.`;
  });

  // Llena el formulario con datos ya validados (lo usa la herramienta para agentes).
  function rellenar(d) {
    form.querySelector(`input[name=servicio][value="${d.servicio}"]`).checked = true;
    pintarDias();
    form.querySelector(`input[name=fecha][value="${d.fecha}"]`).checked = true;
    pintarHoras();
    form.querySelector(`input[name=hora][value="${d.hora}"]`).checked = true;
    form.elements.nombre.value = d.nombre.trim();
    form.elements.telefono.value = d.telefono;
    pintarResumen();
    $('#errores').textContent = '';
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Mapa y datos del local
  $('#mapa').src = `https://www.google.com/maps?q=${encodeURIComponent(B.direccion)}&z=16&output=embed`;
  $('#como-llegar').href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(B.direccion)}`;
  $('#direccion').textContent = B.direccion;
  $('#horario').textContent = B.horarioTexto;
  $('#instagram').href = B.instagram;

  // Aparición de paneles al hacer scroll
  const aparecen = document.querySelectorAll('.hero > div, .lema blockquote, .tablero, .texto, .panel');
  aparecen.forEach((el) => el.classList.add('revela'));
  const io = new IntersectionObserver((entradas) => entradas.forEach((en) => en.isIntersecting && en.target.classList.add('visto')), { threshold: 0.15 });
  aparecen.forEach((el) => io.observe(el));

  // En el celular la barra de abajo se esconde mientras se llena la reserva
  new IntersectionObserver(([en]) => document.body.classList.toggle('reservando', en.isIntersecting), { rootMargin: '-25% 0px' }).observe(form);

  // El poste de barbero marca cuánto falta del recorrido
  const poste = $('.poste');
  const girar = () => poste.style.setProperty('--p', scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
  addEventListener('scroll', girar, { passive: true });
  girar();

  // WebMCP: agentes del navegador (Claude en Chrome u otros) pueden consultar y preparar la reserva.
  // La reserva nunca se envía sola: la persona pulsa «Confirmar por WhatsApp».
  const mc = navigator.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return;
  const texto = (o) => ({ content: [{ type: 'text', text: JSON.stringify(o) }] });
  const ids = B.servicios.map((s) => s.id);
  const herramientas = [
    {
      name: 'ver_servicios',
      description: `Servicios, precios (CLP), duración, dirección y horario de ${B.nombre}.`,
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => texto({ servicios: B.servicios, direccion: B.direccion, horario: B.horarioTexto, dias: R.diasAbiertos(ahora(), B.diasReserva) }),
    },
    {
      name: 'ver_horas_disponibles',
      description: 'Horas libres para un servicio en un día (YYYY-MM-DD).',
      inputSchema: {
        type: 'object',
        properties: { servicio: { type: 'string', enum: ids }, fecha: { type: 'string', description: 'YYYY-MM-DD' } },
        required: ['servicio', 'fecha'],
      },
      annotations: { readOnlyHint: true },
      execute: async ({ servicio, fecha }) => texto({ fecha, horas: R.horas(fecha, servicio, ahora()) }),
    },
    {
      name: 'preparar_reserva',
      description: 'Completa el formulario de reserva en la página. No envía nada: la persona debe pulsar «Confirmar por WhatsApp».',
      inputSchema: {
        type: 'object',
        properties: {
          servicio: { type: 'string', enum: ids },
          fecha: { type: 'string', description: 'YYYY-MM-DD' },
          hora: { type: 'string', description: 'HH:MM, de ver_horas_disponibles' },
          nombre: { type: 'string' },
          telefono: { type: 'string', description: 'Celular chileno, ej. +56 9 1234 5678' },
        },
        required: ['servicio', 'fecha', 'hora', 'nombre', 'telefono'],
      },
      execute: async (d) => {
        const r = { servicio: String(d.servicio || ''), fecha: String(d.fecha || ''), hora: String(d.hora || ''), nombre: String(d.nombre || ''), telefono: String(d.telefono || '') };
        const errores = R.validar(r, ahora());
        if (errores.length) return texto({ ok: false, errores });
        rellenar(r);
        return texto({ ok: true, mensaje: R.mensaje(r), siguiente: 'Pide a la persona que pulse «Confirmar por WhatsApp» y envíe el mensaje.' });
      },
    },
  ];
  herramientas.forEach((h) => {
    try {
      mc.registerTool(h);
    } catch (e) {
      console.warn('WebMCP:', h.name, e);
    }
  });
})();
