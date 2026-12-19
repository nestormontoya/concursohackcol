/* =====================================================================
 * Lab3D — Laboratorio 3D de Cartago Viva 360 IA
 * ---------------------------------------------------------------------
 * Qué hace
 *   Ventana grande con escenas 3D en three.js:
 *     1. «Sismos bajo nuestros pies»: hipocentros REALES (USGS, data/sismos.geojson)
 *        bajo una placa de terreno real (relieve Mapzen/AWS + imagen Esri), con la
 *        superficie de la placa de Nazca ajustada a los focos profundos
 *        (assets/3d/placa_nazca.json, generada con tools/3d/ajustar_placa.py).
 *        Zona de Wadati-Benioff, filtros por magnitud y año, animación 1973 → hoy.
 *     2. «La Tierra en corte»: globo con una cuña que se abre (técnica de despiece
 *        de la habilidad cutaway), capas con radios reales, rayos P y S trazados con
 *        la ley de Snell esférica (assets/3d/rayos_tierra.json, tools/3d/trazar_rayos.py)
 *        y zonas de sombra.
 * Dependencias
 *   three.js 0.170.0 desde jsDelivr, cargado BAJO DEMANDA con import() la primera vez
 *   que se abre el laboratorio. OrbitControls importa 'three' por nombre; se reescribe
 *   ese import a la URL absoluta y se carga desde un Blob para no necesitar importmap.
 * API
 *   Lab3D.abrir(escenaId?)       abre la ventana ('sismos' por defecto, o 'tierra')
 *   Lab3D.cerrar()               cierra y libera WebGL
 *   Lab3D.montar(el, escenaId)   incrusta una escena en un elemento; devuelve una
 *                                promesa con { destruir(), estado() }
 *   Lab3D.estado()               lectura de la escena abierta (para pruebas)
 * Fuentes
 *   USGS ComCat; Mapzen Terrain Tiles (AWS); Esri World Imagery;
 *   PREM (Dziewonski y Anderson, 1981) aproximado. Ver assets/3d/CREDITOS.md.
 *   El globo no usa imagen satelital: océano y retícula dibujados en un canvas.
 * ===================================================================== */
