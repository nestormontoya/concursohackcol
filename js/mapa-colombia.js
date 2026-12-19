/**
 * ============================================================================
 *  MÓDULO: MapaColombia — mapa físico de Colombia, real y reutilizable
 * ============================================================================
 *  RESPONSABILIDAD  Montar, dentro de cualquier elemento, un mapa físico de
 *                   atlas: relieve sombreado con tintas hipsométricas, batimetría
 *                   del Pacífico y del Caribe, departamentos, ríos, cordilleras,
 *                   ciudades y, si se pide, un esquema tectónico (fosa, placas,
 *                   convergencia, volcanes activos y sismos por profundidad).
 *  API              MapaColombia.montar(elemento, opciones) →
 *                     { mapa, destruir(), agregarCapa(def), listo: Promise }
 *                   opciones: { tectonica, sismos (true|'colombia'|'cartago'|false),
 *                     volcanes, rios, departamentos, ciudades, leyenda,
 *                     titulo, alto (CSS), vista: 'colombia'|'pacifico'|[w,s,e,n] }
 *  DEPENDENCIAS     maplibregl (vendor/maplibre-gl), glifos vendor/glyphs.
 *  RENDIMIENTO      El mapa se crea SOLO cuando el elemento entra en pantalla
 *                   (IntersectionObserver). MapLibre dibuja bajo demanda: no hay
 *                   animaciones continuas; al salir de pantalla se detiene
 *                   cualquier movimiento de cámara.
 *  SIN CONEXIÓN     El relieve es una imagen local (data/colombia/relieve.webp):
 *                   el mapa funciona sin internet. El sombreado fino en línea
 *                   (zoom ≥ 7) se omite si no hay red. Sin WebGL se muestra la
 *                   imagen estática con un aviso.
 *  FUENTES          (ver data/colombia/FUENTES.md)
 *    Relieve y batimetría: Mapzen Terrain Tiles en AWS Open Data (SRTM, GMTED2010,
 *      ETOPO1), procesado por tools/generar_mapa_colombia.py.
 *    Departamentos: geoBoundaries gbOpen COL ADM1 (fuente IGAC), CC BY 4.0.
 *    Ríos: © colaboradores de OpenStreetMap (ODbL).
 *    Ciudades: Natural Earth (dominio público).
 *    Sismos: USGS ComCat (dominio público).
 *    Volcanes: coordenadas del Smithsonian GVP / SGC, contrastadas con Wikidata (CC0).
 *    Fosa: eje derivado del DEM (punto más profundo por franja de latitud). Límites
 *      de placa y bloques: rótulos esquemáticos (aproximados).
 * ============================================================================
 */
