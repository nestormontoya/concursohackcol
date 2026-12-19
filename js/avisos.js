/**
 * ============================================================================
 *  MÓDULO: Avisos — comunicados para acudientes, estudiantes y docentes
 * ============================================================================
 *  RESPONSABILIDAD  Redactar un aviso con los datos reales del día (plantilla
 *                   fija o VIVA IA) y abrirlo listo para enviar por WhatsApp
 *                   (wa.me), correo (mailto con CCO) o el menú Compartir.
 *                   El envío final SIEMPRE lo confirma una persona.
 *  DEPENDENCIAS     Datos, Geo, IA, App.
 *  PRIVACIDAD       Contactos solo en localStorage ('cv360.contactos') del
 *                   dispositivo; no hay servidor. Uso con autorización de los
 *                   titulares (Ley 1581 de 2012). Para la demo existen
 *                   contactos FICTICIOS.
 * ============================================================================
 */
const Avisos = (() => {
  const LS = 'cv360.contactos';
  const $ = (id) => document.getElementById(id);
  const contactos = () => JSON.parse(localStorage.getItem(LS) || '[]');
  const guardar = (l) => { localStorage.setItem(LS, JSON.stringify(l)); pintarContactos(); };

  const AUDIENCIAS = { acudientes: 'Padres de familia y acudientes', estudiantes: 'Estudiantes', docentes: 'Docentes y directivos', universitaria: 'Comunidad universitaria' };
  const TEMAS = { calor: 'Calor y El Niño', lluvia: 'Lluvias y río', sismo: 'Sismos y simulacro', libre: 'Tema libre' };

  /* ---------- Datos del día para el mensaje ---------- */
  function resumenDelDia() {
    const E = Datos.estado, hoy = Datos.hoyISO();
    const u = Datos.oniActual();
    const c = E.clima?.Cartago;
    let clima = null;
    if (c) {
      const i = Math.max(0, c.daily.time.indexOf(hoy));
      const prox = c.daily.time.map((t, k) => ({ t, k })).filter((x) => x.t >= hoy).slice(0, 3);
      clima = {
        ahora: c.current.temperature_2m, tmax_hoy: c.daily.temperature_2m_max[i], uv_hoy: c.daily.uv_index_max[i], lluvia_hoy: c.daily.precipitation_probability_max[i],
        max3: Math.max(...prox.map((x) => c.daily.temperature_2m_max[x.k])), lluvia3: Math.max(...prox.map((x) => c.daily.precipitation_probability_max[x.k] ?? 0)),
      };
    }
    let rio = null;
    if (E.rio?.daily) {
      const d = E.rio.daily, i = Math.max(0, d.time.indexOf(hoy));
      const pas = d.river_discharge.slice(0, i).filter((v) => v != null);
      rio = { hoy: d.river_discharge[i], max30: Math.max(...pas), prom30: pas.reduce((a, b) => a + b, 0) / pas.length, maxPron: Math.max(...d.river_discharge_max.slice(i).filter((v) => v != null)) };
    }
    const sis = [...E.sismos.features].sort((a, b) => b.properties.tiempo - a.properties.tiempo);
    const ultimo = sis[0]?.properties;
    const fuerteAnio = sis.filter((f) => Date.now() - f.properties.tiempo < 365 * 864e5).sort((a, b) => b.properties.mag - a.properties.mag)[0]?.properties;
    return { fecha: hoy, oni: u, clima, rio, ultimo, fuerteAnio };
  }

  const f1 = (x) => Geo.fmtNum(x, 1), f0 = (x) => Geo.fmtNum(x, 0);
  const fechaCorta = (ms) => new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });

  /** Plantilla sin IA, rellenada con datos reales del día. */
  function plantilla(tema, audiencia, inst) {
    const r = resumenDelDia();
    const para = { acudientes: 'Apreciadas familias', estudiantes: 'Queridos estudiantes', docentes: 'Estimados docentes', universitaria: 'Comunidad universitaria' }[audiencia];
    const de = inst ? `\n— ${inst}` : '';
    const pie = '\n\nℹ️ Información educativa de Cartago Viva 360 IA (fuentes: NOAA, Open-Meteo, Copernicus GloFAS, USGS). No es una alerta oficial. Emergencias: 123.';
    if (tema === 'calor') {
      return `☀️ *${para}:*\nSeguimos bajo *El Niño ${r.oni.intensidad}* (índice ONI ${r.oni.oni > 0 ? '+' : ''}${Geo.fmtNum(r.oni.oni, 2)} °C, NOAA).${r.clima ? ` Para Cartago se pronostican máximas de hasta *${f0(r.clima.max3)} °C* en los próximos 3 días e índice UV de ${f1(r.clima.uv_hoy)} hoy.` : ''}\n\n✅ Enviar termo con agua todos los días.\n✅ Gorra o sombrero y protector solar en descansos y educación física.\n✅ Evitar el sol directo entre 10 a. m. y 3 p. m.\n✅ Ahorrar agua en casa: El Niño reduce las lluvias en la región andina.\n✅ Ante mareo, dolor de cabeza o fiebre por calor, avisar de inmediato a un docente.${de}${pie}`;
    }
    if (tema === 'lluvia') {
      return `🌧️ *${para}:*\n${r.clima ? `Probabilidad de lluvia en Cartago: *${f0(r.clima.lluvia_hoy ?? 0)} %* hoy y hasta ${f0(r.clima.lluvia3)} % en los próximos 3 días (pronóstico Open-Meteo).` : ''}${r.rio ? ` El modelo GloFAS estima hoy un caudal de ${f0(r.rio.hoy)} m³/s en el río principal cerca de Cartago (máximo de los últimos 30 días: ${f0(r.rio.max30)} m³/s).` : ''}\n\n✅ No cruzar quebradas ni zonas inundadas en el camino al colegio.\n✅ Alejarse de las orillas de los ríos La Vieja y Cauca durante lluvias fuertes.\n✅ Tener a mano linterna, impermeable y el número del colegio.\n✅ Seguir solo las alertas oficiales del Consejo Municipal de Gestión del Riesgo, la CVC y el IDEAM.${de}${pie}`;
    }
    if (tema === 'sismo') {
      const u = r.ultimo, ff = r.fuerteAnio;
      return `🌎 *${para}:*\nVivimos en una zona sísmica. ${ff ? `El sismo más fuerte del último año cerca de Cartago fue de *magnitud ${f1(ff.mag)}* (${fechaCorta(ff.tiempo)}, ${f0(ff.prof_km)} km de profundidad, USGS).` : ''}${u ? ` El más reciente M≥4 registrado: M ${f1(u.mag)} el ${fechaCorta(u.tiempo)}.` : ''}\n\nPreparémonos en familia:\n✅ Acordar un punto de encuentro y un contacto fuera de la ciudad.\n✅ Tener un kit: agua, linterna, botiquín, radio y documentos.\n✅ Durante el sismo: *agacharse, cubrirse y sujetarse*; lejos de ventanas.\n✅ Participar en los simulacros de evacuación del colegio.${de}${pie}`;
    }
    return `📣 *${para}:*\n(Escribe aquí tu mensaje.)${de}${pie}`;
  }

  /* ---------- Redacción con VIVA IA ---------- */
  async function redactarIA() {
    const inst = $('selInst').value, aud = $('selAud').value, tema = $('selTema').value, extra = $('txtTemaLibre').value.trim();
    if (!IA.lista()) { App.toast('Configura la clave en ⚙️ IA; mientras tanto uso la plantilla con datos de hoy.'); $('txtAviso').value = plantilla(tema, aud, inst); return; }
    $('btnRedactar').disabled = true; $('btnRedactar').textContent = '✨ Redactando…';
    try {
      const datos = resumenDelDia();
      const pedido = `Redacta un mensaje de WhatsApp para: ${AUDIENCIAS[aud]}${inst ? ` de ${inst}` : ' de los colegios y universidades de Cartago'}.
Tema: ${TEMAS[tema]}${extra ? ` — ${extra}` : ''}.
Datos reales del día (úsalos con su fuente, sin inventar otros): ${JSON.stringify(datos)}.
Requisitos: español de Colombia, cálido y claro, máximo 120 palabras, formato WhatsApp (*negritas*, emojis moderados, viñetas con ✅), recomendaciones concretas para ${AUDIENCIAS[aud].toLowerCase()}, citar las fuentes en una línea final, aclarar que es información educativa y no una alerta oficial y terminar con "Emergencias: 123". Firma: ${inst || 'Cartago Viva 360 IA'}. Devuelve solo el mensaje.`;
      $('txtAviso').value = (await IA.redactar(pedido)).trim();
    } catch (e) {
      App.toast(`VIVA IA no respondió (${String(e.message).slice(0, 60)}). Uso la plantilla.`);
      $('txtAviso').value = plantilla(tema, aud, inst);
    } finally {
      $('btnRedactar').disabled = false; $('btnRedactar').textContent = '✨ Redactar con VIVA IA';
    }
  }

  /* ---------- Contactos (solo locales) ---------- */
  const normalizarTel = (t) => {
    let d = String(t || '').replace(/\D/g, '');
    if (d.length === 10 && d.startsWith('3')) d = `57${d}`; // celular colombiano
    return d;
  };

  function pintarContactos() {
    const l = contactos();
    $('cuentaContactos').textContent = l.length ? `${l.length} contacto(s) en este dispositivo` : 'Sin contactos todavía';
    $('listaContactos').innerHTML = l.map((c, i) => `
      <li><div><b>${esc(c.nombre)}</b><small>${esc(c.rol || '')}${c.tel ? ` · ${esc(c.tel)}` : ''}${c.correo ? ` · ${esc(c.correo)}` : ''}</small></div>
      <span>${c.tel ? `<button data-wa="${i}" title="Enviar por WhatsApp">🟢</button>` : ''}${c.correo ? `<button data-mail="${i}" title="Enviar por correo">✉️</button>` : ''}<button data-del="${i}" title="Quitar">✕</button></span></li>`).join('');
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function importarCSV(texto) {
    const filas = texto.split(/\r?\n/).map((l) => l.split(/[;,\t]/).map((x) => x.trim())).filter((f) => f.some(Boolean));
    if (filas.length && /nombre/i.test(filas[0][0])) filas.shift();
    const nuevos = filas.map(([nombre, rol, tel, correo]) => ({ nombre, rol, tel: normalizarTel(tel), correo: (correo || '').includes('@') ? correo : '' })).filter((c) => c.nombre && (c.tel || c.correo));
    guardar([...contactos(), ...nuevos]);
    App.toast(`${nuevos.length} contacto(s) importados. Quedan solo en este dispositivo.`);
  }

  const asunto = () => `${TEMAS[$('selTema').value]} · ${$('selInst').value || 'Cartago Viva 360 IA'}`;
  const textoPlano = () => $('txtAviso').value.replace(/\*/g, '');

  function abrir(url) {
    const w = window.open(url, '_blank', 'noopener');
    if (!w) location.href = url;
  }

  function conectar() {
    const E = Datos.estado;
    const sel = $('selInst');
    sel.innerHTML = '<option value="">Todas las instituciones de Cartago</option>' + ['Universidad', 'Institución técnica o tecnológica', 'Colegio / escuela'].map((nivel) => {
      const ops = E.instituciones.features.filter((f) => f.properties.nivel === nivel).map((f) => f.properties.nombre).sort((a, b) => a.localeCompare(b, 'es'));
      return `<optgroup label="${nivel}">${ops.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>`;
    }).join('');
    $('selTema').onchange = () => { $('txtTemaLibre').hidden = $('selTema').value !== 'libre'; };
    $('btnPlantilla').onclick = () => { $('txtAviso').value = plantilla($('selTema').value, $('selAud').value, $('selInst').value); };
    $('btnRedactar').onclick = redactarIA;
    $('btnCompartir').onclick = async () => {
      const t = $('txtAviso').value.trim();
      if (!t) return App.toast('Primero redacta el mensaje.');
      if (navigator.share) { try { await navigator.share({ title: asunto(), text: t }); return; } catch { /* cancelado */ } }
      await navigator.clipboard.writeText(t);
      App.toast('Mensaje copiado: pégalo en el grupo de WhatsApp del curso.');
    };
    $('btnWaGrupo').onclick = () => { const t = $('txtAviso').value.trim(); if (t) abrir(`https://wa.me/?text=${encodeURIComponent(t)}`); };
    $('btnCorreoTodos').onclick = () => {
      const t = textoPlano().trim();
      if (!t) return App.toast('Primero redacta el mensaje.');
      const correos = contactos().map((c) => c.correo).filter(Boolean);
      if (!correos.length) return App.toast('No hay contactos con correo.');
      abrir(`mailto:?bcc=${encodeURIComponent(correos.join(','))}&subject=${encodeURIComponent(asunto())}&body=${encodeURIComponent(t)}`);
    };
    $('listaContactos').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const l = contactos(), t = $('txtAviso').value.trim();
      if (b.dataset.del) { l.splice(+b.dataset.del, 1); return guardar(l); }
      if (!t) return App.toast('Primero redacta el mensaje.');
      if (b.dataset.wa) abrir(`https://wa.me/${l[+b.dataset.wa].tel}?text=${encodeURIComponent(t)}`);
      if (b.dataset.mail) abrir(`mailto:${encodeURIComponent(l[+b.dataset.mail].correo)}?subject=${encodeURIComponent(asunto())}&body=${encodeURIComponent(textoPlano())}`);
    };
    $('formContacto').onsubmit = (e) => {
      e.preventDefault();
      const c = { nombre: $('cNombre').value.trim(), rol: $('cRol').value, tel: normalizarTel($('cTel').value), correo: $('cCorreo').value.trim() };
      if (!c.nombre || (!c.tel && !c.correo)) return App.toast('Escribe un nombre y un celular o correo.');
      guardar([...contactos(), c]);
      e.target.reset();
    };
    $('inpCSV').onchange = async (e) => { const f = e.target.files[0]; if (f) importarCSV(await f.text()); e.target.value = ''; };
    $('btnEjemplo').onclick = () => {
      guardar([...contactos(),
        { nombre: 'Acudiente de ejemplo (ficticio)', rol: 'Acudiente', tel: '573000000000', correo: 'acudiente@ejemplo.org' },
        { nombre: 'Estudiante de ejemplo (ficticio)', rol: 'Estudiante', tel: '', correo: 'estudiante@ejemplo.org' }]);
    };
    $('btnBorrarContactos').onclick = () => { if (confirm('¿Borrar todos los contactos guardados en este dispositivo?')) guardar([]); };
    pintarContactos();
  }

  /** Abre la pestaña con una institución, audiencia y tema elegidos (desde la ficha o la IA). */
  function preparar({ institucion = '', audiencia = 'acudientes', tema = 'calor', detalle = '' } = {}, redactar = true) {
    App.pestana('avisos');
    const n = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const op = [...$('selInst').options].find((o) => institucion && n(o.value).includes(n(institucion)));
    $('selInst').value = op ? op.value : '';
    if (AUDIENCIAS[audiencia]) $('selAud').value = audiencia;
    if (TEMAS[tema]) $('selTema').value = tema;
    $('txtTemaLibre').hidden = $('selTema').value !== 'libre';
    $('txtTemaLibre').value = detalle;
    if (redactar) redactarIA();
    return { institucion: $('selInst').value || 'Todas las instituciones de Cartago', audiencia: AUDIENCIAS[$('selAud').value], tema: TEMAS[$('selTema').value] };
  }

  return { conectar, preparar, plantilla, resumenDelDia };
})();
