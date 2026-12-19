/**
 * ============================================================================
 *  MÓDULO: Perfil — «Mi perfil»: mis lugares y mi familia
 * ============================================================================
 *  RESPONSABILIDAD  Registrar nombre, celular, lugares (residencia, trabajo,
 *                   estudio, familiares) con su horario, y los contactos de la
 *                   familia. La evacuación los usa como partida, destino y
 *                   destinatarios del aviso por WhatsApp.
 *  PRIVACIDAD       Todo vive SOLO en este navegador (localStorage 'cv360.perfil').
 *                   Las direcciones se ubican en el propio equipo con el
 *                   callejero de OpenStreetMap (módulo Direcciones): no se
 *                   envían a Google, a OpenStreetMap ni a la IA. Nada de esto
 *                   está en el código ni en el repositorio.
 *  DEPENDENCIAS     Direcciones, Datos (barrios, comunas, instituciones), Geo,
 *                   Mapa (capturarClic, map), App.toast.
 *  API              conectar(), abrir(), datos(), lugares(), contactos(),
 *                   agregarContacto(), quitarContacto(), lugarAhora(), alCambiar(fn)
 * ============================================================================
 */
const Perfil = (() => {
  const LS = 'cv360.perfil';
  const TIPOS = {
    casa: { icono: '🏠', nombre: 'Residencia' },
    trabajo: { icono: '💼', nombre: 'Trabajo' },
    estudio: { icono: '🎓', nombre: 'Estudio' },
    familia: { icono: '👪', nombre: 'Familiar' },
    otro: { icono: '📌', nombre: 'Otro' },
  };
  const HORARIOS = { '': 'Sin horario', manana: 'Mañana (6–12 h)', tarde: 'Tarde (12–18 h)', noche: 'Noche (18–6 h)' };
  const enHorario = (h, hora) => (h === 'manana' ? hora >= 6 && hora < 12 : h === 'tarde' ? hora >= 12 && hora < 18 : h === 'noche' ? hora >= 18 || hora < 6 : false);

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const oyentes = [];
  const marcadores = [];

  /* ---------------- Almacenamiento ---------------- */
  function leer() {
    let p;
    try { p = JSON.parse(localStorage.getItem(LS) || 'null'); } catch { p = null; }
    p = p || { nombre: '', celular: '', lugares: [], familia: [] };
    // Migración: contactos guardados antes en la evacuación pasan a «familia».
    const viejos = (() => { try { return JSON.parse(localStorage.getItem('cv360.contactosEvac') || '[]'); } catch { return []; } })();
    if (viejos.length) {
      viejos.forEach((c) => { if (!p.familia.some((f) => f.tel === c.tel)) p.familia.push({ id: id(), nombre: c.nombre, parentesco: '', tel: c.tel }); });
      localStorage.removeItem('cv360.contactosEvac');
      localStorage.setItem(LS, JSON.stringify(p));
    }
    return p;
  }
  function guardar(p) { localStorage.setItem(LS, JSON.stringify(p)); oyentes.forEach((f) => f(p)); pintarMarcadores(); }
  const id = () => Math.random().toString(36).slice(2, 9);

  /** Celular colombiano → 57XXXXXXXXXX (o null). */
  function normalizarCelular(t) {
    const d = String(t).replace(/\D/g, '');
    if (/^3\d{9}$/.test(d)) return `57${d}`;
    if (/^573\d{9}$/.test(d)) return d;
    return null;
  }
  const mostrarCel = (tel) => (tel ? `${tel.slice(2, 5)} ${tel.slice(5, 8)} ${tel.slice(8)}` : '');

  /** Barrio y comuna de un punto (polígonos de la Gobernación del Valle). */
  function zona(p) {
    const E = Datos.estado;
    const b = E.barrios?.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties;
    const c = E.comunas?.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties;
    const titulo = (t) => (t || '').toLowerCase().replace(/^(barrio|urb\.?)\s+/, '').replace(/(^|\s)\S/g, (x) => x.toUpperCase());
    return { barrio: b ? titulo(b.nombre) : null, comuna: c?.nombre || b?.comuna || null };
  }

  /* ---------------- API para otros módulos ---------------- */
  const datos = () => leer();
  const lugares = () => leer().lugares.filter((l) => l.punto);
  const contactos = () => leer().familia.filter((f) => f.tel).map((f) => ({ nombre: f.nombre + (f.parentesco ? ` (${f.parentesco})` : ''), tel: f.tel, id: f.id }));
  function agregarContacto(nombre, telTexto, parentesco = '') {
    const tel = normalizarCelular(telTexto);
    if (!tel) return false;
    const p = leer();
    p.familia = p.familia.filter((f) => f.tel !== tel);
    p.familia.push({ id: id(), nombre: nombre || 'Contacto', parentesco, tel });
    guardar(p);
    return true;
  }
  function quitarContacto(tel) { const p = leer(); p.familia = p.familia.filter((f) => f.tel !== tel); guardar(p); }
  /** El lugar donde la persona suele estar a esta hora según su horario (o su residencia). */
  function lugarAhora(hora = new Date().getHours()) {
    const l = lugares();
    return l.find((x) => enHorario(x.horario, hora)) || l.find((x) => x.tipo === 'casa') || null;
  }
  const alCambiar = (fn) => oyentes.push(fn);

  /* ---------------- Ventana ---------------- */
  function crearVentana() {
    if ($('perfilModal')) return;
    const d = document.createElement('div');
    d.id = 'perfilModal'; d.className = 'perfil-fondo'; d.hidden = true;
    d.innerHTML = `
      <section class="perfil vidrio" role="dialog" aria-modal="true" aria-labelledby="perfilTitulo">
        <header class="perfil-cab">
          <h2 id="perfilTitulo">👤 Mi perfil</h2>
          <button class="btn-x" data-cerrar title="Cerrar (Esc)">✕</button>
        </header>
        <p class="perfil-priv">🔒 Tus datos se guardan <b>solo en este navegador</b>. Las direcciones se ubican aquí mismo con el callejero de OpenStreetMap: no se envían a Google, a OpenStreetMap ni a la IA, y no están en el código de la aplicación.</p>

        <h3>Datos personales</h3>
        <div class="perfil-fila">
          <label class="campo">Nombre<input id="pfNombre" class="campo-txt" maxlength="60" autocomplete="name"></label>
          <label class="campo">Celular<input id="pfCel" class="campo-txt" inputmode="tel" maxlength="16" placeholder="10 dígitos" autocomplete="tel"></label>
        </div>

        <h3>Mis lugares</h3>
        <div id="pfLugares" class="perfil-lista"></div>
        <form id="pfNuevoLugar" class="perfil-form" autocomplete="off">
          <select name="tipo" class="campo-txt">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t.icono} ${t.nombre}</option>`).join('')}</select>
          <input name="etiqueta" class="campo-txt" placeholder="Nombre del lugar (ej.: Mi casa)" maxlength="60">
          <input name="direccion" class="campo-txt perfil-ancho" placeholder="Dirección (ej.: Cra 6 # 13-50) o elige una institución ↓" maxlength="90">
          <select name="institucion" class="campo-txt perfil-ancho"><option value="">— o una institución educativa —</option></select>
          <select name="horario" class="campo-txt">${Object.entries(HORARIOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
          <button class="btn">📍 Agregar y ubicar</button>
        </form>

        <h3>Mi familia y contactos <small>(reciben el aviso por WhatsApp)</small></h3>
        <div id="pfFamilia" class="perfil-lista"></div>
        <form id="pfNuevoFam" class="perfil-form" autocomplete="off">
          <input name="nombre" class="campo-txt" placeholder="Nombre" maxlength="40">
          <input name="parentesco" class="campo-txt" placeholder="Parentesco (ej.: esposa)" maxlength="25">
          <input name="tel" class="campo-txt" placeholder="Celular (10 dígitos)" inputmode="tel" maxlength="16">
          <button class="btn">＋ Agregar</button>
        </form>

        <footer class="perfil-pie">
          <button class="btn-fantasma" id="pfBorrar">🗑️ Borrar todos mis datos</button>
          <button class="btn" data-cerrar>Listo</button>
        </footer>
      </section>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-cerrar]')) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !d.hidden) cerrar(); });

    const inst = d.querySelector('[name="institucion"]');
    inst.innerHTML += Datos.estado.instituciones.features.map((f) => f.properties.nombre).sort((a, b) => a.localeCompare(b, 'es')).map((n) => `<option>${esc(n)}</option>`).join('');
    inst.onchange = () => {
      const f = d.querySelector('#pfNuevoLugar');
      if (inst.value && !f.etiqueta.value) f.etiqueta.value = inst.value;
      if (inst.value && f.tipo.value === 'casa') f.tipo.value = 'trabajo';
    };

    const guardarDatos = () => {
      const p = leer();
      p.nombre = $('pfNombre').value.trim().slice(0, 60);
      const t = $('pfCel').value.trim();
      p.celular = t ? (normalizarCelular(t) || p.celular) : '';
      guardar(p);
    };
    $('pfNombre').onchange = guardarDatos;
    $('pfCel').onchange = () => { if ($('pfCel').value.trim() && !normalizarCelular($('pfCel').value)) App.toast('Escribe un celular colombiano de 10 dígitos (empieza por 3).'); guardarDatos(); };

    $('pfNuevoLugar').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const lugar = { id: id(), tipo: f.tipo.value, etiqueta: f.etiqueta.value.trim() || TIPOS[f.tipo.value].nombre, direccion: f.direccion.value.trim(), horario: f.horario.value, institucion: f.institucion.value || null };
      if (!lugar.direccion && !lugar.institucion) { App.toast('Escribe la dirección o elige una institución.'); return; }
      await ubicarLugar(lugar);
      const p = leer(); p.lugares.push(lugar); guardar(p);
      f.reset(); pintar();
    };
    $('pfNuevoFam').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      if (!agregarContacto(f.nombre.value.trim().slice(0, 40), f.tel.value, f.parentesco.value.trim().slice(0, 25))) { App.toast('Escribe un celular colombiano de 10 dígitos (empieza por 3).'); return; }
      f.reset(); pintar();
    };
    $('pfBorrar').onclick = () => {
      if (!confirm('¿Borrar tu nombre, celular, lugares y contactos de este navegador? No se puede deshacer.')) return;
      localStorage.removeItem(LS); guardar(leer()); pintar(); App.toast('Tus datos se borraron de este navegador.');
    };
  }

  /** Ubica un lugar: institución (coordenadas de OSM) o dirección (callejero local). */
  async function ubicarLugar(l) {
    l.punto = null; l.precision = null; l.nota = '';
    if (l.institucion) {
      const f = Datos.estado.instituciones.features.find((x) => x.properties.nombre === l.institucion);
      if (f) { l.punto = f.geometry.coordinates; l.precision = 'institucion'; l.nota = 'Ubicación de la institución en OpenStreetMap.'; }
    } else if (l.direccion) {
      const r = await Direcciones.ubicar(l.direccion).catch(() => null);
      if (r) { l.punto = r.punto.map((x) => +x.toFixed(6)); l.precision = r.precision; l.nota = r.nota; l.direccionNormal = r.texto; }
      else l.nota = 'No reconocí la dirección: márcala en el mapa.';
    }
    Object.assign(l, l.punto ? zona(l.punto) : { barrio: null, comuna: null });
    return l;
  }

  function pintar() {
    const p = leer();
    $('pfNombre').value = p.nombre || '';
    $('pfCel').value = p.celular ? mostrarCel(p.celular) : '';
    const PREC = { placa: '✅ por placa', esquina: '🟡 en la esquina', via: '🟠 solo la vía', institucion: '✅ institución', mapa: '✅ marcado en el mapa' };
    $('pfLugares').innerHTML = p.lugares.length ? p.lugares.map((l) => `
      <div class="pf-item">
        <span class="pf-ico">${TIPOS[l.tipo]?.icono || '📌'}</span>
        <div class="pf-txt">
          <b>${esc(l.etiqueta)}</b> ${l.horario ? `<small class="pf-chip">${HORARIOS[l.horario]}</small>` : ''}
          <small>${esc(l.direccionNormal || l.direccion || l.institucion || '')}</small>
          <small>${l.punto ? `${PREC[l.precision] || '✅'} · ${[l.barrio && `Barrio ${esc(l.barrio)}`, esc(l.comuna)].filter(Boolean).join(' · ') || 'fuera de los barrios de la cabecera'}` : '⚠️ Sin ubicar'}</small>
          ${l.nota ? `<small class="pf-nota">${esc(l.nota)}</small>` : ''}
        </div>
        <span class="pf-acc">
          ${l.punto ? `<button class="btn-fantasma" data-ver="${l.id}" title="Ver en el mapa">👁</button>` : ''}
          <button class="btn-fantasma" data-marcar="${l.id}" title="Marcar o corregir el punto tocando el mapa">👆</button>
          <button class="btn-x" data-quitar="${l.id}" title="Quitar">✕</button>
        </span>
      </div>`).join('') : '<p class="nota">Agrega tu residencia, tu trabajo o el colegio donde estudias.</p>';
    $('pfFamilia').innerHTML = p.familia.length ? p.familia.map((f) => `
      <div class="pf-item"><span class="pf-ico">👤</span>
        <div class="pf-txt"><b>${esc(f.nombre)}</b>${f.parentesco ? ` <small class="pf-chip">${esc(f.parentesco)}</small>` : ''}<small>📱 ${mostrarCel(f.tel)}</small></div>
        <span class="pf-acc"><button class="btn-x" data-qfam="${f.tel}" title="Quitar">✕</button></span>
      </div>`).join('') : '<p class="nota">Agrega a tu familia para avisarles por WhatsApp desde la ruta de evacuación.</p>';

    $('pfLugares').querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => { const q = leer(); q.lugares = q.lugares.filter((l) => l.id !== b.dataset.quitar); guardar(q); pintar(); }; });
    $('pfLugares').querySelectorAll('[data-ver]').forEach((b) => { b.onclick = () => { const l = leer().lugares.find((x) => x.id === b.dataset.ver); cerrar(); Mapa.map.flyTo({ center: l.punto, zoom: 17, pitch: 50 }); }; });
    $('pfLugares').querySelectorAll('[data-marcar]').forEach((b) => {
      b.onclick = () => {
        cerrar();
        App.toast('Toca el mapa en el sitio exacto del lugar.');
        Mapa.capturarClic((ll) => {
          const q = leer(); const l = q.lugares.find((x) => x.id === b.dataset.marcar);
          l.punto = [+ll.lng.toFixed(6), +ll.lat.toFixed(6)]; l.precision = 'mapa'; l.nota = 'Punto marcado por ti en el mapa.';
          Object.assign(l, zona(l.punto)); guardar(q); abrir();
        });
      };
    });
    $('pfFamilia').querySelectorAll('[data-qfam]').forEach((b) => { b.onclick = () => { quitarContacto(b.dataset.qfam); pintar(); }; });
  }

  function abrir() { crearVentana(); pintar(); $('perfilModal').hidden = false; setTimeout(() => $('pfNombre').focus(), 50); }
  function cerrar() { const d = $('perfilModal'); if (d) d.hidden = true; }

  /* ---------------- Marcadores de mis lugares en el mapa ---------------- */
  function pintarMarcadores() {
    if (typeof Mapa === 'undefined' || !Mapa.map) return;   // Mapa es const global: no cuelga de window
    marcadores.splice(0).forEach((m) => m.remove());
    lugares().forEach((l) => {
      const el = document.createElement('div');
      el.className = 'lugar-mio';
      el.innerHTML = `<span>${TIPOS[l.tipo]?.icono || '📌'}</span><b>${esc(l.etiqueta)}</b>`;
      el.title = 'Clic para ver opciones';
      const m = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(l.punto).addTo(Mapa.map);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const pop = new maplibregl.Popup({ offset: 30, maxWidth: '280px', className: 'popup-sitio' }).setLngLat(l.punto).setHTML(`
          <div class="info-sitio"><b>${TIPOS[l.tipo]?.icono} ${TIPOS[l.tipo]?.nombre}${l.horario ? ` · ${HORARIOS[l.horario]}` : ''}</b>
            <h4>${esc(l.etiqueta)}</h4>
            <p>📍 ${esc(l.direccionNormal || l.direccion || l.institucion || '')}</p>
            <p>🏘️ ${[l.barrio && `Barrio ${esc(l.barrio)}`, esc(l.comuna)].filter(Boolean).join(' · ') || '—'}</p>
            <p class="pf-pop-acc"><button class="btn" data-salir>🚩 Evacuar desde aquí</button> <button class="btn-fantasma" data-ir>🏁 Ir hacia aquí</button></p>
          </div>`).addTo(Mapa.map);
        pop.getElement().querySelector('[data-salir]').onclick = () => { pop.remove(); Evacuacion.origenDesdeLugar(l); };
        pop.getElement().querySelector('[data-ir]').onclick = () => { pop.remove(); Evacuacion.destinoDesdeLugar(l); };
      });
      marcadores.push(m);
    });
  }

  function conectar() {
    $('btnPerfil')?.addEventListener('click', abrir);
    leer();               // migra contactos antiguos
    pintarMarcadores();
  }

  return { conectar, abrir, cerrar, datos, lugares, contactos, agregarContacto, quitarContacto, lugarAhora, alCambiar, normalizarCelular, TIPOS, HORARIOS };
})();