const MapaColombia = (() => {
  const RAIZ = document.baseURI.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const DIR = `${RAIZ}data/colombia/`;
  const DEM_EN_LINEA = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  const C = { noche: '#081929', agua: '#76eddb', oro: '#ffca80', texto: '#f6efe2', halo: 'rgba(6,16,28,0.92)' };
  const F = { reg: ['Noto Sans Regular'], med: ['Noto Sans Medium'], ita: ['Noto Sans Italic'] };
  const VISTAS = { colombia: [-79.6, -4.4, -66.7, 13.2], pacifico: [-83.2, -2.6, -66.8, 13.4] };

  /* Profundidad del hipocentro: mismos cortes y colores que el mapa principal (js/mapa.js). */
  const PROF = [[0, 35, '#ef4444', '< 35 km'], [35, 70, '#f59e0b', '35–70'], [70, 150, '#a3e635', '70–150'], [150, 999, '#38bdf8', '> 150']];
  const colorProf = ['step', ['get', 'prof'], PROF[0][2], 35, PROF[1][2], 70, PROF[2][2], 150, PROF[3][2]];

  /* Volcanes activos vigilados por el SGC. [nombre, lat, lon, prioridad de rótulo]
     Coordenadas del Smithsonian GVP/SGC (copia de Atlas Studio) contrastadas con Wikidata
     (CC0): diferencias < 0,04° (≈ 4 km). */
  const VOLCANES = [
    ['Nevado del Ruiz', 4.892, -75.324, 1], ['Santa Isabel', 4.820, -75.370, 3], ['Nevado del Tolima', 4.658, -75.330, 2],
    ['Cerro Machín', 4.487, -75.389, 2], ['Cerro Bravo', 5.092, -75.300, 3], ['Nevado del Huila', 2.930, -76.030, 1],
    ['Puracé', 2.317, -76.400, 1], ['Sotará', 2.108, -76.591, 3], ['Doña Juana', 1.500, -76.936, 3],
    ['Galeras', 1.221, -77.370, 1], ['Azufral', 1.086, -77.718, 3], ['Cumbal', 0.980, -77.883, 2], ['Chiles', 0.817, -77.938, 3],
  ];

  /* Ejes aproximados SOLO para colocar rótulos de relieve (no son datos). */
  const RELIEVE_ROT = [   // [texto, lon, lat, giro en grados (sentido horario)]
    ['CORDILLERA OCCIDENTAL', -76.62, 4.35, -72], ['CORDILLERA CENTRAL', -75.58, 3.7, -66],
    ['CORDILLERA ORIENTAL', -73.4, 5.7, -58], ['SERRANÍA DEL BAUDÓ', -77.42, 6.05, -82],
  ];
  const REGIONES = [
    ['S. N. de Santa Marta', -73.75, 10.62, 'm'], ['Llanos Orientales', -70.9, 5.0, 'r'], ['Amazonía', -71.6, -0.6, 'r'],
    ['La Guajira', -72.25, 11.75, 'r'], ['Serranía de la Macarena', -73.9, 2.55, 'm'],
    ['OCÉANO PACÍFICO', -81.2, 6.0, 'o'], ['MAR CARIBE', -76.6, 12.4, 'o'],
    ['VENEZUELA', -68.4, 8.6, 'p'], ['ECUADOR', -78.3, -1.6, 'p'], ['PERÚ', -74.6, -3.6, 'p'], ['BRASIL', -67.4, -1.8, 'p'], ['PANAMÁ', -80.4, 8.45, 'p'],
  ];
  const PLACAS = [
    ['PLACA DE NAZCA', -81.7, 1.3, 1], ['PLACA CARIBE', -79.4, 12.2, 1], ['PLACA SUDAMERICANA', -71.4, 1.9, 1],
    ['BLOQUE PANAMÁ-CHOCÓ', -77.85, 7.65, 2], ['BLOQUE ANDES DEL NORTE', -74.6, 7.6, 2],
  ];

  /* ---------- utilidades ---------- */
  const cache = {};
  function cargar(nombre) {
    if (!cache[nombre]) cache[nombre] = fetch(DIR + nombre).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} ${nombre}`); return r.json(); });
    return cache[nombre];
  }
  const pt = (lon, lat, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
  const fc = (features) => ({ type: 'FeatureCollection', features });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* Comprobación barata (sin crear un contexto extra); si aun así MapLibre no logra
     iniciar WebGL, el error se atrapa al crear el mapa y se usa la imagen estática. */
  const hayWebGL = () => !!(window.WebGL2RenderingContext || window.WebGLRenderingContext);

  /** Íconos dibujados en canvas (2× para pantallas densas). */
  function icono(tipo) {
    const s = tipo === 'volcan' ? 30 : tipo === 'diente' ? 22 : 34;
    const cv = document.createElement('canvas'); cv.width = cv.height = s;
    const g = cv.getContext('2d', { willReadFrequently: true });   // lienzo en CPU: getImageData sin lectura de la GPU
    if (tipo === 'volcan') {
      g.beginPath(); g.moveTo(s / 2, 3); g.lineTo(s - 3, s - 5); g.lineTo(3, s - 5); g.closePath();
      g.fillStyle = '#ff5a36'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#2a0c05'; g.stroke();
      g.beginPath(); g.moveTo(s / 2, 3); g.lineTo(s / 2 + 4, 10); g.lineTo(s / 2 - 4, 10); g.closePath(); g.fillStyle = '#ffd2a8'; g.fill();
    } else if (tipo === 'diente') {
      // triángulo que apunta hacia +y (a la DERECHA del sentido de la línea: placa que cabalga)
      g.beginPath(); g.moveTo(3, 2); g.lineTo(s - 3, 2); g.lineTo(s / 2, s - 3); g.closePath();
      g.fillStyle = '#ffca80'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#1a0f02'; g.stroke();
    } else {          // punta de flecha hacia +x
      g.beginPath(); g.moveTo(s - 2, s / 2); g.lineTo(3, 4); g.lineTo(10, s / 2); g.lineTo(3, s - 4); g.closePath();
      g.fillStyle = '#ffca80'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#1a0f02'; g.stroke();
    }
    return { width: s, height: s, data: g.getImageData(0, 0, s, s).data };
  }

  /* ---------- leyenda ---------- */
  function htmlLeyenda(op) {
    const hip = 'linear-gradient(90deg,#5d8a55 0%,#93ab68 12%,#bfbb7f 22%,#cfb07a 30%,#b98d5e 45%,#9a7458 60%,#8d7a6e 72%,#b7aca3 84%,#e9e6e2 94%,#fff 100%)';
    const bat = 'linear-gradient(90deg,#071a33 0%,#0b2747 30%,#11365c 50%,#184a72 70%,#22618a 88%,#3f8fad 100%)';
    let h = `<div class="mc-ley-fila"><span class="mc-ley-tit">Altitud</span><span class="mc-barra" style="background:${hip}"></span><span class="mc-esc"><b>0</b><b>2000</b><b>4000</b><b>5400 m</b></span></div>
      <div class="mc-ley-fila"><span class="mc-ley-tit">Profundidad del mar</span><span class="mc-barra" style="background:${bat}"></span><span class="mc-esc"><b>−5000</b><b>−2000</b><b>0 m</b></span></div>`;
    if (op.tectonica || op.volcanes || op.sismos) {
      h += '<div class="mc-ley-simbolos">';
      if (op.tectonica) h += '<span><i class="mc-s-fosa"></i>Fosa (subducción)</span><span><i class="mc-s-flecha"></i>Convergencia</span>';
      if (op.volcanes) h += '<span><i class="mc-s-volcan"></i>Volcán activo</span>';
      h += '</div>';
      if (op.sismos) {
        h += `<div class="mc-ley-fila"><span class="mc-ley-tit">Sismos M ≥ 4 por profundidad</span><span class="mc-prof">${PROF.map((p) => `<span><i style="background:${p[2]}"></i>${p[3]}</span>`).join('')}</span></div>`;
      }
    }
    return h;
  }

  function fuentesTexto(op) {
    const f = ['Relieve: Mapzen Terrain Tiles (SRTM, ETOPO1)', 'Límites: IGAC vía geoBoundaries (CC BY 4.0)', 'Ríos: © OpenStreetMap (ODbL)', 'Ciudades: Natural Earth'];
    if (op.sismos) f.push(op.sismos === 'cartago' ? 'Sismos: USGS, 200 km de Cartago' : 'Sismos: USGS 1990–2026');
    if (op.volcanes) f.push('Volcanes: SGC / Smithsonian GVP');
    if (op.tectonica) f.push('Placas y bloques: esquema aproximado');
    return f.join(' · ');
  }

  /* ---------- montaje ---------- */
  function montar(el, opciones = {}) {
    const op = { rios: true, departamentos: true, ciudades: true, leyenda: true, vista: null, ...opciones };
    if (op.tectonica) { if (op.volcanes === undefined) op.volcanes = true; if (op.sismos === undefined) op.sismos = true; }
    const vista = Array.isArray(op.vista) ? op.vista : VISTAS[op.vista || (op.tectonica ? 'pacifico' : 'colombia')];

    const raiz = document.createElement('figure');
    raiz.className = 'mc-mapa';
    if (op.alto) raiz.style.setProperty('--mc-alto', op.alto);
    raiz.innerHTML = `
      ${op.titulo ? `<figcaption class="mc-titulo">${esc(op.titulo)}</figcaption>` : ''}
      <div class="mc-marco">
        <div class="mc-lienzo" role="region" aria-label="${esc(op.titulo || 'Mapa físico de Colombia')}">
          <div class="mc-cargando" aria-live="polite"><span></span>Cargando capas del mapa…</div>
        </div>
        ${op.leyenda ? `<details class="mc-leyenda" open><summary>Leyenda</summary><div class="mc-ley-cuerpo">${htmlLeyenda(op)}</div></details>` : ''}
        <div class="mc-tip" role="status" hidden></div>
      </div>
      <p class="mc-fuentes">${esc(fuentesTexto(op))}</p>`;
    el.appendChild(raiz);
    const lienzo = raiz.querySelector('.mc-lienzo');
    const tip = raiz.querySelector('.mc-tip');
    const ley = raiz.querySelector('.mc-leyenda');
    if (ley && (window.matchMedia('(max-width: 600px)').matches || (el.clientWidth > 0 && el.clientWidth < 620))) ley.open = false;   // recuadros angostos: leyenda plegada

    let map = null, destruido = false, io = null, ro = null;
    const pendientes = [];
    let resolverListo, rechazarListo;
    const listo = new Promise((res, rej) => { resolverListo = res; rechazarListo = rej; });
    listo.catch(() => {});

    function estatico(motivo) {
      lienzo.innerHTML = `<img class="mc-estatico" src="${DIR}relieve.webp" alt="Relieve sombreado de Colombia y sus mares (imagen estática)">
        <p class="mc-aviso">${esc(motivo)}</p>`;
    }

    async function crear() {
      if (map || destruido) return;
      if (typeof maplibregl === 'undefined' || !hayWebGL()) {
        estatico('Este equipo no tiene WebGL: se muestra la imagen estática del relieve (sin capas interactivas).');
        rechazarListo(new Error('sin WebGL')); return;
      }
      let rel;
      try { rel = await cargar('relieve.json'); } catch (e) {
        lienzo.querySelector('.mc-cargando').textContent = 'No se pudieron leer los datos del mapa (data/colombia).';
        rechazarListo(e); return;
      }
      if (destruido) return;
      // descargas en paralelo mientras MapLibre prepara el estilo
      ['contorno.geojson', op.departamentos && 'departamentos.geojson', op.rios && 'rios.geojson', op.ciudades && 'ciudades.geojson',
        op.tectonica && 'fosa.geojson', op.sismos && op.sismos !== 'cartago' && 'sismos_m4_1990.json'].filter(Boolean).forEach((f) => cargar(f).catch(() => {}));
      const [w, s, e, n] = vista;
      try { map = new maplibregl.Map({
        container: lienzo,
        bounds: [[w, s], [e, n]],
        fitBoundsOptions: { padding: 8 },
        maxBounds: [rel.coordinates[3], rel.coordinates[1]],
        minZoom: 3.6, maxZoom: 10.5,
        dragRotate: false, pitchWithRotate: false,
        cooperativeGestures: true,
        attributionControl: false,
        fadeDuration: 150,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + rueda del ratón para acercar el mapa',
          'CooperativeGesturesHandler.MacHelpText': 'Use ⌘ + rueda para acercar el mapa',
          'CooperativeGesturesHandler.MobileHelpText': 'Use dos dedos para mover el mapa',
          'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar',
        },
        style: {
          version: 8,
          glyphs: `${RAIZ}vendor/glyphs/{fontstack}/{range}.pbf`,
          sources: {
            relieve: { type: 'image', url: `${DIR}relieve.webp`, coordinates: rel.coordinates },
            // Relieve «local primero» (tiles/dem; protocolo cvdem:// de js/mapa.js) y AWS solo de respaldo.
            dem: { type: 'raster-dem', tiles: [typeof Mapa !== 'undefined' && Mapa.demUrl ? Mapa.demUrl() : DEM_EN_LINEA], tileSize: 256, encoding: 'terrarium', minzoom: 6, maxzoom: 11 },
          },
          layers: [
            { id: 'fondo', type: 'background', paint: { 'background-color': C.noche } },
            { id: 'relieve', type: 'raster', source: 'relieve', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-contrast': 0.05 } },
            { id: 'sombra-fina', type: 'hillshade', source: 'dem', minzoom: 7, paint: {
              'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 7, 0.0, 8, 0.35, 10, 0.5],
              'hillshade-shadow-color': 'rgba(20,14,8,0.55)', 'hillshade-highlight-color': 'rgba(255,250,235,0.25)', 'hillshade-accent-color': 'rgba(0,0,0,0)' } },
          ],
        },
      }); } catch (err) {
        map = null;
        estatico('No se pudo iniciar WebGL en este equipo: se muestra la imagen estática del relieve.');
        rechazarListo(err); return;
      }
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-right');
      // Sin red, las teselas del sombreado fino fallan: no es grave (el relieve local sigue).
      map.on('error', (ev) => { const src = ev && (ev.sourceId || (ev.source && ev.source.id)); if (src === 'dem') return; if (ev && ev.error) console.warn('MapaColombia:', ev.error.message || ev.error); });
      map.on('load', () => { capas().catch((err) => console.warn('MapaColombia:', err)); });
    }

    async function capas() {
      ['volcan', 'diente', 'flecha'].forEach((k) => map.addImage(`mc-${k}`, icono(k), { pixelRatio: 2 }));
      const [deps, cont, rios, ciud] = await Promise.all([
        op.departamentos ? cargar('departamentos.geojson') : null, cargar('contorno.geojson'),
        op.rios ? cargar('rios.geojson') : null, op.ciudades ? cargar('ciudades.geojson') : null]);
      if (destruido) return;
      const add = (l) => map.addLayer(l);
      /* Las capas se agregan por grupos, un cuadro de animación por grupo: así la
         compilación de sombreadores de WebGL no se acumula en una sola tarea larga. */
      const cuadro = () => new Promise((r) => { let h = false; const ok = () => { if (!h) { h = true; setTimeout(r, 0); } }; map.once('render', ok); setTimeout(ok, 120); });

      // países vecinos atenuados (Colombia en foco)
      map.addSource('contorno', { type: 'geojson', data: cont });
      add({ id: 'mascara', type: 'fill', source: 'contorno', filter: ['==', ['get', 'tipo'], 'mascara'], paint: { 'fill-color': C.noche, 'fill-opacity': 0.34 } });
      if (deps) {
        map.addSource('deps', { type: 'geojson', data: deps, generateId: true });
        add({ id: 'deps-relleno', type: 'fill', source: 'deps', paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['boolean', ['feature-state', 'sobre'], false], 0.10, 0] } });
        add({ id: 'deps-borde', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(255,246,228,0.55)', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 8, 1.1], 'line-dasharray': [3, 2] } });
      }
      await cuadro(); if (destruido) return;
      add({ id: 'pais-halo', type: 'line', source: 'contorno', filter: ['==', ['get', 'tipo'], 'contorno'], paint: { 'line-color': 'rgba(8,25,41,0.55)', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 8, 6], 'line-blur': 1 } });
      add({ id: 'pais-borde', type: 'line', source: 'contorno', filter: ['==', ['get', 'tipo'], 'contorno'], paint: { 'line-color': C.oro, 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 8, 2] } });
      if (rios) {
        map.addSource('rios', { type: 'geojson', data: rios });
        add({ id: 'rios', type: 'line', source: 'rios', filter: ['!', ['has', 'rotulo']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: {
          'line-color': '#7fd3f0', 'line-opacity': 0.9,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'rango'], 1, 1.2, 0.5], 8, ['match', ['get', 'rango'], 1, 2.6, 1.3]] } });
      }

      await cuadro(); if (destruido) return;
      // ---- capas temáticas de tectónica (debajo de los rótulos) ----
      if (op.tectonica) {
        const fosa = await cargar('fosa.geojson');
        map.addSource('fosa', { type: 'geojson', data: fosa });
        add({ id: 'fosa-halo', type: 'line', source: 'fosa', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': 'rgba(0,0,0,0.55)', 'line-width': 5, 'line-blur': 1.5 } });
        add({ id: 'fosa', type: 'line', source: 'fosa', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.oro, 'line-width': 2 } });
        add({ id: 'fosa-dientes', type: 'symbol', source: 'fosa', layout: { 'symbol-placement': 'line', 'symbol-spacing': 34, 'icon-image': 'mc-diente', 'icon-size': ['interpolate', ['linear'], ['zoom'], 4, 0.8, 7, 1.15], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-offset': [0, 7] } });
        // flecha de convergencia (Nazca respecto a Sudamérica, hacia el E)
        const fin = [-80.15, 3.05], ini = [-82.55, 2.85];
        map.addSource('conv', { type: 'geojson', data: fc([
          { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [ini, fin] } },
          pt(fin[0], fin[1], { flecha: 1 }),
          pt(-81.35, 3.2, { texto: '5–6 cm/año\n(GPS, aprox.)' }),
        ]) });
        add({ id: 'conv-linea', type: 'line', source: 'conv', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': C.oro, 'line-width': 3.2 } });
        add({ id: 'conv-punta', type: 'symbol', source: 'conv', filter: ['has', 'flecha'], layout: { 'icon-image': 'mc-flecha', 'icon-size': 0.95, 'icon-rotate': 4.8, 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true } });
        await cuadro(); if (destruido) return;
        if (op.sismos) { await capaSismos(); await cuadro(); if (destruido) return; }
      } else if (op.sismos) { await capaSismos(); await cuadro(); if (destruido) return; }

      // ---- rótulos (de abajo hacia arriba; los superiores tienen prioridad) ----
      map.addSource('regiones', { type: 'geojson', data: fc(REGIONES.map(([t, lo, la, k]) => pt(lo, la, { t, k }))) });
      add({ id: 'rot-regiones', type: 'symbol', source: 'regiones', layout: {
        'text-field': ['get', 't'], 'text-font': ['match', ['get', 'k'], 'o', ['literal', F.ita], 'r', ['literal', F.ita], ['literal', F.med]],
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'k'], 'o', 11, 'p', 10.5, 10], 7, ['match', ['get', 'k'], 'o', 16, 'p', 15, 14]],
        'text-letter-spacing': ['match', ['get', 'k'], 'o', 0.3, 'p', 0.25, 0.08], 'text-max-width': 8 },
        paint: { 'text-color': ['match', ['get', 'k'], 'o', '#9fdcf2', 'p', 'rgba(255,255,255,0.62)', 'm', '#f3dcb5', '#e8f0d8'], 'text-halo-color': C.halo, 'text-halo-width': ['match', ['get', 'k'], 'o', 0.8, 1.3] } });
      map.addSource('cordilleras', { type: 'geojson', data: fc(RELIEVE_ROT.map(([t, lo, la, g]) => pt(lo, la, { t, g }))) });
      add({ id: 'rot-cordilleras', type: 'symbol', source: 'cordilleras', layout: {
        'text-field': ['get', 't'], 'text-font': F.med, 'text-letter-spacing': 0.2,
        'text-rotate': ['get', 'g'], 'text-rotation-alignment': 'map', 'text-max-width': 40,
        'text-allow-overlap': true, 'text-ignore-placement': true,
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, 8.5, 6, 11.5, 8, 14.5] },
        paint: { 'text-color': '#fbe7c4', 'text-halo-color': 'rgba(40,24,10,0.85)', 'text-halo-width': 1.4 } });
      if (rios) {
        add({ id: 'rot-rios', type: 'symbol', source: 'rios', filter: ['has', 'rotulo'], minzoom: 4.3, layout: {
          'text-field': ['get', 'nombre'], 'text-font': F.ita, 'text-rotate': ['get', 'giro'], 'text-rotation-alignment': 'map',
          'text-size': ['interpolate', ['linear'], ['zoom'], 4.3, 9.5, 8, 13], 'text-letter-spacing': 0.06, 'text-offset': [0, -0.75] },
          paint: { 'text-color': '#a9e6fb', 'text-halo-color': 'rgba(4,24,44,0.9)', 'text-halo-width': 1.3 } });
      }
      await cuadro(); if (destruido) return;
      if (op.volcanes) {
        map.addSource('volcanes', { type: 'geojson', data: fc(VOLCANES.map(([t, la, lo, r]) => pt(lo, la, { t, r }))) });
        add({ id: 'volcanes', type: 'symbol', source: 'volcanes', layout: {
          'icon-image': 'mc-volcan', 'icon-size': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 8, 1], 'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'r'],
          'text-field': ['step', ['zoom'], ['case', ['==', ['get', 'r'], 1], ['get', 't'], ''], 6.2, ['case', ['<=', ['get', 'r'], 2], ['get', 't'], ''], 7.5, ['get', 't']],
          'text-font': F.med, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9.5, 8, 12.5], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.75, 'text-optional': true },
          paint: { 'text-color': '#ffd9c7', 'text-halo-color': C.halo, 'text-halo-width': 1.4 } });
      }
      if (ciud) {
        map.addSource('ciudades', { type: 'geojson', data: ciud });
        add({ id: 'ciudades-punto', type: 'circle', source: 'ciudades', filter: ['any', ['<=', ['get', 'rango'], 4], ['>=', ['zoom'], 5.6], ['==', ['get', 'nombre'], 'Cartago']], paint: {
          'circle-radius': ['case', ['==', ['get', 'nombre'], 'Cartago'], 4.5, ['==', ['get', 'capital'], 1], 4, 2.6],
          'circle-color': ['case', ['==', ['get', 'nombre'], 'Cartago'], C.agua, '#ffffff'], 'circle-stroke-color': '#0a1624', 'circle-stroke-width': 1.3 } });
        add({ id: 'ciudades-rot', type: 'symbol', source: 'ciudades', filter: ['any', ['<=', ['get', 'rango'], 4], ['>=', ['zoom'], 5.6], ['==', ['get', 'nombre'], 'Cartago']], layout: {
          'text-field': ['get', 'nombre'], 'text-font': ['case', ['any', ['==', ['get', 'capital'], 1], ['==', ['get', 'nombre'], 'Cartago']], ['literal', F.med], ['literal', F.reg]],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['==', ['get', 'capital'], 1], 12, 10], 8, ['case', ['==', ['get', 'capital'], 1], 15, 13]],
          'text-variable-anchor': ['right', 'left', 'top', 'bottom'], 'text-radial-offset': 0.6, 'text-optional': false,
          'symbol-sort-key': ['case', ['==', ['get', 'nombre'], 'Cartago'], 0, ['get', 'rango']] },
          paint: { 'text-color': ['case', ['==', ['get', 'nombre'], 'Cartago'], C.agua, '#ffffff'], 'text-halo-color': C.halo, 'text-halo-width': 1.5 } });
      }
      // rótulos de la tectónica: arriba de todo (prioridad de colocación)
      if (op.tectonica) {
        map.addSource('placas', { type: 'geojson', data: fc(PLACAS.map(([t, lo, la, r]) => pt(lo, la, { t, r }))) });
        add({ id: 'placas', type: 'symbol', source: 'placas', layout: {
          'text-field': ['get', 't'], 'text-font': F.med, 'text-letter-spacing': 0.22, 'text-max-width': 9,
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['match', ['get', 'r'], 1, 12, 9.5], 7, ['match', ['get', 'r'], 1, 17, 13]] },
          paint: { 'text-color': C.oro, 'text-opacity': 0.92, 'text-halo-color': C.halo, 'text-halo-width': 1.6 } });
        add({ id: 'fosa-rotulo', type: 'symbol', source: 'fosa', layout: { 'symbol-placement': 'line-center', 'text-field': 'Fosa de Colombia', 'text-font': F.med,
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 13.5], 'text-offset': [0, -1.1], 'text-letter-spacing': 0.06, 'text-allow-overlap': true, 'text-keep-upright': true, 'text-max-angle': 40 },
          paint: { 'text-color': '#fff4df', 'text-halo-color': C.halo, 'text-halo-width': 1.5 } });
        add({ id: 'conv-texto', type: 'symbol', source: 'conv', filter: ['has', 'texto'], layout: { 'text-field': ['get', 'texto'], 'text-font': F.med, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 13], 'text-anchor': 'bottom', 'text-max-width': 14 },
          paint: { 'text-color': '#fff4df', 'text-halo-color': C.halo, 'text-halo-width': 1.5 } });
      }
      interacciones();
      lienzo.querySelector('.mc-cargando')?.remove();
      pendientes.splice(0).forEach((f) => f());
      resolverListo(map);
    }

    async function capaSismos() {
      let feats;
      if (op.sismos === 'cartago') {
        const g = await fetch(`${RAIZ}data/sismos.geojson`).then((r) => r.json());
        feats = g.features.map((f) => pt(f.geometry.coordinates[0], f.geometry.coordinates[1], { mag: f.properties.mag, prof: f.properties.prof_km, anio: new Date(f.properties.tiempo).getUTCFullYear() }));
      } else {
        const d = await cargar('sismos_m4_1990.json');
        feats = d.datos.map(([lo, la, prof, mag, anio]) => pt(lo, la, { mag, prof, anio }));
      }
      if (destruido) return;
      map.addSource('sismos', { type: 'geojson', data: fc(feats) });
      map.addLayer({ id: 'sismos', type: 'circle', source: 'sismos', filter: ['any', ['>=', ['zoom'], 6.5], ['>=', ['get', 'mag'], 4.5]], layout: { 'circle-sort-key': ['get', 'mag'] }, paint: {
        'circle-color': colorProf,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['interpolate', ['linear'], ['get', 'mag'], 4.5, 1.3, 6, 3.2, 7.5, 6.5], 8, ['interpolate', ['linear'], ['get', 'mag'], 4, 3, 6, 7, 7.5, 13]],
        'circle-opacity': 0.72, 'circle-stroke-color': 'rgba(5,12,22,0.75)', 'circle-stroke-width': 0.6 } });
    }

    function interacciones() {
      let depSobre = null;
      const mostrar = (html, p) => { tip.innerHTML = html; tip.hidden = false; tip.style.left = `${p.x + lienzo.offsetLeft}px`; tip.style.top = `${p.y + lienzo.offsetTop}px`; };
      const ocultar = () => { tip.hidden = true; };
      const consulta = (p) => {
        const ids = ['volcanes', 'sismos', 'deps-relleno'].filter((i) => map.getLayer(i));
        const f = map.queryRenderedFeatures([[p.x - 5, p.y - 5], [p.x + 5, p.y + 5]], { layers: ids });
        return f.find((x) => x.layer.id === 'volcanes') || f.find((x) => x.layer.id === 'sismos') || f.find((x) => x.layer.id === 'deps-relleno');
      };
      const marcarDep = (f) => {
        const id = f && f.layer.id === 'deps-relleno' ? f.id : null;
        if (depSobre !== null && depSobre !== id) map.setFeatureState({ source: 'deps', id: depSobre }, { sobre: false });
        if (id !== null && id !== undefined) map.setFeatureState({ source: 'deps', id }, { sobre: true });
        depSobre = id ?? null;
      };
      const texto = (f) => {
        const q = f.properties;
        if (f.layer.id === 'volcanes') return `<b>${esc(q.t)}</b><span>Volcán activo · vigilado por el SGC</span>`;
        if (f.layer.id === 'sismos') return `<b>M ${Number(q.mag).toFixed(1)}</b><span>${Math.round(q.prof)} km de profundidad · ${q.anio}</span><span class="mc-tag">Observado · USGS</span>`;
        return `<b>${esc(q.nombre)}</b>`;
      };
      map.on('mousemove', (ev) => {
        const f = consulta(ev.point); marcarDep(f);
        map.getCanvas().style.cursor = f && f.layer.id !== 'deps-relleno' ? 'pointer' : '';
        if (f) mostrar(texto(f), ev.point); else ocultar();
      });
      map.on('mouseout', () => { ocultar(); marcarDep(null); });
      map.on('click', (ev) => { const f = consulta(ev.point); marcarDep(f); if (f) mostrar(texto(f), ev.point); else ocultar(); });
      map.on('movestart', ocultar);
    }

    function agregarCapa(def) {
      // def: { id, datos (GeoJSON u URL), tipo: 'circle'|'line'|'fill'|'symbol', paint, layout, filtro, antesDe }
      const hacer = () => {
        if (!map.getSource(def.id)) map.addSource(def.id, { type: 'geojson', data: def.datos });
        map.addLayer({ id: def.id, type: def.tipo || 'circle', source: def.id, ...(def.paint ? { paint: def.paint } : {}), ...(def.layout ? { layout: def.layout } : {}), ...(def.filtro ? { filter: def.filtro } : {}) }, def.antesDe && map.getLayer(def.antesDe) ? def.antesDe : undefined);
      };
      if (map && map.isStyleLoaded() && !lienzo.querySelector('.mc-cargando')) hacer(); else pendientes.push(hacer);
      return api;
    }

    function destruir() {
      destruido = true;
      if (io) io.disconnect(); if (ro) ro.disconnect();
      if (map) { map.remove(); map = null; }
      raiz.remove();
    }

    // Crear solo al ser visible; luego, pausar movimientos fuera de pantalla.
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((ent) => {
        const vis = ent.some((x) => x.isIntersecting);
        if (vis && !map) crear();
        else if (!vis && map) map.stop();
      }, { rootMargin: '200px' });
      io.observe(raiz);
    } else crear();
    if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { if (map) map.resize(); }); ro.observe(lienzo); }

    const api = { get mapa() { return map; }, listo, destruir, agregarCapa };
    return api;
  }

  return { montar, VOLCANES };
})();
