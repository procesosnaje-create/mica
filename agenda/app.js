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
  let ajustes = Object.assign({ hora: '08:00', ultimoInforme: '', ver: 'mias', categoria: '', calModo: 'mes' },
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
    let lista = tareas;
    if (v === 'mias') lista = yo() ? tareas.filter((t) => duenio(t) === yo()) : tareas;
    else if (v !== 'todas') lista = tareas.filter((t) => duenio(t) === v);
    if (ajustes.categoria) lista = lista.filter((t) => normCat(t.categoria) === ajustes.categoria);
    return lista;
  }

  // ---------- Categorías ----------
  const PALETA = ['#3d6b5e', '#2f6fb0', '#8a4fb5', '#c0587e', '#c97a1e', '#5a8a2b', '#1f8a8a', '#7a6a55'];
  const normCat = (c) => (c || '').trim().toLowerCase();
  function colorCategoria(c) {
    const n = normCat(c);
    if (!n) return '';
    let h = 0;
    for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETA[h % PALETA.length];
  }
  // Nombres de categoría en uso (con la mayúscula con que se escribieron primero).
  function categorias() {
    const m = new Map();
    tareas.forEach((t) => { const n = normCat(t.categoria); if (n && !m.has(n)) m.set(n, t.categoria.trim()); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }
  function llenarCategorias() {
    const cats = categorias();
    const sel = $('#cat-filtro');
    if (ajustes.categoria && !cats.some(([n]) => n === ajustes.categoria)) ajustes.categoria = '';
    sel.replaceChildren(Object.assign(el('option', null, 'Todas'), { value: '' }),
      ...cats.map(([n, txt]) => Object.assign(el('option', null, txt), { value: n })));
    sel.value = ajustes.categoria;
    $('#lista-categorias').replaceChildren(...cats.map(([, txt]) => Object.assign(el('option'), { value: txt })));
  }
  function puntoCategoria(t) {
    const c = colorCategoria(t.categoria);
    if (!c) return null;
    const p = el('span', 'cat-punto', t.categoria.trim());
    p.style.setProperty('--cat', c);
    return p;
  }

  // ---------- Repetición ----------
  const REPETIR = { diaria: 'todos los días', habiles: 'días hábiles', semanal: 'cada semana',
    quincenal: 'cada 2 semanas', mensual: 'cada mes', anual: 'cada año' };
  function siguienteFecha(fecha, repetir, diaOriginal) {
    const d = deIso(fecha);
    if (repetir === 'diaria') d.setDate(d.getDate() + 1);
    else if (repetir === 'habiles') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
    else if (repetir === 'semanal') d.setDate(d.getDate() + 7);
    else if (repetir === 'quincenal') d.setDate(d.getDate() + 14);
    else if (repetir === 'mensual' || repetir === 'anual') {
      // Mantiene el día del mes (si el mes es más corto, usa el último día).
      const dia = diaOriginal || d.getDate();
      const meses = repetir === 'mensual' ? 1 : 12;
      const destino = new Date(d.getFullYear(), d.getMonth() + meses, 1);
      const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
      destino.setDate(Math.min(dia, ultimo));
      return iso(destino);
    }
    return iso(d);
  }
  // Al terminar una tarea que se repite, crea la próxima (una sola vez).
  function marcarHecha(t, hecha) {
    const cambios = { hecha };
    if (hecha && t.repetir && t.fecha && !t.siguienteCreada) {
      cambios.siguienteCreada = true;
      const diaOriginal = t.diaOriginal || deIso(t.fecha).getDate();
      let prox = siguienteFecha(t.fecha, t.repetir, diaOriginal);
      // Si estaba atrasada, salta a la primera fecha desde hoy.
      while (prox < hoyIso()) prox = siguienteFecha(prox, t.repetir, diaOriginal);
      const copia = {};
      ['titulo', 'hora', 'prioridad', 'notas', 'responsable', 'privada', 'visiblePara', 'categoria', 'repetir', 'avisar']
        .forEach((k) => { if (t[k] !== undefined) copia[k] = t[k]; });
      copia.subtareas = (t.subtareas || []).map((x) => ({ texto: x.texto, hecha: false }));
      almacen.agregar({ ...copia, fecha: prox, diaOriginal, hecha: false, creada: hoyIso() });
    }
    almacen.actualizar(t.id, cambios);
  }

  // ---------- Quién ve cada tarea ----------
  // privada false: todo el equipo. privada true: quien la creó y los mails de visiblePara.
  const iconoVis = (t) => (!t.privada ? '' : (t.visiblePara || []).length ? '👁 ' : '🔒 ');
  function modoVis(t) { return !t || !t.privada ? 'equipo' : (t.visiblePara || []).length ? 'elegidas' : 'yo'; }
  function renderPersonas(elegidas) {
    $('#vis-personas').replaceChildren(...EQUIPO.filter((m) => m !== yo()).map((m) => {
      const l = el('label', 'check');
      const c = el('input');
      c.type = 'checkbox';
      c.value = m;
      c.checked = elegidas.includes(m);
      l.append(c, ' ' + m);
      return l;
    }));
  }
  function actualizarVis() {
    const modo = form.vis.value;
    $('#vis-personas').hidden = modo !== 'elegidas';
    // Al elegir personas, se marca sola la responsable (si no soy yo).
    const resp = form.responsable.value;
    if (modo === 'elegidas' && resp && resp !== yo()) {
      const c = $(`#vis-personas input[value="${CSS.escape(resp)}"]`);
      if (c) c.checked = true;
    }
    const fs = $('#visibilidad');
    $('#privada-ayuda').textContent = fs.disabled ? 'Solo quien creó la tarea puede cambiar quién la ve.'
      : modo === 'equipo' ? 'La ven todas las personas del equipo.'
        : modo === 'yo' ? 'Solo vos la ves, aunque se la asignes a otra persona.'
          : 'La ven vos y las personas que marques. Ellas también pueden editarla y marcarla como hecha.';
  }

  // ---------- Posponer ----------
  function posponer(t, dias) {
    const hoy = hoyIso();
    const base = dias === 1 ? hoy : (t.fecha && t.fecha > hoy ? t.fecha : hoy);
    almacen.actualizar(t.id, { fecha: sumarDias(base, dias) });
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
      // Próximos 7 días, más las que tienen "avisarme antes" y ya entraron en su aviso.
      proximas: pend.filter((t) => t.fecha && t.fecha > hoy &&
        (t.fecha <= en7 || diasEntre(hoy, t.fecha) <= Number(t.avisar || 0))),
      avisos: pend.filter((t) => t.fecha && t.fecha > hoy && Number(t.avisar || 0) > 0 &&
        diasEntre(hoy, t.fecha) <= Number(t.avisar)),
      sinFecha: pend.filter((t) => !t.fecha),
      total: pend.length,
    };
  }

  // ---------- Elemento de tarea ----------
  function itemTarea(t, { mostrarFecha = true } = {}) {
    const li = el('li', `tarea prio-${t.prioridad}${t.hecha ? ' hecha' : ''}`);
    if (colorCategoria(t.categoria)) li.style.setProperty('--cat', colorCategoria(t.categoria));
    const check = el('input');
    check.type = 'checkbox';
    check.checked = !!t.hecha;
    check.title = 'Marcar como hecha';
    check.addEventListener('change', () => marcarHecha(t, check.checked));
    li.appendChild(check);

    const cuerpo = el('button', 'tarea-cuerpo');
    cuerpo.type = 'button';
    const tit = el('span', 'tarea-titulo', iconoVis(t) + t.titulo);
    const punto = puntoCategoria(t);
    if (punto) tit.append(' ', punto);
    cuerpo.appendChild(tit);
    const meta = [];
    if (mostrarFecha && t.fecha) {
      const d = diasEntre(hoyIso(), t.fecha);
      meta.push(d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' :
        d < 0 ? `hace ${-d} días` : fechaLarga(t.fecha));
    }
    if (t.hora) meta.push(t.hora);
    if (duenio(t)) meta.push('👤 ' + (duenio(t) === yo() ? 'yo' : corto(duenio(t))));
    if (t.prioridad === 'alta') meta.push('prioridad alta');
    if (t.privada && (t.visiblePara || []).length) meta.push('👁 ' + t.visiblePara.map(corto).join(', '));
    if (t.repetir) meta.push('🔁 ' + REPETIR[t.repetir]);
    if (Number(t.avisar) > 0 && !t.hecha && t.fecha && t.fecha > hoyIso()) meta.push(`⏰ aviso ${t.avisar} día(s) antes`);
    const subs = t.subtareas || [];
    if (subs.length) meta.push(`☑ ${subs.filter((x) => x.hecha).length}/${subs.length}`);
    if (t.paraEzequiel) meta.push(t.ezListo ? '✅ Ezequiel: listo' : '📨 Ezequiel');
    if (meta.length) cuerpo.appendChild(el('span', 'tarea-meta', meta.join(' · ')));
    cuerpo.addEventListener('click', () => abrirForm(t));
    li.appendChild(cuerpo);

    if (!t.hecha) {
      const acc = el('span', 'posponer');
      [['Mañana', 1, 'Pasar a mañana'], ['+1 sem', 7, 'Posponer una semana']].forEach(([txt, n, ayuda]) => {
        const b = el('button', null, txt);
        b.type = 'button';
        b.title = ayuda;
        b.addEventListener('click', () => posponer(t, n));
        acc.appendChild(b);
      });
      li.appendChild(acc);
    }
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
        [c.proximas.length, 'próximas', 'proximas'], [c.total, 'pendientes', '']]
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
    if (c.proximas.length) partes.push(`${c.proximas.length} en los próximos días`);
    const detalle = [...c.vencidas, ...c.hoy].slice(0, 4).map((t) => `• ${t.titulo}`)
      .concat(c.avisos.slice(0, 3).map((t) => `⏰ ${t.titulo}: vence en ${diasEntre(hoyIso(), t.fecha)} día(s)`))
      .join('\n');
    return (partes.length ? partes.join(', ') : `${c.total} pendiente(s), nada urgente`) + (detalle ? '\n' + detalle : '');
  }

  // ---------- Calendario (mes o semana, con arrastrar y soltar) ----------
  let calFecha = new Date();

  function chipTarea(t, f, hoy) {
    const chip = el('button', `chip prio-${t.prioridad}` + (t.hecha ? ' hecha' : '') +
      (!t.hecha && f < hoy ? ' atrasada' : ''),
      (t.prioridad === 'alta' ? '! ' : '') + iconoVis(t) + (t.repetir ? '🔁 ' : '') +
      (t.hora ? t.hora + ' ' : '') + t.titulo);
    chip.type = 'button';
    const c = colorCategoria(t.categoria);
    if (c) chip.style.setProperty('--cat', c);
    chip.title = t.titulo + (t.categoria ? '\n🏷 ' + t.categoria : '') + (duenio(t) ? '\n👤 ' + duenio(t) : '') +
      (t.notas ? '\n' + t.notas : '');
    chip.draggable = true;
    chip.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', t.id);
      e.dataTransfer.effectAllowed = 'move';
      chip.classList.add('arrastrando');
    });
    chip.addEventListener('dragend', () => chip.classList.remove('arrastrando'));
    chip.addEventListener('click', () => abrirForm(t));
    return chip;
  }

  function celdaDia(d, f, hoy, porFecha, clases) {
    const celda = el('div', 'cal-celda ' + clases + (f === hoy ? ' es-hoy' : '') +
      ((d.getDay() + 6) % 7 >= 5 ? ' finde' : ''));
    const num = el('button', 'cal-num', d.getDate());
    num.type = 'button';
    num.title = 'Agregar tarea este día';
    num.addEventListener('click', () => abrirForm(null, f));
    celda.appendChild(num);
    (porFecha[f] || []).forEach((t) => celda.appendChild(chipTarea(t, f, hoy)));
    // Soltar una tarea acá le cambia la fecha.
    celda.addEventListener('dragover', (e) => { e.preventDefault(); celda.classList.add('soltar'); });
    celda.addEventListener('dragleave', () => celda.classList.remove('soltar'));
    celda.addEventListener('drop', (e) => {
      e.preventDefault();
      celda.classList.remove('soltar');
      const id = e.dataTransfer.getData('text/plain');
      const t = tareas.find((x) => x.id === id);
      if (t && t.fecha !== f) almacen.actualizar(id, { fecha: f });
    });
    return celda;
  }

  function renderCalendario() {
    const semana = ajustes.calModo === 'semana';
    document.querySelectorAll('.segmento button').forEach((b) => b.classList.toggle('activa', b.dataset.modo === ajustes.calModo));
    const grilla = $('#cal-grilla');
    grilla.classList.toggle('modo-semana', semana);
    grilla.replaceChildren(...DIAS.map((d) => el('div', 'cal-dia-nombre', d)));
    const hoy = hoyIso();
    const porFecha = {};
    ordenar(visibles()).forEach((t) => { if (t.fecha) (porFecha[t.fecha] ||= []).push(t); });
    const anio = calFecha.getFullYear(), mes = calFecha.getMonth();

    if (semana) {
      const lunes = new Date(anio, mes, calFecha.getDate() - ((calFecha.getDay() + 6) % 7));
      const domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);
      $('#cal-titulo').textContent = `${lunes.getDate()} ${MESES[lunes.getMonth()].slice(0, 3)} – ` +
        `${domingo.getDate()} ${MESES[domingo.getMonth()].slice(0, 3)} ${domingo.getFullYear()}`;
      for (let i = 0; i < 7; i++) {
        const d = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
        grilla.appendChild(celdaDia(d, iso(d), hoy, porFecha, ''));
      }
      return;
    }

    $('#cal-titulo').textContent = `${MESES[mes].replace(/^./, (x) => x.toUpperCase())} ${anio}`;
    const primero = new Date(anio, mes, 1);
    const inicio = new Date(anio, mes, 1 - ((primero.getDay() + 6) % 7));
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
      if (i === 35 && d.getMonth() !== mes) break;
      grilla.appendChild(celdaDia(d, iso(d), hoy, porFecha, d.getMonth() !== mes ? 'fuera' : ''));
    }
  }

  function moverCalendario(paso) {
    if (ajustes.calModo === 'semana') calFecha.setDate(calFecha.getDate() + 7 * paso);
    else calFecha = new Date(calFecha.getFullYear(), calFecha.getMonth() + paso, 1);
    renderCalendario();
  }

  // ---------- Lista ----------
  function renderLista() {
    const q = $('#buscar').value.trim().toLowerCase();
    const filtro = $('#filtro').value;
    let lista = visibles().filter((t) => filtro === 'todas' || (filtro === 'hechas' ? t.hecha : !t.hecha));
    if (q) lista = lista.filter((t) => (t.titulo + ' ' + (t.notas || '') + ' ' + (t.categoria || '')).toLowerCase().includes(q));
    llenar($('#lista-todas'), ordenar(lista), 'No hay tareas');
  }

  function render() { llenarCategorias(); renderInforme(); renderCalendario(); renderLista(); }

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
    form.categoria.value = t ? t.categoria || '' : (ajustes.categoria ? (categorias().find(([n]) => n === ajustes.categoria) || [, ''])[1] : '');
    form.repetir.value = t ? t.repetir || '' : '';
    form.avisar.value = t ? String(t.avisar || 0) : '0';
    subsEdit = t ? (t.subtareas || []).map((x) => ({ ...x })) : [];
    renderSubtareas();
    llenarResponsables(t ? duenio(t) : yo());
    // Solo quien creó la tarea puede cambiar quién la ve.
    $('#visibilidad').hidden = !almacen.compartida;
    $('#visibilidad').disabled = !(!t || esMiaCreada(t));
    renderPersonas(t ? t.visiblePara || [] : []);
    form.vis.value = modoVis(t);
    actualizarVis();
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
      categoria: form.categoria.value.trim(), repetir: form.repetir.value,
      avisar: Number(form.avisar.value), subtareas: subsEdit,
    };
    // Si cambió la fecha de una tarea que se repite, ese pasa a ser el día del mes de referencia.
    if (datos.fecha && (!editando || editando.fecha !== datos.fecha)) datos.diaOriginal = deIso(datos.fecha).getDate();
    if (!$('#visibilidad').disabled && almacen.compartida) {
      const elegidas = [...document.querySelectorAll('#vis-personas input:checked')].map((c) => c.value);
      const modo = form.vis.value === 'elegidas' && !elegidas.length ? 'yo' : form.vis.value;
      datos.privada = modo !== 'equipo';
      datos.visiblePara = modo === 'elegidas' ? elegidas : [];
    }
    // Botón "mandar a Ezequiel": el bot (GitHub Actions) la envía por Telegram y se la recuerda a las 8.
    if (form.dataset.ezequiel === '1') Object.assign(datos, { paraEzequiel: true, ezEnviada: false, ezListo: false, hecha: false });
    if (!datos.titulo) return;
    if (editando) almacen.actualizar(editando.id, datos);
    else almacen.agregar({ hecha: false, creada: hoyIso(), ...datos });
  });
  $('#btn-cancelar').addEventListener('click', () => dlg.close());
  document.querySelectorAll('input[name="vis"]').forEach((r) => r.addEventListener('change', actualizarVis));
  form.responsable.addEventListener('change', actualizarVis);

  // ---------- Subtareas ----------
  let subsEdit = [];
  function renderSubtareas() {
    const hechas = subsEdit.filter((x) => x.hecha).length;
    $('#sub-progreso').textContent = subsEdit.length ? `(${hechas}/${subsEdit.length})` : '';
    $('#subtareas').replaceChildren(...subsEdit.map((x, i) => {
      const li = el('li', x.hecha ? 'hecha' : '');
      const c = el('input');
      c.type = 'checkbox';
      c.checked = !!x.hecha;
      c.addEventListener('change', () => { x.hecha = c.checked; cambioSubtareas(); });
      const txt = el('span', null, x.texto);
      const quitar = el('button', 'quitar', '×');
      quitar.type = 'button';
      quitar.title = 'Quitar';
      quitar.addEventListener('click', () => { subsEdit.splice(i, 1); cambioSubtareas(); });
      li.append(c, txt, quitar);
      return li;
    }));
  }
  // En una tarea que ya existe, los cambios en las subtareas se guardan al instante.
  function cambioSubtareas() {
    renderSubtareas();
    if (editando) almacen.actualizar(editando.id, { subtareas: subsEdit.map((x) => ({ ...x })) });
  }
  $('#nueva-sub').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = e.target.value.trim();
    if (!v) return;
    subsEdit.push({ texto: v, hecha: false });
    e.target.value = '';
    cambioSubtareas();
  });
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
  $('#cal-ant').addEventListener('click', () => moverCalendario(-1));
  $('#cal-sig').addEventListener('click', () => moverCalendario(1));
  $('#cal-hoy').addEventListener('click', () => { calFecha = new Date(); renderCalendario(); });
  document.querySelectorAll('.segmento button').forEach((b) => b.addEventListener('click', () => {
    ajustes.calModo = b.dataset.modo; guardarAjustes(); renderCalendario();
  }));
  $('#cat-filtro').addEventListener('change', () => { ajustes.categoria = $('#cat-filtro').value; guardarAjustes(); render(); });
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
  function escICS(s) { return String(s).replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n'); }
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
      // Avisos a la hora del informe: el día que vence y, si se pidió, N días antes.
      const minInforme = +hh * 60 + +mm;
      const minInicio = t.hora ? +t.hora.slice(0, 2) * 60 + +t.hora.slice(3, 5) : 0;
      const alarma = (dias, texto) => {
        const antes = dias * 1440 + minInicio - minInforme;
        lineas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texto}`,
          // Si la tarea tiene hora y el informe es más tarde, avisa al empezar.
          antes > 0 ? `TRIGGER:-PT${antes}M` : t.hora ? 'TRIGGER:PT0M' : `TRIGGER:PT${-antes}M`,
          'END:VALARM');
      };
      alarma(0, `Vence hoy: ${escICS(t.titulo)}`);
      if (Number(t.avisar) > 0) alarma(Number(t.avisar), `En ${t.avisar} día(s) vence: ${escICS(t.titulo)}`);
      lineas.push('END:VEVENT');
    });
    lineas.push('END:VCALENDAR');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/calendar' }));
    a.download = 'agenda.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ---------- App instalable (PWA) ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let pedidoInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoInstalar = e;
    $('#btn-instalar').hidden = false;
  });
  $('#btn-instalar').addEventListener('click', async () => {
    if (!pedidoInstalar) return;
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice;
    pedidoInstalar = null;
    $('#btn-instalar').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('#btn-instalar').hidden = true; });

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