const Lab3D = (() => {
  'use strict';
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
  const CARTAGO = [-75.9117, 4.7464];
  const KX = 111.32 * Math.cos(CARTAGO[1] * Math.PI / 180);
  const KY = 110.57;
  const PALETA = { noche: 0x081929, agua: 0x76eddb, oro: 0xffca80 };

  let THREE = null, OrbitControls = null, promesaThree = null;
  let ventana = null, visorActual = null, focoPrevio = null;

  /* ---------------- Utilidades ---------------- */
  const esMovil = () => Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer: coarse)').matches && innerWidth < 900;
  const facil = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  /** Cede el hilo principal entre fases pesadas para que la página siga respondiendo. */
  const ceder = () => new Promise((r) => setTimeout(r, 0));
  const tiempos = {}; // ms por fase de la última carga (diagnóstico de rendimiento)
  const marcar = (() => { let t = 0; return (fase) => { const a = performance.now(); if (fase) tiempos[fase] = Math.round(a - t); t = a; }; })();
  const num = (v, d = 1) => v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });

  function hayWebGL() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }

  async function cargarThree() {
    if (THREE) return;
    if (!promesaThree) {
      promesaThree = (async () => {
        // three.js LOCAL primero (vendor/three por el mapa de importación de index.html); jsDelivr solo de respaldo.
        try {
          const [TL, OL] = await Promise.all([import('three'), import('three/addons/controls/OrbitControls.js')]);
          THREE = TL; OrbitControls = OL.OrbitControls; return;
        } catch (e) { console.warn('three.js local no disponible; se usa jsDelivr', e); }
        const url = CDN + 'build/three.module.js';
        const T = await import(url);
        let src = await (await fetch(CDN + 'examples/jsm/controls/OrbitControls.js')).text();
        src = src.replace(/from\s+['"]three['"]/g, `from '${url}'`);
        const blob = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        const O = await import(blob);
        URL.revokeObjectURL(blob);
        THREE = T; OrbitControls = O.OrbitControls;
      })();
      promesaThree.catch(() => { promesaThree = null; });
    }
    await promesaThree;
  }

  /* Mapa de color por profundidad (km): dorado somero → coral → violeta → aguamarina profundo */
  const STOPS = [[0, '#ffd27a'], [40, '#ff8a5c'], [90, '#ee4f8a'], [140, '#8f6cff'], [200, '#39c6e0']];
  function colorProf(km, out) {
    const k = lim(km, 0, 200);
    for (let i = 1; i < STOPS.length; i++) {
      if (k <= STOPS[i][0]) {
        const f = (k - STOPS[i - 1][0]) / (STOPS[i][0] - STOPS[i - 1][0]);
        return out.set(STOPS[i - 1][1]).lerp(new THREE.Color(STOPS[i][1]), f);
      }
    }
    return out.set(STOPS[STOPS.length - 1][1]);
  }
  const gradienteCSS = () => 'linear-gradient(90deg,' + STOPS.map(([k, c]) => `${c} ${k / 2}%`).join(',') + ')';

  /* ===================================================================
   * Visor genérico: renderizador, cámara, controles, rótulos, bucle
   * =================================================================== */
  async function montar(el, escenaId = 'sismos') {
    const def = ESCENAS[escenaId] || ESCENAS.sismos;
    el.classList.add('l3-visor');
    el.innerHTML = '';
    if (!hayWebGL()) {
      el.appendChild(h('div', 'l3-aviso', '<b>Este dispositivo no tiene WebGL</b><span>El Laboratorio 3D necesita gráficos 3D (WebGL). Pruebe con Chrome, Edge, Firefox o Safari actualizados, o active la aceleración por hardware.</span>'));
      return { destruir() { el.innerHTML = ''; }, estado: () => ({ escena: escenaId, webgl: false }) };
    }
    const carga = h('div', 'l3-carga', '<i></i><span>Cargando el motor 3D…</span>');
    el.appendChild(carga);
    try { await cargarThree(); } catch (e) {
      carga.className = 'l3-aviso';
      carga.innerHTML = '<b>No se pudo cargar three.js</b><span>Revise la conexión a internet (el motor 3D se descarga de cdn.jsdelivr.net la primera vez).</span>';
      return { destruir() { el.innerHTML = ''; }, estado: () => ({ escena: escenaId, error: String(e) }) };
    }
    const movil = esMovil();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, movil ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !movil;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-label', 'Escena 3D: ' + def.titulo);
    renderer.domElement.tabIndex = 0;
    el.insertBefore(renderer.domElement, carga);
    const capaRot = h('div', 'l3-rotulos'); el.appendChild(capaRot);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(movil ? 52 : 40, 1, 0.1, 4000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    /* Rótulos HTML que no se enciman: se colocan por prioridad y se ocultan si chocan */
    const rotulos = [];
    function rotulo(html, pos, opc = {}) {
      const e = h('div', 'l3-rot ' + (opc.clase || ''), html);
      capaRot.appendChild(e);
      const r = { el: e, pos: pos.clone ? pos.clone() : pos, prio: opc.prio || 0, ancla: opc.clase && opc.clase.includes('tick') ? 'der' : 'arriba', w: 0, h: 0, activo: true, dy: opc.dy || 0 };
      rotulos.push(r); rotulos.sort((a, b) => b.prio - a.prio);
      return r;
    }
    const v3 = new THREE.Vector3();
    let fijos = [], nFijos = 0, W0 = 0, H0 = 0;
    function colocarRotulos() {
      // Rendimiento: medidas del contenedor y de los paneles fijos cada 30 cuadros (no en cada uno),
      // y el DOM de cada rótulo solo se toca cuando cambia.
      if (nFijos-- <= 0) {
        nFijos = 30; W0 = el.clientWidth; H0 = el.clientHeight; fijos = [];
        const base = el.getBoundingClientRect();
        for (const c of el.querySelectorAll('.l3-controles, .l3-panel, .l3-leyenda, .l3-reloj')) {
          const b = c.getBoundingClientRect();
          if (b.width) fijos.push([b.left - base.left - 4, b.top - base.top - 4, b.right - base.left + 4, b.bottom - base.top + 4]);
        }
      }
      const W = W0, H = H0, puestos = fijos.slice();
      for (const r of rotulos) {
        if (!r.activo) { if (r.estado !== 'apagado') { r.el.style.display = 'none'; r.estado = 'apagado'; } continue; }
        if (r.estado === 'apagado' || r.estado === undefined) { r.el.style.display = ''; r.estado = 'oculto'; r.el.classList.add('oculto'); }
        if (!r.w) { r.w = r.el.offsetWidth; r.h = r.el.offsetHeight; }
        v3.copy(typeof r.pos === 'function' ? r.pos() : r.pos).project(camera);
        const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H + r.dy;
        const x0 = r.ancla === 'der' ? x + 4 : x - r.w / 2, y0 = r.ancla === 'der' ? y - r.h / 2 : y - r.h - 6;
        const fuera = v3.z > 1 || x0 < 2 || x0 + r.w > W - 2 || y0 < 2 || y0 + r.h > H - 2; // sin rótulos cortados
        const choca = !fuera && puestos.some((p) => x0 < p[2] && x0 + r.w > p[0] && y0 < p[3] && y0 + r.h > p[1]);
        if (fuera || choca) { if (r.estado !== 'oculto') { r.el.classList.add('oculto'); r.estado = 'oculto'; } continue; }
        if (r.estado !== 'visible') { r.el.classList.remove('oculto'); r.estado = 'visible'; }
        puestos.push([x0 - 3, y0 - 3, x0 + r.w + 3, y0 + r.h + 3]);
        const tr = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
        if (tr !== r.tr) { r.el.style.transform = tr; r.tr = tr; }
      }
    }


    /* Vuelo suave de cámara */
    let vuelo = null;
    function volarA(pos, obj, dur = 1.3) {
      vuelo = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...obj), s: 0, dur };
    }

    const ctx = { THREE, scene, camera, controls, renderer, el, movil, rotulo, volarA, h, num, colorProf, gradienteCSS, rotulos };
    let escena;
    try {
      escena = await def.crear(ctx);
    } catch (e) {
      console.error('[Lab3D]', e);
      carga.className = 'l3-aviso';
      carga.innerHTML = '<b>No se pudo preparar la escena</b><span>' + String(e.message || e) + '</span>';
      renderer.dispose(); renderer.forceContextLoss();
      return { destruir() { el.innerHTML = ''; }, estado: () => ({ escena: escenaId, error: String(e) }) };
    }
    /* Compilar los sombreadores en paralelo (KHR_parallel_shader_compile) para no congelar la página */
    carga.querySelector('span') && (carga.querySelector('span').textContent = 'Preparando la escena…');
    await ceder(); marcar();
    try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); } catch (e) { /* se compila al dibujar */ }
    marcar('sombreadores');
    // El primer cuadro (subida de texturas y mapa de sombras) se dibuja aún bajo el aviso de carga,
    // para que no aparezca como un tirón cuando la persona ya está mirando la escena.
    await ceder(); marcar();
    try { renderer.render(scene, camera); } catch (e) { /* se reintenta en el bucle */ }
    marcar('primer_cuadro');
    carga.remove();

    /* Barra inferior: ⏸/▶, reinicio y vistas propias de la escena */
    const barra = h('div', 'l3-controles');
    const bPlay = h('button', 'l3-btn', '⏸'); bPlay.title = 'Pausar o reanudar la animación'; bPlay.setAttribute('aria-label', 'Pausar o reanudar');
    const bReini = h('button', 'l3-btn', '↺'); bReini.title = 'Reiniciar la escena y la cámara'; bReini.setAttribute('aria-label', 'Reiniciar');
    barra.append(bPlay, bReini);
    for (const v of escena.vistas || []) {
      const b = h('button', 'l3-btn', v.nombre); b.title = v.titulo || v.nombre;
      b.onclick = () => { volarA(typeof v.pos === 'function' ? v.pos() : v.pos, typeof v.obj === 'function' ? v.obj() : v.obj); v.al && v.al(); };
      barra.appendChild(b);
    }
    el.appendChild(barra);
    const pintarPlay = () => { bPlay.textContent = escena.reproduciendo() ? '⏸' : '▶'; };
    bPlay.onclick = () => { escena.alternar(); pintarPlay(); };
    bReini.onclick = () => { escena.reiniciar(); pintarPlay(); };
    escena.alCambiar = pintarPlay;
    pintarPlay();

    /* Toque contra arrastre */
    let toque = null;
    const pd = (e) => { toque = { x: e.clientX, y: e.clientY, t: performance.now() }; if (escena.alInteractuar) escena.alInteractuar(); };
    const pu = (e) => {
      if (!toque) return;
      const d = Math.hypot(e.clientX - toque.x, e.clientY - toque.y), dt = performance.now() - toque.t;
      toque = null;
      if (d < 7 && dt < 500 && escena.alTocar) {
        const r = el.getBoundingClientRect();
        escena.alTocar(e.clientX - r.left, e.clientY - r.top);
      }
    };
    renderer.domElement.addEventListener('pointerdown', pd);
    renderer.domElement.addEventListener('pointerup', pu);

    let sucioCam = true, ultimoDibujo = 0; // hay que redibujar (cámara, tamaño o escena cambiaron)
    /* Tamaño */
    function ajustar() {
      const w = Math.max(1, el.clientWidth), hh = Math.max(1, el.clientHeight);
      renderer.setSize(w, hh, false);
      camera.aspect = w / hh;
      // En pantallas anchas el panel ocupa la izquierda: se corre la vista para centrar la escena en el espacio libre
      const pan = el.querySelector('.l3-panel');
      const off = pan && !matchMedia('(max-width: 900px)').matches ? (pan.offsetWidth + 12) / 2 : 0;
      // En vertical (tableta) se conserva el campo de visión horizontal para que la escena quepa a lo ancho
      const aspecto = w / hh;
      camera.fov = !movil && aspecto < 1.25 ? Math.min(72, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) * 1.25 / aspecto) * 180 / Math.PI) : (movil ? 52 : 40);
      // En celular el panel plegado y la barra quedan abajo: la escena se sube unos 50 px
      if (off) camera.setViewOffset(w, hh, -off, 0, w, hh);
      else if (pan) camera.setViewOffset(w, hh, 0, 50, w, hh);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      for (const r of rotulos) r.w = 0;
      nFijos = 0;
      sucioCam = true;
    }
    const ro = new ResizeObserver(ajustar); ro.observe(el); ajustar();
    // Si el sistema retira el contexto WebGL (poca memoria en celulares), se espera su regreso y se redibuja
    const perdido = (e) => { e.preventDefault(); };
    const recuperado = () => { sucioCam = true; nFijos = 0; };
    renderer.domElement.addEventListener('webglcontextlost', perdido);
    renderer.domElement.addEventListener('webglcontextrestored', recuperado);

    /* Bucle: se detiene con la pestaña oculta */
    /* Rendimiento: (1) se dibuja solo cuando algo cambia (cámara, animación, filtros);
       (2) resolución adaptativa: si el cuadro tarda más de ~40 ms se baja el pixelRatio hasta 1. */
    let raf = 0, ultimo = performance.now(), vivo = true;
    const onCambio = () => { sucioCam = true; };
    controls.addEventListener('change', onCambio);
    let prActual = renderer.getPixelRatio(), acum = 0, nCuad = 0;
    function cuadro(ahora) {
      if (!vivo) return;
      raf = requestAnimationFrame(cuadro);
      const dtReal = (ahora - ultimo) / 1000; ultimo = ahora;
      const dibujo = paso(Math.min(0.05, dtReal));
      if (dibujo) {
        acum += dtReal; nCuad++;
        if (acum > 1.5) {
          const medio = acum / nCuad;
          if (medio > 0.04 && prActual > 1) { prActual = Math.max(1, prActual - 0.25); renderer.setPixelRatio(prActual); ajustar(); }
          acum = 0; nCuad = 0;
        }
      } else { acum = 0; nCuad = 0; }
    }
    function paso(dt) {
      if (vuelo) {
        vuelo.s = Math.min(1, vuelo.s + dt / vuelo.dur);
        const k = facil(vuelo.s);
        camera.position.lerpVectors(vuelo.p0, vuelo.p1, k);
        controls.target.lerpVectors(vuelo.t0, vuelo.t1, k);
        if (vuelo.s >= 1) vuelo = null;
        sucioCam = true;
      }
      const activa = escena.actualizar(dt) !== false;
      controls.update();
      // En reposo no se dibuja; solo un «latido» por segundo por si el navegador descartó el lienzo
      const ahora = performance.now();
      if (!activa && !sucioCam && ahora - ultimoDibujo < 1000) return false;
      sucioCam = false; ultimoDibujo = ahora;
      renderer.render(scene, camera);
      colocarRotulos();
      return true;
    }
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && vivo) { ultimo = performance.now(); sucioCam = true; raf = requestAnimationFrame(cuadro); }
    };
    document.addEventListener('visibilitychange', vis);
    vis();

    const asa = {
      escena: escenaId,
      estado: () => ({ escena: escenaId, ...(escena.estado ? escena.estado() : {}) }),
      /** Fuerza un cuadro avanzando dt segundos (pruebas y capturas con la pestaña en segundo plano). */
      dibujar(dt = 0) { sucioCam = true; paso(dt); },
      /** pixelRatio actual (baja solo si el equipo no alcanza ~25 cuadros/s). */
      pixelRatio: () => renderer.getPixelRatio(),
      destruir() {
        vivo = false; cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', vis);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', pd);
        renderer.domElement.removeEventListener('pointerup', pu);
        controls.removeEventListener('change', onCambio);
        try { escena.destruir && escena.destruir(); } catch (e) { /* nada */ }
        controls.dispose();
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
          for (const m of ms) { for (const k in m) { if (m[k] && m[k].isTexture) m[k].dispose(); } m.dispose(); }
        });
        renderer.dispose(); renderer.forceContextLoss();
        el.innerHTML = '';
      },
    };
    return asa;
  }

  /* ===================================================================
   * Escena 1 · Sismos bajo nuestros pies (datos reales)
   * =================================================================== */
  const LIM = { oeste: -77.8, este: -74.0, sur: 2.85, norte: 6.6 };
  const ESC_KM = 10; // 1 unidad de escena = 10 km
  const RELIEVE = 6;  // exageración del relieve del terreno
  const aX = (lon) => (lon - CARTAGO[0]) * KX / ESC_KM;
  const aZ = (lat) => -(lat - CARTAGO[1]) * KY / ESC_KM;

  /* Mosaico de teselas web (Mercator) en un canvas */
  async function mosaico(z, plantilla, lim) {
    const n = 2 ** z;
    const tx = (lon) => (lon + 180) / 360 * n;
    const ty = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; };
    const x0 = Math.floor(tx(lim.oeste)), x1 = Math.floor(tx(lim.este)), y0 = Math.floor(ty(lim.norte)), y1 = Math.floor(ty(lim.sur));
    const cv = document.createElement('canvas');
    cv.width = (x1 - x0 + 1) * 256; cv.height = (y1 - y0 + 1) * 256;
    const g = cv.getContext('2d', { willReadFrequently: true });
    let fallos = 0;
    const tareas = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      // «plantilla» puede ser una lista: se prueba en orden (primero la copia local de tiles/, luego internet).
      const urls = [].concat(plantilla).map((p) => p.replace('{z}', z).replace('{x}', x).replace('{y}', y));
      const traerUna = (i) => fetch(urls[i], { mode: 'cors' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .catch((e) => { if (i + 1 < urls.length) return traerUna(i + 1); throw e; });
      tareas.push(traerUna(0)
        .then((b) => createImageBitmap(b)).then((im) => g.drawImage(im, (x - x0) * 256, (y - y0) * 256)).catch(() => { fallos++; }));
    }
    await Promise.all(tareas);
    return { cv, g, fallos, total: tareas.length, px: (lon, lat) => [(tx(lon) - x0) * 256, (ty(lat) - y0) * 256] };
  }

  async function crearSismos(ctx) {
    const { THREE, scene, camera, controls, el, movil, rotulo } = ctx;
    for (const k in tiempos) delete tiempos[k];
    marcar();
    const [geo, placa] = await Promise.all([
      fetch('data/sismos.geojson').then((r) => r.json()),
      fetch('assets/3d/placa_nazca.json').then((r) => r.json()),
    ]);
    const S = geo.features.map((f) => {
      const [lon, lat] = f.geometry.coordinates, p = f.properties;
      return { lon, lat, prof: p.prof_km, mag: p.mag, t: p.tiempo, anio: new Date(p.tiempo).getUTCFullYear(), lugar: p.lugar, url: p.url, id: p.id };
    }).sort((a, b) => a.t - b.t);
    const ANIO_MIN = Math.min(...S.map((s) => s.anio)), ANIO_MAX = Math.max(...S.map((s) => s.anio));
    const MAG_MAX = Math.max(...S.map((s) => s.mag));

    /* Luz, niebla, cielo */
    scene.fog = new THREE.Fog(PALETA.noche, 110, 260);
    scene.add(new THREE.HemisphereLight(0xcfefff, 0x0a1a2a, 1.15));
    const sol = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sol.position.set(-40, 55, -25);
    sol.castShadow = !movil;
    sol.shadow.mapSize.set(1536, 1536);
    // Sol y relieve no se mueven: el mapa de sombras se calcula una sola vez
    ctx.renderer.shadowMap.autoUpdate = false; ctx.renderer.shadowMap.needsUpdate = true;
    Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    scene.add(sol);
    const relleno = new THREE.DirectionalLight(0x76eddb, 0.5); relleno.position.set(40, -20, 40); scene.add(relleno);

    /* Terreno real: relieve terrarium + imagen satelital (se leen al abrir la escena) */
    const zImg = movil ? 7 : 8;
    const [dem, img] = await Promise.all([
      // Primero las teselas guardadas en el servidor (tiles/dem y tiles/s2: Sentinel-2 2016, CC BY 4.0); internet solo de respaldo.
      mosaico(7, ['tiles/dem/{z}/{x}/{y}.png', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], LIM),
      mosaico(zImg, ['tiles/s2/{z}/{x}/{y}.jpg', 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], LIM),
    ]);
    marcar('teselas');
    await ceder(); marcar();
    const demData = dem.g.getImageData(0, 0, dem.cv.width, dem.cv.height).data;
    const sinRelieve = dem.fallos === dem.total;
    function elevKm(lon, lat) {
      if (sinRelieve) return 0;
      const [px, py] = dem.px(lon, lat);
      const i = (lim(Math.round(py), 0, dem.cv.height - 1) * dem.cv.width + lim(Math.round(px), 0, dem.cv.width - 1)) * 4;
      const m = demData[i] * 256 + demData[i + 1] + demData[i + 2] / 256 - 32768;
      return Math.max(0, m) / 1000;
    }
    const W = aX(LIM.este) - aX(LIM.oeste), D = aZ(LIM.sur) - aZ(LIM.norte);
    const seg = movil ? 110 : 170;
    const gT = new THREE.PlaneGeometry(W, D, seg, seg);
    gT.rotateX(-Math.PI / 2);
    gT.translate((aX(LIM.este) + aX(LIM.oeste)) / 2, 0, (aZ(LIM.sur) + aZ(LIM.norte)) / 2);
    const pos = gT.attributes.position, uv = gT.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      if (i && i % 6000 === 0) await ceder(); // por bloques: ninguna tarea larga
      const lon = CARTAGO[0] + pos.getX(i) * ESC_KM / KX, lat = CARTAGO[1] - pos.getZ(i) * ESC_KM / KY;
      pos.setY(i, elevKm(lon, lat) * RELIEVE / ESC_KM);
      const [px, py] = img.px(lon, lat);
      uv.setXY(i, px / img.cv.width, 1 - py / img.cv.height);
    }
    gT.computeVertexNormals();
    marcar('terreno'); await ceder(); marcar();
    const texT = new THREE.CanvasTexture(img.cv);
    texT.colorSpace = THREE.SRGBColorSpace; texT.anisotropy = 8;
    const matT = new THREE.MeshStandardMaterial({ map: img.fallos === img.total ? null : texT, color: img.fallos === img.total ? 0x4a6b4f : 0xffffff, roughness: 0.92, metalness: 0, transparent: false, opacity: 1, side: THREE.DoubleSide });
    const terreno = new THREE.Mesh(gT, matT);
    terreno.castShadow = terreno.receiveShadow = !movil;
    terreno.renderOrder = 2;
    scene.add(terreno);

    /* Caja de vidrio, marcas de profundidad y rejilla */
    const grupoCaja = new THREE.Group(); scene.add(grupoCaja);
    const xa = aX(LIM.oeste), xb = aX(LIM.este), za = aZ(LIM.norte), zb = aZ(LIM.sur);
    const PROF_CAJA = 210;
    let exag = 1.5;
    const ticks = [];
    function construirCaja() {
      grupoCaja.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      grupoCaja.clear();
      const yb = -PROF_CAJA / ESC_KM * exag;
      const P = [];
      const sq = (y) => { P.push(xa, y, za, xb, y, za, xb, y, za, xb, y, zb, xb, y, zb, xa, y, zb, xa, y, zb, xa, y, za); };
      sq(yb);
      for (const [x, z] of [[xa, za], [xb, za], [xb, zb], [xa, zb]]) P.push(x, 0, z, x, yb, z);
      const gB = new THREE.BufferGeometry(); gB.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      grupoCaja.add(new THREE.LineSegments(gB, new THREE.LineBasicMaterial({ color: PALETA.agua, transparent: true, opacity: 0.45 })));
      const Q = [];
      for (let k = 50; k < PROF_CAJA; k += 50) {
        const y = -k / ESC_KM * exag;
        Q.push(xa, y, za, xb, y, za, xa, y, za, xa, y, zb, xa, y, zb, xb, y, zb, xb, y, za, xb, y, zb);
      }
      const gQ = new THREE.BufferGeometry(); gQ.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3));
      grupoCaja.add(new THREE.LineSegments(gQ, new THREE.LineBasicMaterial({ color: PALETA.agua, transparent: true, opacity: 0.14 })));
      // Rejilla del piso cada 50 km
      const G = [];
      for (let x = Math.ceil(xa / 5) * 5; x <= xb; x += 5) G.push(x, yb, za, x, yb, zb);
      for (let z = Math.ceil(za / 5) * 5; z <= zb; z += 5) G.push(xa, yb, z, xb, yb, z);
      const gG = new THREE.BufferGeometry(); gG.setAttribute('position', new THREE.Float32BufferAttribute(G, 3));
      grupoCaja.add(new THREE.LineSegments(gG, new THREE.LineBasicMaterial({ color: PALETA.agua, transparent: true, opacity: 0.08 })));
      // Línea de Cartago hacia abajo
      const gC = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, yb, 0)]);
      const lC = new THREE.Line(gC, new THREE.LineDashedMaterial({ color: PALETA.oro, dashSize: 0.6, gapSize: 0.5, transparent: true, opacity: 0.7 }));
      lC.computeLineDistances(); grupoCaja.add(lC);
      for (const t of ticks) t.pos.set(xb + 0.3, -t.km / ESC_KM * exag, zb); // arista sureste: libre del panel
    }
    for (let k = 0; k <= 200; k += 50) ticks.push(Object.assign(rotulo(`${k} km`, new THREE.Vector3(), { clase: 'tick', prio: 6 }), { km: k }));
    construirCaja();

    marcar('caja'); await ceder(); marcar();
    /* Placa de Nazca (modelo: ajuste propio) */
    const M = placa.meta;
    const gP = new THREE.BufferGeometry();
    const vp = new Float32Array(placa.vertices.length * 3);
    gP.setAttribute('position', new THREE.BufferAttribute(vp, 3));
    gP.setIndex(placa.caras.flat());
    function posPlaca() {
      placa.vertices.forEach(([x, y, z], i) => { vp[i * 3] = x / ESC_KM; vp[i * 3 + 1] = -z / ESC_KM * exag; vp[i * 3 + 2] = -y / ESC_KM; });
      gP.attributes.position.needsUpdate = true; gP.computeVertexNormals(); gP.computeBoundingSphere();
    }
    posPlaca();
    const matP = new THREE.MeshStandardMaterial({ color: PALETA.agua, emissive: 0x0b4f55, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false });
    const mPlaca = new THREE.Mesh(gP, matP);
    const mPlacaW = new THREE.Mesh(gP, new THREE.MeshBasicMaterial({ color: PALETA.agua, wireframe: true, transparent: true, opacity: 0.035, depthWrite: false }));
    const grupoPlaca = new THREE.Group(); grupoPlaca.add(mPlaca, mPlacaW); scene.add(grupoPlaca);
    // Punto del rótulo de la placa: el vértice más cercano a 150 km de profundidad al este de Cartago
    let vRot = placa.vertices[0];
    for (const v of placa.vertices) if (Math.abs(v[2] - 140) + Math.abs(v[1]) * 0.3 < Math.abs(vRot[2] - 140) + Math.abs(vRot[1]) * 0.3) vRot = v;
    const rotPlaca = rotulo(`Placa de Nazca <small>Modelo (ajuste propio) · buzamiento ${num(M.buzamiento_grados)}°</small>`,
      () => new THREE.Vector3(vRot[0] / ESC_KM, -vRot[2] / ESC_KM * exag, -vRot[1] / ESC_KM), { prio: 7 });

    marcar('placa'); await ceder(); marcar();
    /* Sismos: InstancedMesh con brillo según su color */
    const geoE = new THREE.SphereGeometry(1, movil ? 10 : 14, movil ? 7 : 10);
    const matE = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05 });
    matE.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )\n  totalEmissiveRadiance += vColor * 0.55;\n  #endif'); };
    const mE = new THREE.InstancedMesh(geoE, matE, S.length);
    mE.frustumCulled = false;
    mE.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(S.length * 3).fill(1), 3); // desde el primer cuadro
    mE.castShadow = false;
    scene.add(mE);
    const radio = (m) => 0.22 * Math.pow(1.6, m - 4); // unidades de escena (1 = 10 km)
    const col = new THREE.Color();
    const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), esc = new THREE.Vector3(), pv = new THREE.Vector3();
    const visibles = []; // índices de S dibujados, en el orden de las instancias

    /* Ondas en la superficie para sismos M ≥ 5 que aparecen durante la animación */
    const ondas = [];
    const gO = new THREE.RingGeometry(0.85, 1, 64); gO.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(gO, new THREE.MeshBasicMaterial({ color: PALETA.oro, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 3; scene.add(m); ondas.push({ m, edad: 9 });
    }
    let iOnda = 0;
    function lanzarOnda(s) {
      const o = ondas[iOnda++ % ondas.length];
      o.m.position.set(aX(s.lon), elevKm(s.lon, s.lat) * RELIEVE / ESC_KM + 0.15, aZ(s.lat));
      o.edad = 0; o.mag = s.mag; o.m.visible = true;
    }

    /* Cartago y ciudades de referencia */
    const pin = (lon, lat) => new THREE.Vector3(aX(lon), elevKm(lon, lat) * RELIEVE / ESC_KM + 0.25, aZ(lat));
    const pCart = pin(...CARTAGO);
    const gPin = new THREE.SphereGeometry(0.38, 24, 16);
    const mPin = new THREE.Mesh(gPin, new THREE.MeshStandardMaterial({ color: PALETA.oro, emissive: PALETA.oro, emissiveIntensity: 0.9 }));
    mPin.position.copy(pCart); scene.add(mPin);
    const anillo = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PALETA.oro, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    anillo.position.copy(pCart); scene.add(anillo);
    rotulo('Cartago', pCart, { clase: 'cartago', prio: 10 });
    const CIUDADES = [['Cali', -76.532, 3.4516], ['Pereira', -75.6961, 4.8133], ['Armenia', -75.6812, 4.5339], ['Manizales', -75.5174, 5.0689], ['Medellín', -75.5636, 6.2518], ['Ibagué', -75.2322, 4.4389]];
    const gC2 = new THREE.SphereGeometry(0.22, 16, 12), mC2 = new THREE.MeshStandardMaterial({ color: 0xe6f1f5, emissive: 0x76eddb, emissiveIntensity: 0.4 });
    for (const [n, lon, lat] of CIUDADES) {
      const p = pin(lon, lat); const m = new THREE.Mesh(gC2, mC2); m.position.copy(p); scene.add(m);
      rotulo(n, p, { clase: 'mini', prio: 3 });
    }
    rotulo('Océano Pacífico', new THREE.Vector3(aX(-77.55), 0.3, aZ(3.4)), { clase: 'mini', prio: 2 });

    marcar('sismos_y_pines'); await ceder(); marcar();
    /* Panel de controles */
    const panel = ctx.h('div', 'l3-panel');
    panel.innerHTML = `
      <button class="l3-btn l3-plegar" aria-label="Plegar o desplegar el panel">▾</button>
      <h3>Sismos bajo nuestros pies</h3>
      <span class="l3-etq obs">Observado · USGS</span><span class="l3-etq mod">Placa: modelo propio</span>
      <p>Cada esfera es un sismo real (M ≥ 4, 200 km alrededor de Cartago). Los focos se hunden hacia el <b>oriente</b>: dibujan la placa de Nazca que baja bajo los Andes (<b>zona de Wadati-Benioff</b>).</p>
      <div class="l3-campo"><label for="l3mag">Magnitud mínima <output id="l3magV"></output></label><input id="l3mag" type="range" min="4" max="${MAG_MAX}" step="0.1" value="4"></div>
      <div class="l3-campo"><label for="l3a0">Desde el año <output id="l3a0V"></output></label><input id="l3a0" type="range" min="${ANIO_MIN}" max="${ANIO_MAX}" step="1" value="${ANIO_MIN}"></div>
      <div class="l3-campo"><label for="l3a1">Hasta el año <output id="l3a1V"></output></label><input id="l3a1" type="range" min="${ANIO_MIN}" max="${ANIO_MAX}" step="1" value="${ANIO_MAX}"></div>
      <div class="l3-campo"><label>Profundidad exagerada</label><div class="l3-fila" data-g="exag">
        <button class="l3-btn" data-v="1">×1</button><button class="l3-btn activo" data-v="1.5">×1,5</button><button class="l3-btn" data-v="3">×3</button></div></div>
      <div class="l3-fila"><button class="l3-btn activo" data-t="placa">🟦 Placa</button><button class="l3-btn" data-t="terreno">⛰️ Terreno: opaco</button></div>
      <div class="l3-dato" aria-live="polite">Dibujados: <b id="l3n">–</b> de ${S.length} · máx. <b id="l3pm">–</b> km</div>
      <p class="l3-nota">Ajuste de la placa: ${M.focos_usados} focos ≥ 60 km, mínimos cuadrados robustos; buzamiento ${num(M.buzamiento_grados)}° hacia el azimut ${M.azimut_buzamiento_grados}° (ESE), RMS ${num(M.rms_cuadratica_km)} km. Relieve ×${RELIEVE}.
      Unas ${S.filter((s) => s.prof === 10 || s.prof === 33).length} profundidades son fijas del catálogo (10 o 33 km) por falta de datos.
      Catálogo desde ${ANIO_MIN}. Toque una esfera para ver su ficha.
      ${dem.fallos ? `<br>⚠️ Relieve incompleto (${dem.fallos}/${dem.total} teselas sin conexión).` : ''}${img.fallos ? `<br>⚠️ Imagen satelital incompleta (${img.fallos}/${img.total}).` : ''}<br>
      Fuentes: sismos USGS ComCat (dominio público) · relieve Mapzen Terrain Tiles (AWS Open Data) · imagen Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contiene datos modificados de Copernicus Sentinel 2016, CC BY 4.0) guardada en tiles/s2; de respaldo, Esri World Imagery (Esri, Maxar, Earthstar Geographics) · placa: ajuste propio (tools/3d/ajustar_placa.py). Créditos: assets/3d/CREDITOS.md.</p>`;
    el.appendChild(panel);
    const $ = (s) => panel.querySelector(s);
    $('.l3-plegar').onclick = () => { panel.classList.toggle('plegado'); $('.l3-plegar').textContent = panel.classList.contains('plegado') ? '▴' : '▾'; };
    if (movil || matchMedia('(max-width: 900px)').matches) { panel.classList.add('plegado'); $('.l3-plegar').textContent = '▴'; }
    // Cualquier cambio en el panel pide un nuevo cuadro (dibujo bajo demanda)
    panel.addEventListener('click', () => { sucio = true; });
    panel.addEventListener('input', () => { sucio = true; });

    const ley = ctx.h('div', 'l3-leyenda', `<b>Profundidad del foco</b><div class="l3-barra-color" style="background:${ctx.gradienteCSS()}"></div>
      <div class="l3-escala"><span>0</span><span>50</span><span>100</span><span>150</span><span>200 km</span></div>
      <div class="l3-tamanos"><span><i style="width:6px;height:6px"></i>M4</span><span><i style="width:10px;height:10px"></i>M5</span><span><i style="width:16px;height:16px"></i>M6</span><span><i style="width:24px;height:24px"></i>M7</span></div>`);
    el.appendChild(ley);
    const reloj = ctx.h('div', 'l3-reloj', `<span id="l3anio">${ANIO_MAX}</span><small>Prof. ×<span id="l3ex">1,5</span> · relieve ×${RELIEVE}</small>`);
    el.appendChild(reloj);

    /* Estado de filtros y animación */
    const F = { mag: 4, a0: ANIO_MIN, a1: ANIO_MAX };
    let corte = Infinity;      // milisegundos: sismos posteriores no se ven (animación)
    let reproduciendo = false, tAnim = 0;
    const DUR = 18;            // segundos de 1973 → hoy
    const nacido = new Float32Array(S.length).fill(-1); // reloj en que apareció (para el pulso)
    let reloj3 = 0, sucio = true;
    const pasa = (s) => s.mag >= F.mag - 1e-9 && s.anio >= F.a0 && s.anio <= F.a1;

    function rehacerInstancias() {
      visibles.length = 0;
      let n = 0;
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        if (!pasa(s) || s.t > corte) continue;
        let k = 1;
        if (nacido[i] >= 0) { const e = reloj3 - nacido[i]; k = 1 + 1.6 * Math.exp(-e * 4); }
        pv.set(aX(s.lon), -s.prof / ESC_KM * exag, aZ(s.lat));
        const r = radio(s.mag) * k;
        mat4.compose(pv, q, esc.set(r, r, r));
        mE.setMatrixAt(n, mat4);
        mE.setColorAt(n, colorProf(s.prof, col));
        visibles.push(i); n++;
      }
      mE.count = n;
      mE.instanceMatrix.needsUpdate = true;
      if (mE.instanceColor) mE.instanceColor.needsUpdate = true;
      $('#l3n').textContent = n;
      $('#l3pm').textContent = n ? num(leerEstado().profMax, 1) : '–';
    }
    function leerEstado() {
      // Se lee de la malla instanciada (no del filtro): profundidad = −y·10/exag
      let pm = 0;
      for (let i = 0; i < mE.count; i++) { mE.getMatrixAt(i, mat4); pv.setFromMatrixPosition(mat4); pm = Math.max(pm, -pv.y * ESC_KM / exag); }
      return { visibles: mE.count, profMax: Math.round(pm * 1000) / 1000 };
    }

    const sync = () => {
      $('#l3magV').textContent = num(F.mag); $('#l3a0V').textContent = F.a0; $('#l3a1V').textContent = F.a1;
      sucio = true;
    };
    $('#l3mag').oninput = (e) => { F.mag = +e.target.value; sync(); };
    $('#l3a0').oninput = (e) => { F.a0 = +e.target.value; if (F.a0 > F.a1) { F.a1 = F.a0; $('#l3a1').value = F.a1; } sync(); };
    $('#l3a1').oninput = (e) => { F.a1 = +e.target.value; if (F.a1 < F.a0) { F.a0 = F.a1; $('#l3a0').value = F.a0; } sync(); };
    sync();
    panel.querySelectorAll('[data-g=exag] button').forEach((b) => b.onclick = () => {
      panel.querySelectorAll('[data-g=exag] button').forEach((x) => x.classList.toggle('activo', x === b));
      exag = +b.dataset.v; reloj.querySelector('#l3ex').textContent = num(exag, exag % 1 ? 1 : 0);
      construirCaja(); posPlaca(); sucio = true;
    });
    let modoT = 0;
    panel.querySelector('[data-t=placa]').onclick = (e) => { grupoPlaca.visible = !grupoPlaca.visible; e.currentTarget.classList.toggle('activo', grupoPlaca.visible); rotPlaca.activo = grupoPlaca.visible; };
    const bTer = panel.querySelector('[data-t=terreno]');
    function modoTerreno(m) {
      modoT = m;
      terreno.visible = m < 2; matT.opacity = m === 0 ? 1 : 0.38; matT.depthWrite = m === 0; matT.transparent = m !== 0; matT.needsUpdate = true;
      bTer.textContent = ['⛰️ Terreno: opaco', '⛰️ Terreno: translúcido', '⛰️ Terreno: oculto'][m];
    }
    bTer.onclick = () => modoTerreno((modoT + 1) % 3);

    /* Ficha al tocar un sismo: el más cercano en pantalla (≤ 22 px) */
    let tip = null;
    const marca = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: PALETA.oro, wireframe: true, transparent: true, opacity: 0.9 }));
    marca.visible = false; scene.add(marca);
    function cerrarTip() { if (tip) { tip.remove(); tip = null; } marca.visible = false; sucio = true; }
    function alTocar(x, y) {
      const Wd = el.clientWidth, Hd = el.clientHeight;
      let mejor = -1, dMin = 22;
      for (let n = 0; n < mE.count; n++) {
        mE.getMatrixAt(n, mat4); pv.setFromMatrixPosition(mat4).project(camera);
        if (pv.z > 1) continue;
        const d = Math.hypot((pv.x + 1) / 2 * Wd - x, (1 - pv.y) / 2 * Hd - y);
        if (d < dMin) { dMin = d; mejor = n; }
      }
      cerrarTip();
      if (mejor < 0) return;
      const s = S[visibles[mejor]];
      mE.getMatrixAt(mejor, mat4); pv.setFromMatrixPosition(mat4);
      marca.position.copy(pv); const r = radio(s.mag) * 1.6; marca.scale.set(r, r, r); marca.visible = true;
      const f = new Date(s.t);
      tip = ctx.h('div', 'l3-tip', `<button class="l3-x" aria-label="Cerrar ficha">×</button>
        <b>M ${num(s.mag)}</b> · ${f.toISOString().slice(0, 10)} (UTC)<br>
        Profundidad: <b style="font-size:13px">${num(s.prof)} km</b><br>${s.lugar}<br>
        <span class="l3-etq obs" style="margin-top:4px">Observado · USGS</span><br><a href="${s.url}" target="_blank" rel="noopener">Ficha del USGS ↗</a>`);
      el.appendChild(tip);
      tip.style.left = lim(x + 14, 8, Wd - tip.offsetWidth - 8) + 'px';
      tip.style.top = lim(y - tip.offsetHeight - 10, 8, Hd - tip.offsetHeight - 8) + 'px';
      tip.querySelector('.l3-x').onclick = cerrarTip;
    }

    /* Cámara */
    const V3D = { pos: movil ? [72, 40, 106] : [52, 26, 66], obj: [2, -9, 0] };
    camera.position.set(V3D.pos[0] * 1.6, V3D.pos[1] * 2.2, V3D.pos[2] * 1.6);
    controls.target.set(...V3D.obj);
    controls.maxDistance = 220; controls.minDistance = 8;
    ctx.volarA(V3D.pos, V3D.obj, 2.2);

    /* Vista de perfil (desde el sur) que encuadra toda la caja con la exageración vigente */
    function vistaCorte() {
      const alto = PROF_CAJA / ESC_KM * exag + 4, ancho = (xb - xa) + 6;
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
      const d = Math.max(alto / 2 / tv, ancho / 2 / th) * 1.18 + (zb - za) / 2;
      const yc = 2 - alto / 2;
      return { pos: [0, yc, d], obj: [0, yc, 0] };
    }
    function iniciarAnimacion() {
      tAnim = 0; reproduciendo = true; nacido.fill(-1);
      cerrarTip();
    }
    function actualizar(dt) {
      reloj3 += dt;
      let activo = sucio || reproduciendo || marca.visible;
      if (reproduciendo) {
        tAnim = Math.min(DUR, tAnim + dt);
        const t0 = Date.UTC(F.a0, 0, 1), t1 = Date.UTC(F.a1 + 1, 0, 1);
        const nuevo = t0 + (t1 - t0) * (tAnim / DUR);
        for (let i = 0; i < S.length; i++) {
          const s = S[i];
          if (s.t > corte && s.t <= nuevo && pasa(s)) { nacido[i] = reloj3; if (s.mag >= 5) lanzarOnda(s); }
        }
        corte = nuevo;
        reloj.querySelector('#l3anio').textContent = new Date(Math.min(corte, Date.UTC(F.a1, 11, 31))).getUTCFullYear();
        if (tAnim >= DUR) { reproduciendo = false; corte = Infinity; if (api.alCambiar) api.alCambiar(); }
        sucio = true;
      } else if (corte === Infinity) {
        const txt = F.a0 === F.a1 ? String(F.a1) : `${F.a0}–${F.a1}`;
        const eA = reloj.querySelector('#l3anio'); if (eA.textContent !== txt) eA.textContent = txt;
      }
      // pulsos vivos
      let pulsando = false;
      for (let i = 0; i < S.length; i++) if (nacido[i] >= 0 && reloj3 - nacido[i] < 1.2) { pulsando = true; break; }
      if (sucio || pulsando) { rehacerInstancias(); sucio = false; }
      if (pulsando) activo = true;
      for (const o of ondas) {
        if (o.edad > 3) { o.m.visible = false; continue; }
        activo = true;
        o.edad += dt;
        const r = 0.5 + o.edad * (1.5 + (o.mag - 5) * 1.2) * 2.2;
        o.m.scale.set(r, r, r); o.m.material.opacity = Math.max(0, 0.85 * (1 - o.edad / 3));
      }
      // El anillo de Cartago late solo mientras la escena está activa (en reposo no se redibuja nada)
      const pul = activo ? 1 + 0.25 * Math.sin(reloj3 * 3) : 1;
      anillo.scale.set(pul, pul, pul);
      if (marca.visible) marca.rotation.y += dt;
      return activo;
    }

    const api = {
      vistas: [
        { nombre: '🧊 3D', titulo: 'Vista en perspectiva', pos: V3D.pos, obj: V3D.obj, al: () => modoTerreno(0) },
        { nombre: '✂️ Corte O–E', titulo: 'Mirar desde el sur: el buzamiento de la placa hacia el oriente', pos: () => vistaCorte().pos, obj: () => vistaCorte().obj, al: () => modoTerreno(0) },
        { nombre: '🛰️ Arriba', titulo: 'Vista desde arriba con terreno translúcido', pos: [0, movil ? 125 : 95, 0.01], obj: [0, 0, 0], al: () => modoTerreno(1) },
      ],
      actualizar,
      alTocar,
      reproduciendo: () => reproduciendo,
      alternar() {
        if (reproduciendo) { reproduciendo = false; }
        else if (corte === Infinity) iniciarAnimacion();
        else reproduciendo = true;
      },
      reiniciar() {
        F.mag = 4; F.a0 = ANIO_MIN; F.a1 = ANIO_MAX;
        $('#l3mag').value = 4; $('#l3a0').value = ANIO_MIN; $('#l3a1').value = ANIO_MAX; sync();
        reproduciendo = false; corte = Infinity; nacido.fill(-1); cerrarTip();
        modoTerreno(0); ctx.volarA(V3D.pos, V3D.obj);
      },
      estado: () => ({ ...leerEstado(), total: S.length, filtros: { ...F }, exageracion: exag, animando: reproduciendo, relieve: !sinRelieve }),
      destruir() { cerrarTip(); },
    };
    // Arranca con la animación 1973 → hoy
    corte = -Infinity; iniciarAnimacion(); corte = Date.UTC(F.a0, 0, 1) - 1;
    return api;
  }

  /* ===================================================================
   * Escena 2 · La Tierra en corte (despiece con cuña, rayos P y S)
   * =================================================================== */
  async function crearTierra(ctx) {
    const { THREE, scene, camera, controls, el, movil, rotulo } = ctx;
    for (const k in tiempos) delete tiempos[k];
    marcar();
    const R = 10, KM = 6371 / R; // 1 unidad = 637,1 km
    const rr = (km) => (6371 - km) / KM; // radio de escena a una profundidad
    const datos = await fetch('assets/3d/rayos_tierra.json').then((r) => r.json());
    /* Sin textura fotográfica (no se pudo verificar la procedencia de la imagen disponible):
       la superficie es un océano estilizado con meridianos y paralelos cada 30°, dibujados aquí. */
    const tex = (() => {
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
      const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, '#2c5f8a'); gr.addColorStop(0.5, '#1d4f7c'); gr.addColorStop(1, '#2c5f8a');
      g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
      g.strokeStyle = 'rgba(118,237,219,0.55)'; g.lineWidth = 1.5;
      for (let i = 0; i <= 12; i++) { g.beginPath(); g.moveTo(i * 1024 / 12, 0); g.lineTo(i * 1024 / 12, 512); g.stroke(); }
      for (let j = 1; j < 6; j++) { g.beginPath(); g.moveTo(0, j * 512 / 6); g.lineTo(1024, j * 512 / 6); g.stroke(); }
      g.strokeStyle = 'rgba(255,202,128,0.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 256); g.lineTo(1024, 256); g.stroke();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    })();

    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x0a1420, 0.7));
    const sol = new THREE.DirectionalLight(0xfff4e0, 2.4); sol.position.set(-30, 18, 26); scene.add(sol);
    const contra = new THREE.DirectionalLight(0x76eddb, 0.6); contra.position.set(25, -10, -30); scene.add(contra);

    /* Estrellas (semilla fija) */
    let semilla = 7; const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    const nE = movil ? 700 : 1600, pE = new Float32Array(nE * 3);
    for (let i = 0; i < nE; i++) {
      const u = azar() * 2 - 1, th = azar() * Math.PI * 2, s = Math.sqrt(1 - u * u), d = 300 + azar() * 200;
      pE.set([s * Math.cos(th) * d, u * d, s * Math.sin(th) * d], i * 3);
    }
    const gE = new THREE.BufferGeometry(); gE.setAttribute('position', new THREE.BufferAttribute(pE, 3));
    scene.add(new THREE.Points(gE, new THREE.PointsMaterial({ color: 0xcfe8ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false })));

    await ceder();
    /* Material de las caras del corte: color por radio, convección animada, fronteras brillantes */
    const RAD = { moho: rr(35) - 0.14, d660: rr(660), cmb: rr(2891), icb: rr(5150) }; // corteza engrosada (no a escala)
    const uT = { value: 0 };
    const matCara = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT, uA: { value: 1 }, uMoho: { value: RAD.moho }, u660: { value: RAD.d660 }, uCmb: { value: RAD.cmb }, uIcb: { value: RAD.icb } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec2 vP; uniform float uT, uA, uMoho, u660, uCmb, uIcb;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*ruido(p); p *= 2.03; a *= 0.5; } return s; }
        float borde(float r, float b){ return 1.0 - smoothstep(0.0, 0.05, abs(r - b)); }
        void main(){
          float r = length(vP); float an = atan(vP.y, vP.x);
          vec2 q = vec2(r*1.3, an*3.0);
          float n = fbm(q + vec2(0.0, uT*0.05)) ;
          vec3 c;
          if (r < uIcb) { c = mix(vec3(1.0,0.95,0.78), vec3(1.0,0.76,0.30), pow(r/uIcb, 1.5)); }
          else if (r < uCmb) { float k = (r-uIcb)/(uCmb-uIcb); float sw = fbm(vec2(r*2.2 - uT*0.12, an*4.0 + uT*0.08));
            c = mix(vec3(1.0,0.58,0.10), vec3(0.90,0.33,0.04), k) * (0.78 + 0.4*sw); }
          else if (r < u660) { float k = (r-uCmb)/(u660-uCmb); float cv = fbm(vec2(r*1.1, an*2.5 - uT*0.03));
            c = mix(vec3(0.80,0.22,0.06), vec3(0.55,0.12,0.05), k) * (0.7 + 0.55*cv); }
          else if (r < uMoho) { c = vec3(0.45,0.13,0.06) * (0.8 + 0.4*n); }
          else { c = vec3(0.30,0.22,0.16) * (0.8 + 0.4*n); }
          float b = max(max(borde(r,uIcb), borde(r,uCmb)), max(borde(r,u660)*0.6, borde(r,uMoho)*0.8));
          c = mix(c, vec3(1.0,0.85,0.55), b*0.75);
          gl_FragColor = vec4(c, uA); // colores ya en sRGB: sin mapeo de tonos
        }`,
    });

    /* Cuerpo (270°) y cuña (90°) con sus caras */
    const dirPhi = (phi) => new THREE.Vector3(-Math.cos(phi), 0, Math.sin(phi));
    function cascara(phi0, largo, transparente) {
      const g = new THREE.SphereGeometry(R, movil ? 80 : 120, movil ? 56 : 84, phi0, largo);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (phi0 + uv.getX(i) * largo) / (Math.PI * 2));
      return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : 0x2a6fb0, roughness: 0.85, metalness: 0, transparent: !!transparente }));
    }
    function cara(phi) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(R * 0.999, 160, -Math.PI / 2, Math.PI), matCara);
      m.rotation.y = Math.PI + phi;
      return m;
    }
    const cuerpo = new THREE.Group();
    const capaTex = cascara(Math.PI / 2, Math.PI * 1.5);
    cuerpo.add(capaTex, cara(Math.PI / 2), cara(0));
    scene.add(cuerpo);
    const cuna = new THREE.Group();
    const cunaTex = cascara(0, Math.PI / 2, true);
    const matCaraC = matCara.clone(); matCaraC.transparent = true; matCaraC.uniforms = { ...matCara.uniforms, uA: { value: 1 } };
    const caraC1 = cara(0), caraC2 = cara(Math.PI / 2); caraC1.material = caraC2.material = matCaraC;
    cuna.add(cunaTex, caraC1, caraC2);
    scene.add(cuna);
    const dirCuna = dirPhi(Math.PI / 4);

    await ceder();
    /* Atmósfera (fresnel aditivo) */
    const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(clamp(1.0 + dot(vN, vV), 0.0, 1.0), 3.0); gl_FragColor = vec4(vec3(0.46,0.93,0.86)*f*1.4, f); }',
    }));
    scene.add(atm);

    marcar('globo'); await ceder(); marcar();
    /* Rayos: tubos sobre cada cara (P en la cara φ = 90°, S en la cara φ = 0°) */
    const enCara = (phi, gr, r) => {
      const d = dirPhi(phi), th = gr * Math.PI / 180;
      const fuera = dirCuna.clone().addScaledVector(d, -dirCuna.dot(d)).normalize().multiplyScalar(0.03);
      return new THREE.Vector3().addScaledVector(d, Math.sin(th) * r).add(new THREE.Vector3(0, Math.cos(th) * r, 0)).add(fuera);
    };
    const tubos = { P: [], S: [] };
    function hacerRayos(tipo, phi, color) {
      const grupo = new THREE.Group(); scene.add(grupo);
      for (const ray of datos[tipo]) {
        const pts = ray.pts.map(([g, rk]) => enCara(phi, g, rk / KM));
        if (pts.length < 2) continue;
        const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        const nSeg = Math.min(260, pts.length * 3);
        const g = new THREE.TubeGeometry(curva, nSeg, movil ? 0.045 : 0.04, 6, false);
        const nucleo = ray.nucleo === 'externo' || ray.nucleo === 'interno';
        const c = new THREE.Color(color); if (nucleo) c.lerp(new THREE.Color(0xffffff), 0.35);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, toneMapped: false }));
        let largo = 0; for (let i = 1; i < pts.length; i++) largo += pts[i].distanceTo(pts[i - 1]);
        const t = ray.t_s || largo * KM / (tipo === 'S' ? 6.0 : 11.0);
        const cabeza = new THREE.Mesh(new THREE.SphereGeometry(movil ? 0.11 : 0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
        grupo.add(m, cabeza);
        tubos[tipo].push({ m, g, t, curva, cabeza, total: g.index.count, choca: ray.t_s == null });
      }
      return grupo;
    }
    const gRP = hacerRayos('P', Math.PI / 2, 0x76eddb);
    const gRS = hacerRayos('S', 0, 0xffca80);

    marcar('rayos'); await ceder(); marcar();
    /* Arcos de sombra sobre la superficie */
    function arco(phi, g0, g1, color) {
      const pts = []; for (let g = g0; g <= g1 + 1e-6; g += 1) pts.push(enCara(phi, g, R * 1.012));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.13, 8, false), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      scene.add(m); return m;
    }
    const sp = datos.meta.sombra_P_grados, ss = datos.meta.sombra_S_desde_grados;
    const arcoP = arco(Math.PI / 2, sp[0], sp[1], 0xff5d73);
    const arcoS = arco(0, ss, 180, 0xff9f43);

    /* Foco del sismo */
    const foco = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    foco.position.set(0, R - 0.05, 0); scene.add(foco);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 48), new THREE.MeshBasicMaterial({ color: PALETA.oro, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
    halo.position.copy(foco.position); halo.rotation.x = -Math.PI / 2; scene.add(halo);

    /* Rótulos */
    const fmt = (v) => num(v, v % 1 ? 1 : 0);
    rotulo('Foco del sismo <small>ejemplo, en el polo del corte</small>', new THREE.Vector3(0, R + 0.4, 0), { clase: 'dorado', prio: 10 });
    rotulo(`Corteza 0–35 km <small>engrosada: no está a escala</small>`, enCara(0, 28, R - 0.07), { prio: 6, clase: 'mini' });
    rotulo('Manto <small>35–2891 km · sólido</small>', enCara(0, 55, rr(1500)), { prio: 7 });
    rotulo('Núcleo externo <small>2891–5150 km · líquido · radio 3480 km</small>', enCara(0, 150, rr(4000)), { prio: 8 });
    rotulo('Núcleo interno <small>5150–6371 km · sólido · radio 1221 km</small>', enCara(Math.PI / 2, 175, 0.6), { prio: 8, clase: 'dorado' });
    rotulo(`Sombra de P <small>${fmt(sp[0])}°–${fmt(sp[1])}° calculados · libro ≈104°–140°</small>`, enCara(Math.PI / 2, (sp[0] + sp[1]) / 2, R * 1.04), { prio: 9, clase: 'dorado' });
    rotulo(`Sombra de S <small>más allá de ${fmt(ss)}° calculado · libro ≈104°</small>`, enCara(0, (ss + 180) / 2, R * 1.04), { prio: 9, clase: 'dorado' });
    rotulo('Ondas P', enCara(Math.PI / 2, 35, rr(900)), { prio: 5, clase: 'mini' });
    rotulo('Ondas S', enCara(0, 35, rr(900)), { prio: 5, clase: 'mini' });
    for (const g of [30, 60, 90, 120, 150, 180]) rotulo(`${g}°`, enCara(Math.PI / 2, g, R * 1.1), { clase: 'mini', prio: 1 });

    /* Panel */
    const panel = ctx.h('div', 'l3-panel');
    panel.innerHTML = `
      <button class="l3-btn l3-plegar" aria-label="Plegar o desplegar el panel">▾</button>
      <h3>La Tierra en corte</h3>
      <span class="l3-etq sim">Simulación educativa</span><span class="l3-etq mod">Modelo de capas (PREM aprox.)</span>
      <p>Abrimos una cuña de la Tierra. Un sismo en la superficie lanza ondas <b style="color:#76eddb">P</b> (compresión, pasan por sólidos y líquidos) y <b style="color:#ffca80">S</b> (cizalla, solo sólidos). Al llegar al <b>núcleo líquido</b> las S se detienen y las P se desvían: por eso quedan <b>zonas de sombra</b>.</p>
      <div class="l3-fila"><button class="l3-btn activo" data-t="P">Ondas P</button><button class="l3-btn activo" data-t="S">Ondas S</button></div>
      <div class="l3-fila"><button class="l3-btn activo" data-t="corte">✂️ Cuña abierta</button><button class="l3-btn activo" data-t="tex">🌐 Retícula</button></div>
      <div class="l3-campo"><label for="l3vel">Velocidad de la animación <output id="l3velV">×100</output></label><input id="l3vel" type="range" min="25" max="300" step="25" value="100"></div>
      <div class="l3-dato">Radio terrestre <b>6371 km</b> · núcleo externo <b>r = 3480 km</b> (prof. 2891) · núcleo interno <b>r = 1221 km</b> (prof. 5150)</div>
      <p class="l3-nota">Rayos trazados con la ley de Snell esférica (p = r·sen i / v constante) sobre velocidades aproximadas a PREM (Dziewonski y Anderson, 1981). Calculado en este modelo: la sombra de P va de ${fmt(sp[0])}° a ${fmt(sp[1])}° y la de S empieza en ${fmt(ss)}° (los libros dan ≈104°–140°; la difracción en el borde del núcleo corre el límite real unos grados). Las ondas que cruzan el núcleo interno (PKIKP, Lehmann 1936) llegan débiles dentro de la sombra de P. Superficie estilizada (océano y retícula de 30°, dibujados por el programa; sin imagen satelital). Créditos: assets/3d/CREDITOS.md.</p>`;
    el.appendChild(panel);
    const $ = (s) => panel.querySelector(s);
    $('.l3-plegar').onclick = () => { panel.classList.toggle('plegado'); $('.l3-plegar').textContent = panel.classList.contains('plegado') ? '▴' : '▾'; };
    if (movil || matchMedia('(max-width: 900px)').matches) { panel.classList.add('plegado'); $('.l3-plegar').textContent = '▴'; }
    const reloj = ctx.h('div', 'l3-reloj', '<span id="l3t">0 min 0 s</span><small>tiempo desde el sismo</small>');
    el.appendChild(reloj);

    let abierto = true, apertura = 0, vel = 100, tSim = 0, reproduciendo = true, interactuo = false;
    const tMax = Math.max(...tubos.P.map((x) => x.t), ...tubos.S.map((x) => x.t)) + 60;
    $('#l3vel').oninput = (e) => { vel = +e.target.value; $('#l3velV').textContent = '×' + vel; };
    panel.querySelector('[data-t=P]').onclick = (e) => { gRP.visible = arcoP.visible = !gRP.visible; e.currentTarget.classList.toggle('activo', gRP.visible); };
    panel.querySelector('[data-t=S]').onclick = (e) => { gRS.visible = arcoS.visible = !gRS.visible; e.currentTarget.classList.toggle('activo', gRS.visible); };
    panel.querySelector('[data-t=corte]').onclick = (e) => { abierto = !abierto; e.currentTarget.classList.toggle('activo', abierto); e.currentTarget.textContent = abierto ? '✂️ Cuña abierta' : '✂️ Cuña cerrada'; };
    panel.querySelector('[data-t=tex]').onclick = (e) => {
      const on = !capaTex.material.map;
      for (const m of [capaTex.material, cunaTex.material]) { m.map = on ? tex : null; m.color.set(on && tex ? 0xffffff : 0x2a6fb0); m.needsUpdate = true; }
      e.currentTarget.classList.toggle('activo', on);
    };

    const dirCam = dirCuna.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.18).multiplyScalar(movil ? 42 : 31).add(new THREE.Vector3(0, movil ? 22 : 17, 0));
    const VIS = { pos: dirCam.toArray(), obj: [0, -0.5, 0] };
    camera.position.copy(dirCam.clone().multiplyScalar(1.8)); controls.target.set(...VIS.obj);
    controls.minDistance = 13; controls.maxDistance = 90;
    ctx.volarA(VIS.pos, VIS.obj, 2.4);
    controls.autoRotateSpeed = 0.35;

    function pose(dt) {
      const meta = abierto ? 1 : 0;
      apertura += (meta - apertura) * Math.min(1, dt * 2.2);
      const k = facil(lim(apertura, 0, 1));
      cuna.position.copy(dirCuna).multiplyScalar(k * 14);
      cuna.rotation.y = -k * 0.5;
      const op = 1 - lim((k - 0.35) / 0.5, 0, 1);
      cunaTex.material.opacity = op; matCaraC.uniforms.uA.value = op; matCaraC.depthWrite = op > 0.99;
      cuna.visible = op > 0.01;
      const verRayos = apertura > 0.6;
      for (const tipo of ['P', 'S']) for (const r of tubos[tipo]) {
        const f = verRayos ? lim(tSim / r.t, 0, 1) : 0;
        r.g.setDrawRange(0, Math.floor(r.total * f / 6) * 6);
        r.cabeza.visible = f > 0 && f < 1;
        if (r.cabeza.visible) r.cabeza.position.copy(r.curva.getPointAt(f));
      }
    }
    function actualizar(dt) {
      uT.value += dt;
      if (reproduciendo && apertura > 0.6) {
        tSim += dt * vel;
        if (tSim > tMax) tSim = 0;
      }
      const m = Math.floor(tSim / 60), s = Math.floor(tSim % 60);
      const txt = `${m} min ${s} s`, eT = reloj.querySelector('#l3t'); if (eT.textContent !== txt) eT.textContent = txt;
      const pul = 1 + 0.35 * Math.sin(uT.value * 4); halo.scale.set(pul, pul, pul);
      controls.autoRotate = !interactuo && !movil;
      pose(dt);
    }
    return {
      vistas: [
        { nombre: '🌍 Corte', titulo: 'Mirar dentro de la cuña', pos: VIS.pos, obj: VIS.obj, al: () => { interactuo = false; } },
        { nombre: '🅿️ Cara P', titulo: 'De frente a los rayos P', pos: [-(movil ? 52 : 37), 0, 4], obj: [0, 0, 4], al: () => { interactuo = true; } },
        { nombre: '🆂 Cara S', titulo: 'De frente a los rayos S', pos: [-4, 0, movil ? 52 : 37], obj: [-4, 0, 0], al: () => { interactuo = true; } },
      ],
      actualizar,
      alInteractuar() { interactuo = true; },
      reproduciendo: () => reproduciendo,
      alternar() { reproduciendo = !reproduciendo; },
      reiniciar() { tSim = 0; reproduciendo = true; abierto = true; interactuo = false; ctx.volarA(VIS.pos, VIS.obj); },
      estado: () => ({ tSim: Math.round(tSim), sombraP: sp, sombraS: ss, rayosP: tubos.P.length, rayosS: tubos.S.length, abierto }),
    };
  }

  /* ---------------- Registro de escenas ---------------- */
  const ESCENAS = {
    sismos: { titulo: 'Sismos bajo nuestros pies', corto: 'Sismos', icono: '🌋', crear: crearSismos },
    tierra: { titulo: 'La Tierra en corte', corto: 'Tierra', icono: '🌍', crear: crearTierra },
  };

  /* ===================================================================
   * Ventana grande
   * =================================================================== */
  async function abrir(escenaId = 'sismos') {
    if (!ESCENAS[escenaId]) escenaId = 'sismos';
    if (!ventana) {
      focoPrevio = document.activeElement;
      ventana = h('div', 'l3-fondo');
      ventana.setAttribute('role', 'dialog'); ventana.setAttribute('aria-modal', 'true'); ventana.setAttribute('aria-label', 'Laboratorio 3D');
      const caja = h('div', 'l3-ventana');
      const cab = h('div', 'l3-cab', '<h2>🧊 Laboratorio <b>3D</b> <span>· Cartago Viva 360 IA</span></h2>');
      const sel = h('div', 'l3-escenas'); sel.setAttribute('role', 'tablist');
      for (const [id, e] of Object.entries(ESCENAS)) {
        const b = h('button', 'l3-btn', `${e.icono} <span class="l3-largo">${e.titulo}</span><span class="l3-corto">${e.corto}</span>`); b.dataset.esc = id; b.title = e.titulo; b.setAttribute('role', 'tab');
        b.onclick = () => cambiar(id);
        sel.appendChild(b);
      }
      const x = h('button', 'l3-btn l3-cerrar', '×'); x.setAttribute('aria-label', 'Cerrar el Laboratorio 3D'); x.onclick = cerrar;
      cab.append(sel, x);
      const visor = h('div', 'l3-visor');
      caja.append(cab, visor); ventana.appendChild(caja);
      ventana.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
      ventana.addEventListener('click', (e) => { if (e.target === ventana) cerrar(); });
      document.body.appendChild(ventana);
      x.focus();
    }
    await cambiar(escenaId);
  }
  let cambiando = Promise.resolve();
  function cambiar(id) {
    cambiando = cambiando.then(async () => {
      if (!ventana) return;
      ventana.querySelectorAll('[data-esc]').forEach((b) => { const on = b.dataset.esc === id; b.classList.toggle('activo', on); b.setAttribute('aria-selected', on); });
      if (visorActual) { visorActual.destruir(); visorActual = null; }
      const visor = ventana.querySelector('.l3-visor');
      const asa = await montar(visor, id);
      if (!ventana) { asa.destruir(); return; }
      visorActual = asa;
    });
    return cambiando;
  }
  function cerrar() {
    if (visorActual) { visorActual.destruir(); visorActual = null; }
    if (ventana) { ventana.remove(); ventana = null; }
    if (focoPrevio && focoPrevio.focus) focoPrevio.focus();
  }
  function estado() { return visorActual ? visorActual.estado() : null; }
  function dibujar(dt) { if (visorActual) visorActual.dibujar(dt); }

  /* Botón 🧊 3D de la cabecera: se conecta solo (no requiere tocar app.js) */
  function conectar() {
    const b = document.getElementById('btnLab3D');
    if (b && !b.dataset.l3) { b.dataset.l3 = '1'; b.addEventListener('click', () => abrir()); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();

  return { abrir, cerrar, montar, estado, dibujar, ESCENAS, tiempos };
})();
