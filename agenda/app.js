// Agenda: tareas con vencimiento, calendario e informe diario.
// Las tareas se guardan con datos.js (Firebase compartido o, si no está configurado, el navegador).
(function () {
  const CLAVE_AJUSTES = 'agenda.ajustes.v1';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  // Mails del equipo (los mismos que autorizan las reglas de Firestore).
  const EQUIPO = ['l.marcellonaje@gmail.com', 's.martinnaje@gmail.com', 'najeingenieria@gmail.com'];

  const $ = (s) => document.querySelector(s);
  const el = (tag, clase, texto) => {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  };

  // ---------- Datos ----------
  const almacen = window.AgendaDatos;
  let tareas = [];
  let datosListos = false;
  let ajustes = Object.assign({ hora: '08:00', ultimoInforme: '', ver: 'mias' },
    JSON.parse(localStorage.getItem(CLAVE_AJUSTES) || '{}'));
  const guardarAjustes = () => localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(ajustes));

  // ---------- Personas ----------
  const yo = () => (almacen.yo ? almacen.yo() : '');
  const corto = (email) => (email || '').split('@')[0];
  // A quién le toca: el responsable o, si no tiene, quien la creó.
  const duenio = (t) => (t.responsable || t.creadorEmail || '').toLowerCase();
  const esMiaCreada = (t) => !almacen.compartida || !t.creadorEmail || t.creadorEmail === yo();

  // Tareas que se muestran según el selector "Ver".
  function visibles() {
    const v = ajustes.ver;
    if (v === 'todas') return tareas;
    if (v === 'mias') return yo() ? tareas.filter((t) => duenio(t) === yo()) : tareas;
    return tareas.filter((t) => duenio(t) === v);
  }

  function llenarSelectVer() {
    const sel = $('#ver');
    const opciones = [['mias', 'Mis tareas'], ['todas', 'Todo el equipo'],
      ...EQUIPO.filter((m) => m !== yo()).map((m) => [m, 'De ' + corto(m)])];
    if (!opciones.some(([v]) => v === ajustes.ver)) ajustes.ver = 'mias';
    sel.replaceChildren(...opciones.map(([v, txt]) => { const o = el('option', null, txt); o.value = v; return o; }));
    sel.value = ajustes.ver;
  }

  // Fechas como texto 'AAAA-MM-DD' en hora local
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const deIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const hoyIso = () => iso(new Date());
  const sumarDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const fechaLarga = (s) => {
    const d = deIso(s);
    return `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
  };
  const diasEntre = (a, b) => Math.round((deIso(b) - deIso(a)) / 864e5);

  const ordenar = (lista) => lista.slice().sort((a, b) =>
    (a.fecha || '9999').localeCompare(b.fecha || '9999') ||
    (a.hora || '99').localeCompare(b.hora || '99') ||
    ({ alta: 0, normal: 1, baja: 2 }[a.prioridad] - { alta: 0, normal: 1, baja: 2 }[b.prioridad]));

  function clasificar() {
    const hoy = hoyIso();
    const en7 = sumarDias(hoy, 7);
    const pend = ordenar(visibles().filter((t) => !t.hecha));
    return {
      vencidas: pend.filter((t) => t.fecha && t.fecha < hoy),
      hoy: pend.filter((t) => t.fecha === hoy),
      proximas: pend.filter((t) => t.fecha && t.fecha > hoy && t.fecha <= en7),
      sinFecha: pend.filter((t) => !t.fecha),
      total: pend.length,
    };
  }

  // ---------- Elemento de tarea ----------
  function itemTarea(t, { mostrarFecha = true } = {}) {
    const li = el('li', `tarea prio-${t.prioridad}${t.hecha ? ' hecha' : ''}`);
    const check = el('input');
    check.type = 'checkbox';
    check.checked = !!t.hecha;
    check.title = 'Marcar como hecha';
    check.addEventListener('change', () => almacen.actualizar(t.id, { hecha: check.checked }));
    li.appendChild(check);

    const cuerpo = el('button', 'tarea-cuerpo');
    cuerpo.type = 'button';
    cuerpo.appendChild(el('span', 'tarea-titulo', (t.privada ? '🔒 ' : '') + t.titulo));
    const meta = [];
    if (mostrarFecha && t.fecha) {
      const d = diasEntre(hoyIso(), t.fecha);
      meta.push(d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' :
        d < 0 ? `hace ${-d} días` : fechaLarga(t.fecha));
    }
    if (t.hora) meta.push(t.hora);
    if (duenio(t)) meta.push('👤 ' + (duenio(t) === yo() ? 'yo' : corto(duenio(t))));
    if (t.prioridad === 'alta') meta.push('prioridad alta');
    if (t.paraEzequiel) meta.push(t.ezListo ? '✅ Ezequiel: listo' : '📨 Ezequiel');
    if (meta.length) cuerpo.appendChild(el('span', 'tarea-meta', meta.join(' · ')));
    cuerpo.addEventListener('click', () => abrirForm(t));
    li.appendChild(cuerpo);
    return li;
  }

  function llenar(ul, lista, vacio, opts) {
    ul.replaceChildren(...(lista.length ? lista.map((t) => itemTarea(t, opts)) : [el('li', 'vacio', vacio)]));
  }

  // ---------- Informe ----------
  function renderInforme() {
    const c = clasificar();
    const h = new Date().getHours();
    $('#informe-saludo').textContent = h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    $('#informe-fecha').textContent = fechaLarga(hoyIso()).replace(/^./, (x) => x.toUpperCase());
    $('#informe-resumen').replaceChildren(
      ...[[c.vencidas.length, 'vencidas', 'vencido'], [c.hoy.length, 'para hoy', 'hoy'],
        [c.proximas.length, 'esta semana', 'proximas'], [c.total, 'pendientes', '']]
        .map(([n, txt, cls]) => { const d = el('div', `cifra ${cls}`); d.append(el('strong', null, n), el('span', null, txt)); return d; }));
    llenar($('#lista-vencidas'), c.vencidas, 'Nada vencido 🎉');
    llenar($('#lista-hoy'), c.hoy, 'Nada vence hoy', { mostrarFecha: false });
    llenar($('#lista-proximas'), c.proximas, 'Nada en los próximos días');
    llenar($('#lista-sinfecha'), c.sinFecha, 'Sin pendientes sueltos');
  }

  function textoInforme() {
    const c = clasificar();
    const partes = [];
    if (c.vencidas.length) partes.push(`${c.vencidas.length} vencida(s)`);
    if (c.hoy.length) partes.push(`${c.hoy.length} vence(n) hoy`);
    if (c.proximas.length) partes.push(`${c.proximas.length} en los próximos 7 días`);
    const detalle = [...c.vencidas, ...c.hoy].slice(0, 4).map((t) => `• ${t.titulo}`).join('\n');
    return (partes.length ? partes.join(', ') : `${c.total} pendiente(s), nada urgente`) + (detalle ? '\n' + detalle : '');
  }

  // ---------- Calendario ----------
  let calMes = new Date(); calMes.setDate(1);

  function renderCalendario() {
    const anio = calMes.getFullYear(), mes = calMes.getMonth();
    $('#cal-titulo').textContent = `${MESES[mes].replace(/^./, (x) => x.toUpperCase())} ${anio}`;
    const grilla = $('#cal-grilla');
    grilla.replaceChildren(...DIAS.map((d) => el('div', 'cal-dia-nombre', d)));

    const primero = new Date(anio, mes, 1);
    const inicio = new Date(anio, mes, 1 - ((primero.getDay() + 6) % 7));
    const hoy = hoyIso();
    const porFecha = {};
    ordenar(visibles()).forEach((t) => { if (t.fecha) (porFecha[t.fecha] ||= []).push(t); });

    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
      if (i === 35 && d.getMonth() !== mes) break;
      const f = iso(d);
      const celda = el('div', 'cal-celda' + (d.getMonth() !== mes ? ' fuera' : '') +
        (f === hoy ? ' es-hoy' : '') + (i % 7 >= 5 ? ' finde' : ''));
      const num = el('button', 'cal-num', d.getDate());
      num.type = 'button';
      num.title = 'Agregar tarea este día';
      num.addEventListener('click', () => abrirForm(null, f));
      celda.appendChild(num);
      (porFecha[f] || []).forEach((t) => {
        const chip = el('button', `chip prio-${t.prioridad}` + (t.hecha ? ' hecha' : '') +
          (!t.hecha && f < hoy ? ' atrasada' : ''), (t.privada ? '🔒 ' : '') + (t.hora ? t.hora + ' ' : '') + t.titulo);
        chip.type = 'button';
        chip.title = t.titulo + (duenio(t) ? '\n👤 ' + duenio(t) : '') + (t.notas ? '\n' + t.notas : '');
        chip.addEventListener('click', () => abrirForm(t));
        celda.appendChild(chip);
      });
      grilla.appendChild(celda);
    }
  }

  // ---------- Lista ----------
  function renderLista() {
    const q = $('#buscar').value.trim().toLowerCase();
    const filtro = $('#filtro').value;
    let lista = visibles().filter((t) => filtro === 'todas' || (filtro === 'hechas' ? t.hecha : !t.hecha));
    if (q) lista = lista.filter((t) => (t.titulo + ' ' + (t.notas || '')).toLowerCase().includes(q));
    llenar($('#lista-todas'), ordenar(lista), 'No hay tareas');
  }

  function render() { renderInforme(); renderCalendario(); renderLista(); }

  // ---------- Formulario ----------
  const dlg = $('#dlg-tarea');
  const form = $('#form-tarea');
  let editando = null;

  function llenarResponsables(actual) {
    const mails = [...EQUIPO];
    if (actual && !mails.includes(actual)) mails.push(actual);
    form.responsable.replaceChildren(
      ...(almacen.compartida ? [] : [Object.assign(el('option', null, 'Sin asignar'), { value: '' })]),
      ...mails.map((m) => Object.assign(el('option', null, m === yo() ? `${m} (yo)` : m), { value: m })));
    form.responsable.value = actual || '';
  }

  function abrirForm(t, fecha) {
    editando = t;
    form.reset();
    $('#dlg-titulo').textContent = t ? 'Editar tarea' : 'Nueva tarea';
    $('#btn-borrar').hidden = !t;
    form.titulo.value = t ? t.titulo : '';
    form.fecha.value = t ? t.fecha || '' : fecha || '';
    form.hora.value = t ? t.hora || '' : '';
    form.prioridad.value = t ? t.prioridad : 'normal';
    form.notas.value = t ? t.notas || '' : '';
    llenarResponsables(t ? duenio(t) : yo());
    form.privada.checked = !!(t && t.privada);
    // Solo quien creó la tarea puede hacerla privada o pública.
    const puedeCambiarPrivada = !t || esMiaCreada(t);
    form.privada.disabled = !puedeCambiarPrivada;
    $('#privada-ayuda').textContent = puedeCambiarPrivada
      ? 'Si la marcás, solo vos la ves (aunque se la asignes a otra persona).'
      : 'Solo quien creó la tarea puede cambiar esto.';
    $('#dlg-autor').textContent = t && (t.creadaPor || t.creadorEmail)
      ? `Creada por ${t.creadaPor || t.creadorEmail}${t.creadorEmail && t.creadaPor ? ' (' + t.creadorEmail + ')' : ''}` : '';
    form.dataset.ezequiel = '';
    $('#ez-estado').textContent = !t || !t.paraEzequiel ? ''
      : t.ezListo ? '✅ Ezequiel respondió que está lista.'
        : t.ezEnviada ? '📨 Enviada a Ezequiel. Se le recuerda todos los días a las 8 hasta que responda "listo".'
          : '⏳ Se le va a mandar a Ezequiel en unos minutos.';
    $('#btn-ezequiel').textContent = t && t.paraEzequiel && !t.ezListo ? '📨 Volver a mandar a Ezequiel' : '📨 Guardar y mandar a Ezequiel';
    dlg.showModal();
    form.titulo.focus();
  }

  form.addEventListener('submit', () => {
    const datos = {
      titulo: form.titulo.value.trim(), fecha: form.fecha.value, hora: form.hora.value,
      prioridad: form.prioridad.value, notas: form.notas.value.trim(),
      responsable: form.responsable.value,
    };
    if (!form.privada.disabled) datos.privada = form.privada.checked;
    // Botón "mandar a Ezequiel": el bot (GitHub Actions) la envía por Telegram y se la recuerda a las 8.
    if (form.dataset.ezequiel === '1') Object.assign(datos, { paraEzequiel: true, ezEnviada: false, ezListo: false, hecha: false });
    if (!datos.titulo) return;
    if (editando) almacen.actualizar(editando.id, datos);
    else almacen.agregar({ hecha: false, creada: hoyIso(), ...datos });
  });
  $('#btn-cancelar').addEventListener('click', () => dlg.close());
  $('#btn-ezequiel').addEventListener('click', () => {
    if (!form.titulo.value.trim()) { form.titulo.focus(); return; }
    form.dataset.ezequiel = '1';
    form.requestSubmit();
  });
  $('#btn-borrar').addEventListener('click', () => {
    if (editando && confirm(`¿Borrar "${editando.titulo}"?`)) {
      almacen.borrar(editando.id);
      dlg.close();
    }
  });
  $('#btn-nueva').addEventListener('click', () => abrirForm(null));

  // ---------- Navegación ----------
  document.querySelectorAll('.pestanas button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.pestanas button').forEach((x) => x.classList.toggle('activa', x === b));
    document.querySelectorAll('.vista').forEach((v) => v.classList.toggle('activa', v.id === 'vista-' + b.dataset.vista));
  }));
  $('#cal-ant').addEventListener('click', () => { calMes.setMonth(calMes.getMonth() - 1); renderCalendario(); });
  $('#cal-sig').addEventListener('click', () => { calMes.setMonth(calMes.getMonth() + 1); renderCalendario(); });
  $('#cal-hoy').addEventListener('click', () => { calMes = new Date(); calMes.setDate(1); renderCalendario(); });
  $('#buscar').addEventListener('input', renderLista);
  $('#filtro').addEventListener('change', renderLista);
  $('#ver').addEventListener('change', () => { ajustes.ver = $('#ver').value; guardarAjustes(); render(); });

  // ---------- Recordatorio de la mañana ----------
  const hInput = $('#hora-informe');
  hInput.value = ajustes.hora;
  hInput.addEventListener('change', () => { ajustes.hora = hInput.value || '08:00'; guardarAjustes(); });

  function estadoNotif() {
    const e = $('#notif-estado');
    if (!('Notification' in window)) { e.textContent = 'Este navegador no admite notificaciones. Usá la exportación .ics.'; return; }
    e.textContent = {
      granted: 'Notificaciones activas: recibirás el informe cada día a la hora elegida mientras la agenda esté abierta (puede quedar en una pestaña).',
      denied: 'Las notificaciones están bloqueadas en este navegador. Usá la exportación .ics para recibir avisos en tu calendario.',
      default: 'Activá las notificaciones para recibir el informe cada mañana.',
    }[Notification.permission];
    $('#btn-notif').hidden = Notification.permission === 'granted';
  }
  $('#btn-notif').addEventListener('click', () => Notification.requestPermission().then(estadoNotif));

  function enviarInforme() {
    ajustes.ultimoInforme = hoyIso(); guardarAjustes();
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('Agenda · informe del día', { body: textoInforme(), tag: 'informe-diario' });
      n.onclick = () => { window.focus(); document.querySelector('[data-vista="informe"]').click(); n.close(); };
    }
  }

  // Revisa cada minuto si ya pasó la hora del informe y todavía no se envió hoy.
  function revisarInforme() {
    if (!datosListos) return;
    const ahora = new Date();
    const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
    if (ajustes.ultimoInforme !== hoyIso() && hhmm >= ajustes.hora) enviarInforme();
    renderInforme(); // actualiza "vencidas / hoy" al cambiar el día
  }

  // ---------- Exportar .ics (avisos en el calendario del teléfono/computadora) ----------
  // Fecha y hora locales -> 'AAAAMMDDTHHMMSSZ' en UTC (requerido para alarmas absolutas)
  function utc(fecha, hora) {
    const d = deIso(fecha);
    const [h, m] = hora.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  }
  function escICS(s) { return String(s).replace(/[\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n'); }
  $('#btn-ics').addEventListener('click', () => {
    const [hh, mm] = ajustes.hora.split(':');
    const sello = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agenda//ES', 'CALSCALE:GREGORIAN'];
    visibles().filter((t) => !t.hecha && t.fecha).forEach((t) => {
      const f = t.fecha.replace(/-/g, '');
      lineas.push('BEGIN:VEVENT', `UID:${t.id}@agenda`, `DTSTAMP:${sello}`);
      if (t.hora) {
        const ini = f + 'T' + t.hora.replace(':', '') + '00';
        lineas.push(`DTSTART:${ini}`, `DTEND:${ini}`);
      } else {
        lineas.push(`DTSTART;VALUE=DATE:${f}`, `DTEND;VALUE=DATE:${sumarDias(t.fecha, 1).replace(/-/g, '')}`);
      }
      lineas.push(`SUMMARY:${escICS(t.titulo)}`);
      if (t.notas) lineas.push(`DESCRIPTION:${escICS(t.notas)}`);
      // Aviso el día del vencimiento a la hora del informe
      lineas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:Vence hoy: ${escICS(t.titulo)}`,
        t.hora ? `TRIGGER;VALUE=DATE-TIME:${utc(t.fecha, ajustes.hora)}` : `TRIGGER:PT${+hh}H${+mm}M`, 'END:VALARM', 'END:VEVENT');
    });
    lineas.push('END:VCALENDAR');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/calendar' }));
    a.download = 'agenda.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ---------- Inicio ----------
  llenarSelectVer();
  render();
  estadoNotif();
  almacen.iniciar((lista) => {
    tareas = lista;
    const primera = !datosListos;
    datosListos = true;
    llenarSelectVer(); // ya se sabe quién entró
    render();
    if (primera) revisarInforme();
  });
  setInterval(revisarInforme, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); revisarInforme(); } });
})();
