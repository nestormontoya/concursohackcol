/* ============================================================================
 *  pangea3d.js — «De Pangea a hoy»: globo 3D con paleogeografía REAL
 * ----------------------------------------------------------------------------
 *  QUÉ HACE   Muestra las líneas de costa reconstruidas de 250 Ma a hoy sobre
 *             un globo 3D (o un mapa plano) con océano en degradado de
 *             profundidad, plataforma continental, relieve sombreado, costa
 *             brillante, atmósfera y estrellas. Interpola entre pasos de 10 Ma
 *             (fundido con umbral suave), dibuja los límites de placa del
 *             modelo, rotula continentes y océanos (medidos para no encimarse)
 *             y sigue a Colombia y a las evidencias de Wegener en el pasado.
 *  DATOS      data/paleo_costas.json (generado por tools/descargar_paleo.py):
 *             GPlates Web Service, modelo Müller et al. (2019), Tectonics,
 *             EarthByte, licencia CC BY 4.0. Costas, límites de placa y puntos
 *             ancla reconstruidos cada 10 Ma.
 *  DEPENDE    three.js 0.170.0 y OrbitControls, cargados BAJO DEMANDA con
 *             import() desde jsDelivr (+esm: una sola instancia de three).
 *  API        Pangea3D.montar(elemento, { tiempoInicial = 250, animar, alFallar })
 *               → { destruir(), irA(ma), estado() }
 *             · animar: bucle externo (ctx.animar de Modos, se pausa con el
 *               modo oculto); si falta, usa requestAnimationFrame propio.
 *             · alFallar(motivo): se llama si no hay WebGL o no cargan three
 *               o los datos (en ≤ 10 s); quien llama muestra su lienzo 2D.
 *             Pangea3D.hayWebGL() → booleano.
 *  RENDIMIENTO El render se pausa si el globo no está a la vista
 *             (IntersectionObserver) o la pestaña está oculta; en celular baja
 *             la resolución de texturas, mallas y píxeles.
 * ============================================================================
 */
const Pangea3D = (() => {
  'use strict';
  const URL_THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/+esm';
  const URL_ORBIT = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm';
  const URL_DATOS = 'data/paleo_costas.json';
  let promThree = null, promDatos = null;

  /* three.js LOCAL primero (vendor/three, mapa de importación de index.html: «three» y «three/addons/»),
     así funciona sin internet o con internet lento; jsDelivr queda solo de respaldo. */
  const importarLocal = () => Promise.all([import('three'), import('three/addons/controls/OrbitControls.js')]);
  const importarCDN = () => Promise.all([import(URL_THREE), import(URL_ORBIT)]);
  const cargarThree = () => (promThree ||= importarLocal().catch((e) => { console.warn('three.js local no disponible; se usa jsDelivr', e); return importarCDN(); })
    .then(([T, O]) => ({ T, OrbitControls: O.OrbitControls }))
    .catch((e) => { promThree = null; throw e; }));
  const cargarDatos = () => (promDatos ||= fetch(URL_DATOS)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .catch((e) => { promDatos = null; throw e; }));
  const conPlazo = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);

  function hayWebGL() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }

  /* ------------------------------------------------------------ contenido */
  // Periodos geológicos (límites y colores oficiales de la Comisión Internacional de Estratigrafía, ICS).
  const ERAS = [
    { de: 251.9, a: 201.4, nombre: 'Triásico', color: '#9b4fb0', texto: 'Tras la gran extinción del Pérmico (≈ 252 Ma), Pangea reúne casi toda la tierra emergida. La rodea el océano Panthalassa y el mar de Tetis entra por el oriente. Su interior, lejos del mar, era muy seco.' },
    { de: 201.4, a: 145, nombre: 'Jurásico', color: '#34b2c9', texto: 'Pangea se fractura: se abre el Atlántico central y quedan Laurasia (norte) y Gondwana (sur). Hacia 180 Ma Gondwana también empieza a partirse por el oriente de África.' },
    { de: 145, a: 66, nombre: 'Cretácico', color: '#7fc64e', texto: 'Se abre el Atlántico sur: Sudamérica y África se separan. India se desprende de Gondwana y viaja hacia el norte. Termina con el impacto de Chicxulub (66 Ma).' },
    { de: 66, a: 23.03, nombre: 'Paleógeno', color: '#fd9a52', texto: 'India choca con Asia (≈ 50 Ma) y levanta el Himalaya. Australia se separa de la Antártida, que queda aislada y se cubre de hielo (≈ 34 Ma).' },
    { de: 23.03, a: 2.58, nombre: 'Neógeno', color: '#ffd94a', texto: 'Mapa casi actual. Se levantan con fuerza los Andes del norte, incluida la cordillera Oriental de Colombia. Se cierra el istmo de Panamá (≈ 3 Ma).' },
    { de: 2.58, a: 0, nombre: 'Cuaternario', color: '#f9f97f', texto: 'Hoy. El Atlántico sigue ensanchándose unos 2–4 cm por año y la placa de Nazca se hunde bajo Colombia unos 5–6 cm por año.' },
  ];
  const EVENTOS = [
    { t: 252, corto: 'Gran extinción', texto: 'Gran extinción del Pérmico-Triásico (≈ 252 Ma): desaparece cerca del 80–90 % de las especies marinas.' },
    { t: 195, corto: 'Atlántico central', texto: 'Se abre el Atlántico central entre Norteamérica y el noroccidente de África (≈ 200–180 Ma).' },
    { t: 130, corto: 'Atlántico sur', texto: 'Se abre el Atlántico sur: Sudamérica y África se separan (≈ 140–110 Ma).' },
    { t: 120, corto: 'India parte', texto: 'India y Madagascar se separan de la Antártida y Australia (≈ 130–120 Ma); India deja a Madagascar hacia 90 Ma.' },
    { t: 66, corto: 'Chicxulub', texto: 'Impacto de Chicxulub (66 Ma): fin de los dinosaurios no avianos.' },
    { t: 50, corto: 'India–Asia', texto: 'India choca con Asia (≈ 55–50 Ma) y empieza a levantarse el Himalaya.' },
    { t: 34, corto: 'Antártida', texto: 'Se abren los pasos de Tasmania y Drake; la Antártida queda aislada y se forma su casquete de hielo (≈ 34 Ma).' },
    { t: 3, corto: 'Istmo de Panamá', texto: 'Se cierra el istmo de Panamá (≈ 3 Ma): se unen las Américas y cambian las corrientes del Atlántico y del Pacífico.' },
  ];
  // Continentes: ancla del JSON → nombre y color del modo «colorear».
  const CONT = {
    sa: { nombre: 'Sudamérica', color: '#38bdf8' }, af: { nombre: 'África', color: '#fbbf24' },
    na: { nombre: 'Norteamérica', color: '#34d399' }, eu: { nombre: 'Europa', color: '#a78bfa' },
    as: { nombre: 'Asia', color: '#c084fc' }, in: { nombre: 'India', color: '#f472b6' },
    au: { nombre: 'Australia', color: '#fb923c' }, an: { nombre: 'Antártida', color: '#e2e8f0' },
    ar: { nombre: 'Arabia', color: '#facc15' },
  };
  const EVID = { f: { ico: '🦎', nombre: 'Fósiles' }, r: { ico: '⛰️', nombre: 'Rocas' }, h: { ico: '❄️', nombre: 'Glaciación' } };
  const LIM = { s: ['Subducción', '#ff8a5c'], d: ['Dorsal', '#76eddb'], t: ['Transformante', '#ffca80'], r: ['Rift', '#f472b6'], o: ['Otro', '#8aa0b8'] };

  const fmt = (x, d = 0) => x.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
  const eraDe = (t) => ERAS.find((e) => t <= e.de && t > e.a) || (t <= 0 ? ERAS[ERAS.length - 1] : ERAS[0]);
  const rad = Math.PI / 180;
  /** lon/lat (grados) → punto unitario con la misma convención UV de THREE.SphereGeometry. */
  const vec = (lon, lat) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), -Math.cos(lat * rad) * Math.sin(lon * rad)];
  const lonlat = (v) => [Math.atan2(-v[2], v[0]) / rad, Math.asin(Math.max(-1, Math.min(1, v[1]))) / rad];
  function slerp(a, b, k) {
    const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(d);
    if (w < 1e-6) return a.slice();
    const s = Math.sin(w), p = Math.sin((1 - k) * w) / s, q = Math.sin(k * w) / s;
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  }
  const distKm = (a, b) => 6371 * Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

  /* ------------------------------------------------- geometría de anillos */
  /** Desenvuelve longitudes; si el anillo da la vuelta al globo, lo cierra por el polo. */
  function prepararAnillo(flat) {
    const pts = [];
    let prev = null;
    for (let i = 0; i < flat.length; i += 2) {
      let lon = flat[i]; const lat = flat[i + 1];
      if (prev !== null) lon = prev + ((((lon - prev) % 360) + 540) % 360 - 180);
      pts.push([lon, lat]); prev = lon;
    }
    const total = pts[pts.length - 1][0] + (((pts[0][0] - pts[pts.length - 1][0]) % 360 + 540) % 360 - 180) - pts[0][0];
    let polar = false;
    if (Math.abs(total) > 300) {
      polar = true;
      const latMedia = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const polo = latMedia < 0 ? -90 : 90, fin = pts[0][0] + total;
      pts.push([fin, pts[0][1]], [fin, polo], [pts[0][0], polo]);
    }
    let min = Infinity, max = -Infinity;
    pts.forEach((p) => { if (p[0] < min) min = p[0]; if (p[0] > max) max = p[0]; });
    return { pts, min, max, polar };
  }
  function trazar(c, an, W, H, off) {
    const X = (lon) => ((lon + off + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H;
    an.pts.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
    c.closePath();
  }
  const offsets = (an) => [-360, 0, 360].filter((o) => an.max + o > -180 && an.min + o < 180);
  /** ¿El punto (lon, lat) está dentro del anillo? (rayos, con la longitud llevada al rango del anillo). */
  function dentro(an, lon, lat) {
    for (const o of offsets(an)) {
      const x = lon - o; let s = false;
      const P = an.pts;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if ((yi > lat) !== (yj > lat) && x < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) s = !s;
      }
      if (s) return true;
    }
    return false;
  }

  /* ---------------------------------------------------------- shaders */
  const VERT = /* glsl */`
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    void main(){
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG = /* glsl */`
    uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D cA; uniform sampler2D cB; uniform sampler2D gA; uniform sampler2D gB;
    uniform float k; uniform vec3 sol; uniform float plano; uniform float colorear; uniform float tiempo; uniform float relieve; uniform float hieloS; uniform float hieloN;
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float ruido(vec3 x){
      vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * ruido(p); p *= 2.03; a *= 0.5; } return s; }
    vec3 esfera(vec2 uv){ float lon = (uv.x - 0.5) * 6.2831853; float lat = (uv.y - 0.5) * 3.1415927; return vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon)); }
    void main(){
      vec3 a = texture2D(tA, vUv).rgb, b = texture2D(tB, vUv).rgb;
      vec3 m = mix(a, b, k);
      float tierra = smoothstep(0.08, 0.92, m.r);   // fundido casi lineal entre pasos de 10 Ma
      float plataforma = mix(texture2D(gA, vUv).r, texture2D(gB, vUv).r, k);
      float interior = tierra * smoothstep(0.55, 0.92, plataforma);
      float costa = m.b * (1.0 - smoothstep(0.86, 0.97, plataforma));
      vec3 P = esfera(vUv);
      float h1 = fbm(P * 5.0), h2 = fbm(P * 21.0 + 3.7);
      float e = smoothstep(0.30, 0.85, h1 * 0.75 + h2 * 0.35) * interior;
      float alt = tierra * (0.25 + 0.75 * e);
      vec3 N = plano > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(vN);
      // relieve: normal perturbada con derivadas de pantalla (bump mapping)
      vec3 dpx = dFdx(vW), dpy = dFdy(vW);
      float dhx = dFdx(alt) * relieve, dhy = dFdy(alt) * relieve;
      vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
      float det = dot(dpx, r1);
      vec3 Nb = normalize(abs(det) * N - sign(det) * (dhx * r1 + dhy * r2));
      if (abs(det) < 1e-12) Nb = N;
      // océano: hondo → medio → plataforma somera junto a las costas
      vec3 hondo = vec3(0.008, 0.030, 0.075), medio = vec3(0.020, 0.105, 0.200), somero = vec3(0.090, 0.470, 0.540);
      vec3 oceano = mix(hondo, medio, smoothstep(0.0, 0.30, plataforma));
      oceano = mix(oceano, somero, pow(smoothstep(0.18, 1.0, plataforma), 1.7));
      oceano *= 0.92 + 0.16 * ruido(P * 38.0 + vec3(tiempo * 0.04));
      // tierra: tierras bajas → mesetas → montañas
      vec3 bajo = vec3(0.10, 0.20, 0.07), meseta = vec3(0.33, 0.30, 0.14), alto = vec3(0.47, 0.37, 0.24), cima = vec3(0.74, 0.70, 0.64);
      vec3 suelo = mix(bajo, meseta, smoothstep(0.12, 0.55, e));
      suelo = mix(suelo, alto, smoothstep(0.55, 0.85, e));
      suelo = mix(suelo, cima, smoothstep(0.90, 1.0, e));
      suelo *= 0.9 + 0.2 * h2;
      // cinturones climáticos según la latitud de la época (ilustrativo): trópico húmedo,
      // franjas subtropicales áridas (más secas tierra adentro) y tundra en latitudes altas
      float la = abs((vUv.y - 0.5) * 180.0);
      float adentro = smoothstep(0.80, 1.0, plataforma);
      float arido = smoothstep(12.0, 20.0, la) * (1.0 - smoothstep(34.0, 44.0, la)) * (0.45 + 0.55 * adentro);
      vec3 desierto = vec3(0.56, 0.42, 0.24) * (0.85 + 0.3 * h2);
      suelo = mix(suelo, desierto, arido * 0.75 * (1.0 - smoothstep(0.75, 1.0, e)));
      vec3 selva = vec3(0.05, 0.17, 0.06) * (0.8 + 0.4 * h2);
      suelo = mix(suelo, selva, (1.0 - smoothstep(8.0, 16.0, la)) * 0.55 * (1.0 - e));
      suelo = mix(suelo, vec3(0.30, 0.33, 0.27), smoothstep(55.0, 72.0, la) * 0.6);
      // casquetes de hielo: Antártida desde ≈ 34 Ma, Groenlandia desde ≈ 3 Ma
      float latS = (vUv.y - 0.5) * 180.0;
      float hielo = hieloS * smoothstep(-62.0, -70.0, latS) + hieloN * smoothstep(68.0, 74.0, latS);
      suelo = mix(suelo, vec3(0.86, 0.91, 0.95) * (0.92 + 0.08 * h2), clamp(hielo, 0.0, 1.0));
      vec3 tinte = mix(texture2D(cA, vUv).rgb, texture2D(cB, vUv).rgb, k);
      float ht = max(tinte.r, max(tinte.g, tinte.b));
      if (colorear > 0.5 && ht > 0.05) suelo = mix(suelo, tinte * (0.55 + 0.45 * e), 0.62);
      vec3 base = mix(oceano, suelo, tierra);
      // luz del sol (sigue a la cámara para que la cara visible esté iluminada)
      vec3 L = normalize(sol);
      vec3 V = normalize(cameraPosition - vW);
      float dif = plano > 0.5 ? 0.78 + 0.22 * dot(Nb, normalize(vec3(-0.4, 0.5, 0.8))) : max(dot(Nb, L), 0.0);
      vec3 col = base * (0.22 + 1.05 * dif);
      vec3 Hh = normalize(L + V);
      col += (1.0 - tierra) * vec3(1.0, 0.85, 0.60) * (pow(max(dot(N, Hh), 0.0), 1400.0) * 0.45 + pow(max(dot(N, Hh), 0.0), 36.0) * 0.045) * (1.0 - plano);
      // borde de costa brillante (aguamarina)
      col += vec3(0.46, 0.93, 0.86) * costa * 0.60 * (0.55 + 0.45 * dif);
      // retícula cada 30° y ecuador dorado
      float lat = (vUv.y - 0.5) * 180.0, lon = (vUv.x - 0.5) * 360.0;
      float wl = fwidth(lat), wo = fwidth(lon);
      float gLat = 1.0 - smoothstep(0.0, wl * 1.3, abs(fract(lat / 30.0 + 0.5) - 0.5) * 30.0);
      float gLon = 1.0 - smoothstep(0.0, wo * 1.3, abs(fract(lon / 30.0 + 0.5) - 0.5) * 30.0);
      col += vec3(0.45, 0.65, 0.80) * 0.07 * max(gLat, gLon);
      float ecu = 1.0 - smoothstep(0.0, wl * 1.6, abs(lat));
      col = mix(col, vec3(1.0, 0.79, 0.50), ecu * 0.35);
      // halo de Fresnel en el limbo
      float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      col += vec3(0.25, 0.62, 0.95) * fr * 0.50 * (1.0 - plano);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const ATM_VERT = /* glsl */`varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const ATM_FRAG = /* glsl */`varying vec3 vN; void main(){ float i = pow(max(0.0, 0.68 - dot(vN, vec3(0.0, 0.0, 1.0))), 3.2); gl_FragColor = vec4(vec3(0.30, 0.72, 1.0) * i * 2.4, i); }`;

  /* ------------------------------------------------------------- montar */
  function montar(el, opts = {}) {
    const tIni = Number.isFinite(opts.tiempoInicial) ? opts.tiempoInicial : 250;
    const movil = Math.min(window.innerWidth, window.innerHeight) < 600 || /Android|iPhone|iPad/i.test(navigator.userAgent);
    const id = `pg${Math.random().toString(36).slice(2, 8)}`;
    el.innerHTML = `
      <div class="pg-raiz">
        <div class="pg-escena">
          <canvas class="pg-lienzo" role="img" aria-label="Globo terrestre con la posición de los continentes según el tiempo elegido; arrastre para girar y pellizque o use la rueda para acercar"></canvas>
          <div class="pg-rotulos" aria-hidden="true"></div>
          <div class="pg-hud"><div class="pg-ma"><b>${Math.round(tIni)}</b><span>millones de años</span></div><div class="pg-era-nom"></div></div>
          <div class="pg-carga" role="status"><span class="pg-giro"></span>Cargando globo 3D y paleogeografía real…</div>
          <div class="pg-leyenda" aria-label="Tipos de límite de placa">${Object.values(LIM).slice(0, 4).map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>
        </div>
        <div class="pg-linea">
          <div class="pg-eras" aria-hidden="true">${ERAS.map((e) => `<span style="left:${((250 - Math.min(250, e.de)) / 250) * 100}%;width:${((Math.min(250, e.de) - e.a) / 250) * 100}%;--c:${e.color}" title="${e.nombre} (${fmt(e.de, e.de % 1 ? 1 : 0)}–${fmt(e.a, e.a % 1 ? 2 : 0)} Ma)"><em>${e.nombre}</em></span>`).join('')}</div>
          <input type="range" class="pg-rango" min="0" max="250" step="1" value="${250 - tIni}" aria-label="Tiempo: a la izquierda hace 250 millones de años, a la derecha hoy" aria-valuetext="Hace ${tIni} millones de años">
          <div class="pg-eventos">${EVENTOS.map((e, i) => (e.t > 250 ? '' : `<button type="button" class="pg-ev" data-i="${i}" style="left:${((250 - e.t) / 250) * 100}%" title="${e.texto}" aria-label="Ir a ${e.t} Ma: ${e.corto}"><i></i></button>`)).join('')}</div>
          <div class="pg-escala" aria-hidden="true"><span>250 Ma</span><span>200</span><span>150</span><span>100</span><span>50</span><span>hoy</span></div>
        </div>
        <div class="pg-controles">
          <button type="button" class="pg-btn pg-play" aria-label="Reproducir">▶ Reproducir</button>
          <label class="pg-vel">Velocidad <select class="pg-sel-vel" aria-label="Velocidad de la animación"><option value="6">lenta</option><option value="12" selected>normal</option><option value="25">rápida</option><option value="50">muy rápida</option></select></label>
          <button type="button" class="pg-btn pg-colombia">📍 Ir a Colombia</button>
          <button type="button" class="pg-btn pg-vista" aria-pressed="false">🗺️ Mapa plano</button>
        </div>
        <div class="pg-chips" role="group" aria-label="Capas del globo">
          <button type="button" class="pg-chip activo" data-capa="limites" aria-pressed="true">Límites de placa</button>
          <button type="button" class="pg-chip" data-capa="colorear" aria-pressed="false">Colorear continentes</button>
          <button type="button" class="pg-chip activo" data-capa="rotulos" aria-pressed="true">Rótulos</button>
          <button type="button" class="pg-chip activo" data-capa="f" aria-pressed="true">🦎 Fósiles</button>
          <button type="button" class="pg-chip" data-capa="r" aria-pressed="false">⛰️ Rocas</button>
          <button type="button" class="pg-chip" data-capa="h" aria-pressed="false">❄️ Glaciación</button>
          <button type="button" class="pg-chip" data-capa="girar" aria-pressed="false">↻ Girar solo</button>
        </div>
        <div class="pg-info">
          <p class="pg-era-txt" aria-live="polite"></p>
          <p class="pg-evento"></p>
          <div class="pg-lecturas">
            <div><span>Latitud de Colombia (Llanos)</span><b class="pg-lat-co">—</b></div>
            <div><span>Separación Brasil central – África central</span><b class="pg-sep">—</b><small>dos puntos de referencia; hoy ≈ <span class="pg-sep-hoy">—</span></small></div>
            <div><span>Cartago (terreno del occidente)</span><b class="pg-cartago">—</b><small>se unió a Sudamérica por acreción</small></div>
          </div>
        </div>
        <p class="pg-fuente">Datos: GPlates Web Service · modelo de Müller et al. (2019), <i>Tectonics</i> · EarthByte, Universidad de Sídney · CC BY 4.0. Costas reconstruidas cada 10 Ma y simplificadas; entre pasos se interpola con un fundido. Relieve, cinturones climáticos y casquetes de hielo son ilustrativos (según la latitud de la época).</p>
      </div>`;
    const $ = (s) => el.querySelector(s);
    const escena = $('.pg-escena'), canvas = $('.pg-lienzo'), capaRot = $('.pg-rotulos'), carga = $('.pg-carga');
    const rango = $('.pg-rango'), btnPlay = $('.pg-play'), selVel = $('.pg-sel-vel');
    const capas = new Set(['limites', 'rotulos', 'f']);
    const S = { t: tIni, play: false, vel: 12, plano: false, listo: false, visible: true, sucio: true, vivo: true, dibujados: {}, fallo: null };
    let detenerBucle = null, io = null, ro = null;
    let destinoCam = null;   // animación de cámara de «Ir a Colombia»

    function fallar(motivo) {
      if (S.fallo || !S.vivo) return;
      S.fallo = motivo;
      console.warn('Pangea3D:', motivo);
      carga.innerHTML = `⚠️ No se pudo abrir el globo 3D (${motivo}).`;
      if (typeof opts.alFallar === 'function') opts.alFallar(motivo);
    }
    if (!hayWebGL()) { setTimeout(() => fallar('este equipo no tiene WebGL'), 0); return { destruir() {}, irA() {}, estado: () => ({ fallo: 'sin WebGL' }) }; }

    // ---------- textos y línea de tiempo (no dependen de three)
    /** Escribe en el DOM solo lo que cambió (evita recalcular el diseño de la página en cada cuadro). */
    const escribir = (sel, v, html = false) => { const n = $(sel); if (n._v !== v) { n._v = v; if (html) n.innerHTML = v; else n.textContent = v; } };
    let maPrevio = null, ultimoTexto = 0;
    /** Textos del tiempo. Al reproducir se escriben a lo sumo 5 veces por segundo: en esta app cada
     *  cambio de texto obliga a recalcular estilos de toda la página (≈ 20–40 ms medidos). */
    function textos() {
      const t = S.t, e = eraDe(t), ma = Math.round(t), ahora = performance.now();
      if (ma === maPrevio) return;
      if (S.play && ahora - ultimoTexto < 200 && ma !== 0) return;
      maPrevio = ma; ultimoTexto = ahora;
      escribir('.pg-ma b', fmt(ma));
      const nom = $('.pg-era-nom');
      if (nom.dataset.e !== e.nombre) { nom.dataset.e = e.nombre; nom.textContent = e.nombre; nom.style.setProperty('--c', e.color); $('.pg-era-txt').innerHTML = `<b style="color:${e.color}">${e.nombre}</b> (${fmt(e.de, e.de % 1 ? 1 : 0)}–${fmt(e.a, e.a % 1 ? 2 : 0)} Ma) · ${e.texto}`; }
      const ev = EVENTOS.reduce((m, x) => (Math.abs(x.t - t) < Math.abs(m.t - t) ? x : m));
      escribir('.pg-evento', Math.abs(ev.t - t) <= 12 ? `⭐ <b>${ev.corto}.</b> ${ev.texto}` : '', true);
      rango.value = String(250 - ma);
      rango.setAttribute('aria-valuetext', `Hace ${ma} millones de años, ${e.nombre}`);
      el.querySelectorAll('.pg-ev').forEach((b) => { const c = Math.abs(EVENTOS[+b.dataset.i].t - t) <= 12; if (b.classList.contains('cerca') !== c) b.classList.toggle('cerca', c); });
    }
    textos();
    rango.addEventListener('input', () => { S.t = 250 - +rango.value; pausar(); textos(); S.sucio = true; });
    el.querySelectorAll('.pg-ev').forEach((b) => b.addEventListener('click', () => { pausar(); S.t = Math.min(250, EVENTOS[+b.dataset.i].t); textos(); S.sucio = true; }));
    function pausar() { S.play = false; btnPlay.textContent = '▶ Reproducir'; btnPlay.setAttribute('aria-label', 'Reproducir'); textos(); S.sucio = true; }
    btnPlay.addEventListener('click', () => {
      if (S.play) { pausar(); return; }
      if (S.t <= 0.01) S.t = 250;
      S.play = true; btnPlay.textContent = '⏸ Pausa'; btnPlay.setAttribute('aria-label', 'Pausar');
    });
    selVel.addEventListener('change', () => { S.vel = +selVel.value; });
    el.querySelectorAll('.pg-chip').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.capa; capas.has(k) ? capas.delete(k) : capas.add(k);
      b.classList.toggle('activo', capas.has(k)); b.setAttribute('aria-pressed', String(capas.has(k)));
      S.sucio = true;
    }));

    // ---------- carga diferida: solo cuando el globo entra en pantalla
    let arrancado = false;
    function arrancar() {
      if (arrancado) return; arrancado = true;
      conPlazo(Promise.all([cargarThree(), cargarDatos()]), 25000, 'tiempo de carga agotado')
        .then(([{ T, OrbitControls }, datos]) => { if (S.vivo) iniciar(T, OrbitControls, datos); })
        .catch((e) => fallar(e.message || String(e)));
    }
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((es) => {
        S.visible = es[es.length - 1].isIntersecting;
        if (S.visible) { arrancar(); S.sucio = true; }
      }, { rootMargin: '200px' });
      io.observe(escena);
    } else arrancar();

    // ---------- escena 3D
    let api3d = null;
    function iniciar(T, OrbitControls, D) {
      const W = movil ? 1024 : 2048, H = W / 2, WT = 512;
      let renderer;
      try {
        renderer = new T.WebGLRenderer({ canvas, antialias: !movil, powerPreference: 'high-performance' });
      } catch (e) { fallar('WebGL no disponible'); return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, movil ? 1.5 : 2));
      renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.setClearColor(0x040b14, 1);
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(34, 1, 0.05, 200);
      camera.position.set(0, 0.9, 3.7);
      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
      controls.minDistance = 1.45; controls.maxDistance = 7; controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.8;
      controls.autoRotateSpeed = 0.6;
      controls.addEventListener('change', () => { S.sucio = true; });
      controls.addEventListener('start', () => { destinoCam = null; });

      // ---- texturas por paso (caché LRU)
      const pasos = D.pasos, tiempos = D.tiempos;
      const anillos = pasos.map(() => null);
      const prep = (i) => (anillos[i] ||= pasos[i].costas.map(prepararAnillo));
      const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const conFiltro = (() => { const c0 = mk(4, 4).getContext('2d'); if (typeof c0.filter !== 'string') return false; c0.filter = 'blur(2px)'; return c0.filter === 'blur(2px)'; })();
      const esc = W / 2048;
      const cache = new Map();   // i → { tex, tint, n, tierra(Uint8Array 360×180) }
      const anclaIdx = {}; D.anclas.forEach((a, i) => { anclaIdx[a.id] = i; });

      /**
       * Texturas de un paso. Para no congelar la página (tareas < 50–100 ms):
       *  · principal W×H: R = tierra (relleno nítido con antialias), B = línea de costa; sin filtros.
       *  · baja 512×256: plataforma continental (tierra desenfocada); el desenfoque es barato a esa escala.
       *  · tintes 512×256 (colorear continentes) y rejilla 360×180 de tierra/mar (rótulos de océanos).
       */
      const WB = 512, HB = 256;
      const baja = mk(WB, HB), bc = baja.getContext('2d');
      function texturaPaso(i) {
        if (cache.has(i)) { const v = cache.get(i); cache.delete(i); cache.set(i, v); return v; }
        const ans = prep(i);
        const rellenar = (ctx2, w, h, color) => { ctx2.fillStyle = color; ans.forEach((an) => offsets(an).forEach((o) => { ctx2.beginPath(); trazar(ctx2, an, w, h, o); ctx2.fill(); })); };
        // principal
        const cv = mk(W, H), c = cv.getContext('2d');
        c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
        rellenar(c, W, H, '#ff0000');
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#0000ff'; c.lineJoin = 'round'; c.lineWidth = Math.max(1, 1.4 * esc);
        ans.forEach((an) => offsets(an).forEach((o) => { c.beginPath(); trazar(c, an, W, H, o); c.stroke(); }));
        c.globalCompositeOperation = 'source-over';
        // plataforma (baja resolución, desenfocada)
        bc.clearRect(0, 0, WB, HB); rellenar(bc, WB, HB, '#fff');
        const cg = mk(WB, HB), g = cg.getContext('2d');
        g.fillStyle = '#000'; g.fillRect(0, 0, WB, HB);
        g.globalCompositeOperation = 'lighter';
        if (conFiltro) {
          g.globalAlpha = 0.55; g.filter = 'blur(1.6px)'; g.drawImage(baja, 0, 0);
          g.globalAlpha = 0.5; g.filter = 'blur(7px)'; g.drawImage(baja, 0, 0);
          g.filter = 'none'; g.globalAlpha = 1;
        } else {
          g.drawImage(baja, 0, 0);
          g.strokeStyle = 'rgba(255,255,255,0.14)';
          [14, 9, 5, 2.5].forEach((lw) => { g.lineWidth = lw; ans.forEach((an) => offsets(an).forEach((o) => { g.beginPath(); trazar(g, an, WB, HB, o); g.stroke(); })); });
        }
        g.globalCompositeOperation = 'source-over';
        // tintes por continente (el polígono que contiene el ancla reconstruida)
        const ct = mk(WB, HB), cc = ct.getContext('2d');
        cc.fillStyle = '#000'; cc.fillRect(0, 0, WB, HB);
        Object.entries(CONT).forEach(([k, C]) => {
          const p = pasos[i].puntos[anclaIdx[k]];
          if (!p) return;
          ans.forEach((an) => { if (dentro(an, p[0], p[1])) { cc.fillStyle = C.color; offsets(an).forEach((o) => { cc.beginPath(); trazar(cc, an, WB, HB, o); cc.fill(); }); } });
        });
        // rejilla 360×180 de tierra/mar para colocar rótulos de océanos
        const cm = mk(360, 180), cmc = cm.getContext('2d', { willReadFrequently: true });
        rellenar(cmc, 360, 180, '#fff');
        const px = cmc.getImageData(0, 0, 360, 180).data, tierra = new Uint8Array(360 * 180);
        for (let j = 0; j < tierra.length; j++) tierra[j] = px[j * 4 + 3] > 100 ? 1 : 0;
        const tex = new T.CanvasTexture(cv); tex.colorSpace = T.NoColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const plat = new T.CanvasTexture(cg); plat.colorSpace = T.NoColorSpace;
        const tint = new T.CanvasTexture(ct); tint.colorSpace = T.NoColorSpace;
        const v = { tex, plat, tint, n: ans.length, tierra };
        S.dibujados[tiempos[i]] = ans.length;
        cache.set(i, v);
        while (cache.size > (movil ? 5 : 8)) { const [k0, v0] = cache.entries().next().value; if (k0 === uA || k0 === uB) break; v0.tex.dispose(); v0.plat.dispose(); v0.tint.dispose(); cache.delete(k0); }
        return v;
      }

      // ---- globo
      const uni = {
        tA: { value: null }, tB: { value: null }, cA: { value: null }, cB: { value: null }, gA: { value: null }, gB: { value: null },
        k: { value: 0 }, sol: { value: new T.Vector3(-0.5, 0.45, 0.75) }, plano: { value: 0 }, colorear: { value: 0 }, tiempo: { value: 0 },
        relieve: { value: movil ? 0.012 : 0.009 }, hieloS: { value: 0 }, hieloN: { value: 0 },
      };
      const mat = new T.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG });
      mat.extensions = { derivatives: true };
      const globo = new T.Mesh(new T.SphereGeometry(1, movil ? 96 : 160, movil ? 64 : 112), mat);
      scene.add(globo);
      const planoM = new T.Mesh(new T.PlaneGeometry(2, 1, 1, 1), mat);
      planoM.visible = false; scene.add(planoM);
      const atm = new T.Mesh(new T.SphereGeometry(1.14, 64, 48), new T.ShaderMaterial({ vertexShader: ATM_VERT, fragmentShader: ATM_FRAG, side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
      scene.add(atm);
      // estrellas tenues
      const nE = movil ? 900 : 2200, pe = new Float32Array(nE * 3), ce = new Float32Array(nE * 3);
      let sem = 7; const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < nE; i++) {
        const u = azar() * 2 - 1, f = azar() * Math.PI * 2, r = 60 + azar() * 30, s = Math.sqrt(1 - u * u);
        pe.set([r * s * Math.cos(f), r * u, r * s * Math.sin(f)], i * 3);
        const b = 0.35 + azar() * 0.65, cal = azar();
        ce.set([b * (0.85 + 0.15 * cal), b * 0.9, b * (1.05 - 0.2 * cal)], i * 3);
      }
      const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.BufferAttribute(pe, 3)); ge.setAttribute('color', new T.BufferAttribute(ce, 3));
      const estrellas = new T.Points(ge, new T.PointsMaterial({ size: movil ? 1.6 : 1.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
      scene.add(estrellas);

      // ---- límites de placa (líneas por paso, globo o plano)
      const lineas = new Map();
      const colLim = {}; Object.entries(LIM).forEach(([k, v]) => { colLim[k] = new T.Color(v[1]); });
      const matLin = new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
      function lineasPaso(i, plano) {
        const clave = `${i}${plano ? 'p' : 'g'}`;
        if (lineas.has(clave)) return lineas.get(clave);
        const pos = [], col = [];
        pasos[i].limites.forEach(([tipo, f]) => {
          const c = colLim[tipo] || colLim.o;
          for (let j = 0; j + 3 < f.length; j += 2) {
            const l1 = f[j], a1 = f[j + 1], l2 = f[j + 2], a2 = f[j + 3];
            if (Math.abs(l2 - l1) > 180) continue;
            if (plano) { pos.push(l1 / 180, a1 / 180, 0.002, l2 / 180, a2 / 180, 0.002); col.push(c.r, c.g, c.b, c.r, c.g, c.b); continue; }
            const A = vec(l1, a1), B = vec(l2, a2), nSeg = Math.max(1, Math.ceil(distKm(A, B) / 220));
            let p0 = A;
            for (let s = 1; s <= nSeg; s++) {
              const p1 = slerp(A, B, s / nSeg), r = 1.0035;
              pos.push(p0[0] * r, p0[1] * r, p0[2] * r, p1[0] * r, p1[1] * r, p1[2] * r); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
              p0 = p1;
            }
          }
        });
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        const obj = new T.LineSegments(g, matLin);
        obj.renderOrder = 2;
        lineas.set(clave, obj);
        if (lineas.size > 8) { const [k0, o0] = lineas.entries().next().value; if (o0.parent) o0.parent.remove(o0); o0.geometry.dispose(); lineas.delete(k0); }
        return obj;
      }
      let lineaActual = null;

      // ---- rótulos HTML (reciclados)
      const pool = [];
      function rotulo(j) {
        if (!pool[j]) { const d = document.createElement('div'); d.className = 'pg-rot'; capaRot.appendChild(d); pool[j] = { d, txt: '', w: 0, h: 0, cls: '' }; }
        return pool[j];
      }
      // Tamaño de cada rótulo medido con measureText (sin forzar el diseño de la página).
      const medidor = document.createElement('canvas').getContext('2d');
      const tamCache = new Map();
      const FUENTE = { 'pg-rot-super': ['800', 15, 0.18, 25], 'pg-rot-mar': ['italic 500', 12, 0, 22], 'pg-rot-ev': ['500', 11, 0, 21], 'pg-rot-co': ['800', 12, 0, 22], 'pg-rot-cont': ['600', 12, 0, 22] };
      function tamano(txt, cls) {
        const angosto = window.matchMedia('(max-width: 760px)').matches, clave = `${cls}|${txt}|${angosto}`;
        if (tamCache.has(clave)) return tamCache.get(clave);
        const [peso, px0, esp, h0] = FUENTE[cls] || FUENTE['pg-rot-cont'];
        const px = angosto ? px0 - (cls === 'pg-rot-super' ? 2 : 1) : px0;
        medidor.font = `${peso} ${px}px Inter, system-ui, sans-serif`;
        const w = medidor.measureText(txt).width + esp * px * txt.length + (angosto ? 14 : 16);
        const r = [Math.ceil(w), angosto ? h0 - 2 : h0];
        tamCache.set(clave, r); return r;
      }
      let reservas = [];   // zonas del indicador de tiempo y la leyenda (en px de la escena)
      function medirReservas() {
        reservas = [$('.pg-hud'), $('.pg-leyenda')].filter((z) => z && z.style.display !== 'none')
          .map((z) => [z.offsetLeft, z.offsetTop, z.offsetLeft + z.offsetWidth, z.offsetTop + z.offsetHeight]);
      }

      // ---- estado temporal
      let uA = -1, uB = -1;
      function indice(t) {
        let i = 0;
        while (i < tiempos.length - 2 && tiempos[i + 1] < t) i++;
        const k = Math.max(0, Math.min(1, (t - tiempos[i]) / (tiempos[i + 1] - tiempos[i])));
        return [i, i + 1, k];
      }
      function ancla(id, t) {
        const [i0, i1, k] = indice(t), j = anclaIdx[id];
        const a = pasos[i0].puntos[j], b = pasos[i1].puntos[j];
        if (a && b) return slerp(vec(a[0], a[1]), vec(b[0], b[1]), k);
        const c = k < 0.5 ? a : b;
        return c ? vec(c[0], c[1]) : null;
      }
      function mediaDir(ids, t) {
        const s = [0, 0, 0]; let n = 0;
        ids.forEach((id) => { const v = ancla(id, t); if (v) { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; n++; } });
        const L = Math.hypot(...s); return n && L > 1e-6 ? s.map((x) => x / L) : null;
      }
      const sepHoy = distKm(vec(-58, -12), vec(20, 5));
      $('.pg-sep-hoy').textContent = `${fmt(Math.round(sepHoy / 10) * 10)} km`;

      function lecturas() {
        const co = ancla('co', S.t);
        if (co) { const [, la] = lonlat(co); escribir('.pg-lat-co', `${fmt(Math.abs(la), 1)}° ${la >= 0 ? 'N' : 'S'}`); }
        const sa = ancla('sa', S.t), af = ancla('af', S.t);
        if (sa && af) escribir('.pg-sep', `${fmt(Math.round(distKm(sa, af) / 10) * 10)} km`);
        const ct = ancla('ct', S.t);
        escribir('.pg-cartago', ct ? (S.t < 1 ? 'en su lugar de hoy' : 'ya unido a Sudamérica') : 'aún no existe en el modelo');
      }

      /** Coloca los rótulos (ocultos detrás del globo y sin encimarse). */
      function colocarRotulos(tierraA) {
        const Wp = Wc, Hp = Hc;
        const lista = [];
        const t = S.t;
        const verRot = capas.has('rotulos');
        const ponerSi = (dir, txt, cls, prio) => { if (dir) lista.push({ dir, txt, cls, prio }); };
        const co = ancla('co', t);
        ponerSi(co, 'Colombia', 'pg-rot-co', 0);
        if (verRot) {
          if (t >= 185) ponerSi(mediaDir(['sa', 'af', 'na', 'eu'], t), 'PANGEA', 'pg-rot-super', 1);
          else if (t >= 115) { ponerSi(mediaDir(['na', 'eu', 'as'], t), 'LAURASIA', 'pg-rot-super', 1); ponerSi(mediaDir(['sa', 'af', 'in', 'au', 'an'], t), 'GONDWANA', 'pg-rot-super', 1); }
          Object.entries(CONT).forEach(([k, C]) => ponerSi(ancla(k, t), C.nombre, 'pg-rot-cont', 2));
          // océanos (solo si el punto cae en el mar en el paso actual)
          const mar = (dir) => { if (!dir) return null; const [lo, la] = lonlat(dir); const x = Math.min(359, Math.max(0, Math.floor(lo + 180))), y = Math.min(179, Math.max(0, Math.floor(90 - la))); return tierraA[y * 360 + x] ? null : dir; };
          const pg = mediaDir(['sa', 'af', 'na', 'eu'], t);
          if (pg) ponerSi(mar(pg.map((x) => -x)), t >= 150 ? 'Panthalassa' : 'Pacífico', 'pg-rot-mar', 3);
          if (t >= 60) ponerSi(mar(mediaDir(['as', 'au'], t)), 'Tetis', 'pg-rot-mar', 3);
          if (t <= 150) ponerSi(mar(mediaDir(['sa', 'af'], t)), 'Atlántico', 'pg-rot-mar', 3);
          if (t <= 100) ponerSi(mar(mediaDir(['af', 'au'], t)), 'Índico', 'pg-rot-mar', 3);
        }
        D.anclas.forEach((a) => { const tipo = a.id[0]; if (a.id.length > 1 && /^[frh]\d/.test(a.id) && capas.has(tipo)) ponerSi(ancla(a.id, t), `${EVID[tipo].ico} ${a.nombre}`, 'pg-rot-ev', 4); });
        lista.sort((x, y) => x.prio - y.prio);
        const cam = camera.position.clone().normalize(), v = new T.Vector3(), usados = [];
        reservas.forEach((z) => usados.push(z));   // indicador de tiempo y leyenda
        let j = 0;
        for (const r of lista) {
          if (S.plano) { const [lo, la] = lonlat(r.dir); v.set(lo / 180, la / 180, 0.003); } else {
            v.set(r.dir[0] * 1.01, r.dir[1] * 1.01, r.dir[2] * 1.01);
            const vis = r.dir[0] * cam.x + r.dir[1] * cam.y + r.dir[2] * cam.z;
            if (vis < 0.18) continue;
          }
          v.project(camera);
          if (v.z > 1) continue;
          const x = (v.x * 0.5 + 0.5) * Wp, y = (-v.y * 0.5 + 0.5) * Hp;
          const [w, h] = tamano(r.txt, r.cls);
          const dy = r.cls === 'pg-rot-co' ? -h / 2 - 9 : 0;
          const caja = [x - w / 2 - 3, y - h / 2 + dy - 3, x + w / 2 + 3, y + h / 2 + dy + 3];
          if (caja[0] < 2 || caja[1] < 2 || caja[2] > Wp - 2 || caja[3] > Hp - 2) continue;
          if (usados.some((u) => !(caja[2] < u[0] || caja[0] > u[2] || caja[3] < u[1] || caja[1] > u[3]))) continue;
          usados.push(caja);
          // solo escrituras al DOM (nada de lecturas que fuercen el diseño)
          const R = rotulo(j);
          if (R.txt !== r.txt || R.cls !== r.cls) { R.d.textContent = r.txt; R.d.className = `pg-rot ${r.cls}`; R.txt = r.txt; R.cls = r.cls; }
          if (R.d.style.display) R.d.style.display = '';
          const tr = `translate(${x.toFixed(1)}px, ${(y + dy).toFixed(1)}px) translate(-50%, -50%)`;
          if (R.tr !== tr) { R.d.style.transform = tr; R.tr = tr; }
          j++;
        }
        for (let q = j; q < pool.length; q++) { if (pool[q].d.style.display !== 'none') pool[q].d.style.display = 'none'; }
      }

      // ---- tamaño
      let Wc = 0, Hc = 0;
      /** Distancia para que el globo quepa entero (también en pantallas angostas). */
      function encuadre() {
        const tv = Math.tan((camera.fov * rad) / 2), medio = Math.min(Math.atan(tv), Math.atan(tv * camera.aspect));
        return Math.min(6.5, 1 / Math.sin(medio * 0.93));
      }
      let tamSucio = true;   // el ResizeObserver avisa; así no se lee el tamaño (y no se fuerza el diseño) en cada cuadro
      function ajustar() {
        if (!tamSucio && Wc) return true;
        tamSucio = false;
        const w = Math.round(escena.clientWidth), h = Math.round(escena.clientHeight);
        if (!w || !h || (w === Wc && h === Hc)) return !!w;
        Wc = w; Hc = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        medirReservas();
        if (!S.plano) camera.position.setLength(encuadre());
        S.sucio = true; return true;
      }
      if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { tamSucio = true; S.sucio = true; }); ro.observe(escena); } else window.addEventListener('resize', () => { tamSucio = true; });

      // ---- vista globo / plano
      const btnVista = $('.pg-vista');
      function ponerVista(plano) {
        S.plano = plano; destinoCam = null;
        globo.visible = !plano; atm.visible = !plano; planoM.visible = plano; uni.plano.value = plano ? 1 : 0;
        btnVista.textContent = plano ? '🌍 Globo 3D' : '🗺️ Mapa plano'; btnVista.setAttribute('aria-pressed', String(plano));
        if (plano) {
          controls.enableRotate = false; controls.enablePan = true; controls.screenSpacePanning = true; controls.autoRotate = false;
          controls.minDistance = 0.5; controls.maxDistance = 4;
          const tg = Math.tan((camera.fov * rad) / 2); controls.target.set(0, 0, 0); camera.position.set(0, 0, Math.max(0.5 / tg, 1 / (camera.aspect * tg)) * 1.04);
          controls.mouseButtons.LEFT = T.MOUSE.PAN; controls.touches.ONE = T.TOUCH.PAN;
        } else {
          controls.enableRotate = true; controls.enablePan = false; controls.minDistance = 1.45; controls.maxDistance = 7;
          controls.mouseButtons.LEFT = T.MOUSE.ROTATE; controls.touches.ONE = T.TOUCH.ROTATE;
          controls.target.set(0, 0, 0); { const d = mediaDir(['co', 'af'], S.t) || [0, 0, 1]; camera.position.set(d[0], d[1] + 0.3, d[2]).normalize().multiplyScalar(encuadre()); }
        }
        controls.update(); S.sucio = true;
      }
      btnVista.addEventListener('click', () => ponerVista(!S.plano));
      $('.pg-colombia').addEventListener('click', () => {
        const co = ancla('co', S.t); if (!co) return;
        if (S.plano) { const [lo, la] = lonlat(co); controls.target.set(lo / 180, la / 180, 0); camera.position.set(lo / 180, la / 180, 1.1); controls.update(); S.sucio = true; return; }
        const dist = Math.min(camera.position.length(), 2.9);
        destinoCam = { dir: new T.Vector3(co[0], co[1] + 0.12, co[2]).normalize(), dist };
        capas.delete('girar'); el.querySelector('[data-capa="girar"]').classList.remove('activo');
      });

      // ---- un cuadro
      let ultimaT = -1, relojAnim = 0;
      function cuadro(dt = 0, forzar = false) {
        const tc0 = performance.now();
        if (!S.vivo || !ajustar()) return;
        if (S.play) {
          S.t = Math.max(0, S.t - dt * S.vel);
          if (S.t <= 0) { S.t = 0; pausar(); btnPlay.textContent = '↺ Repetir'; }
          textos(); S.sucio = true;
        }
        controls.autoRotate = capas.has('girar') && !S.plano;
        if (destinoCam) {
          const p = camera.position, objetivo = destinoCam.dir.clone().multiplyScalar(destinoCam.dist);
          p.lerp(objetivo, Math.min(1, dt * 3.2)); p.setLength(p.length() + (destinoCam.dist - p.length()) * Math.min(1, dt * 3));
          if (p.distanceTo(objetivo) < 0.01) destinoCam = null;
          S.sucio = true;
        }
        const movio = controls.update();
        if (!S.sucio && !movio && !controls.autoRotate && !forzar) return;
        S.sucio = false;
        const [i0, i1, k] = indice(S.t);
        // a lo sumo UNA textura nueva por cuadro (si faltan las dos, este cuadro usa la misma en ambos lados)
        const t0p = performance.now();
        let a, b;
        if (!cache.has(i0) && !cache.has(i1)) { b = texturaPaso(i1); a = b; S.sucio = true; }
        else { a = texturaPaso(i0); b = texturaPaso(i1); }
        S.maxTextura = Math.max(S.maxTextura || 0, performance.now() - t0p);
        uA = i0; uB = i1;
        uni.tA.value = a.tex; uni.tB.value = b.tex; uni.cA.value = a.tint; uni.cB.value = b.tint; uni.gA.value = a.plat; uni.gB.value = b.plat;
        uni.hieloS.value = Math.max(0, Math.min(1, (36 - S.t) / 8)); uni.hieloN.value = Math.max(0, Math.min(1, (3.5 - S.t) / 2));
        uni.k.value = k; uni.colorear.value = capas.has('colorear') ? 1 : 0;
        relojAnim += dt; uni.tiempo.value = relojAnim;
        // sol fijo respecto a la cámara (arriba a la izquierda)
        uni.sol.value.set(-0.55, 0.5, 0.85).applyQuaternion(camera.quaternion).normalize();
        // límites del paso más cercano
        const iCerca = k < 0.5 ? i0 : i1;
        const deseada = capas.has('limites') ? lineasPaso(iCerca, S.plano) : null;
        if (deseada !== lineaActual) { if (lineaActual) scene.remove(lineaActual); if (deseada) scene.add(deseada); lineaActual = deseada; }
        const leyVis = capas.has('limites') ? '' : 'none', ley = $('.pg-leyenda');
        if (ley.style.display !== leyVis) { ley.style.display = leyVis; medirReservas(); }
        renderer.render(scene, camera);
        colocarRotulos((k < 0.5 ? a : b).tierra);
        if (ultimaT !== maPrevio) { lecturas(); ultimaT = maPrevio; }   // al mismo ritmo que los textos
        S.maxCuadro = Math.max(S.maxCuadro || 0, performance.now() - tc0);
      }
      // cámara inicial: mirando a Pangea (entre Colombia y África en el tiempo inicial)
      const d0 = mediaDir(['co', 'af'], S.t);
      if (d0) camera.position.set(d0[0], d0[1] + 0.3, d0[2]).normalize().multiplyScalar(encuadre());
      api3d = { cuadro, renderer, ponerVista, texturaPaso };
      ajustar();
      carga.remove();
      S.listo = true;
      cuadro(0, true);
      // precarga en reposo del paso siguiente en el sentido de la animación
      const ric = window.requestIdleCallback || ((f) => setTimeout(f, 200));
      // precarga en reposo del paso siguiente (sentido de la animación) y su subida a la GPU
      let pendiente = false;
      const precargar = () => {
        pendiente = false;
        if (!S.vivo) return;
        const [i0] = indice(S.t);
        if (i0 > 0 && !cache.has(i0 - 1)) { const v = texturaPaso(i0 - 1); [v.tex, v.plat, v.tint].forEach((x) => renderer.initTexture(x)); }
      };
      const bucle = (tms, dt) => {
        if (!S.visible || document.hidden) return;
        cuadro(dt);
        if (S.play && !pendiente) { const [i0] = indice(S.t); if (i0 > 0 && !cache.has(i0 - 1)) { pendiente = true; ric(precargar, { timeout: 400 }); } }
      };
      if (typeof opts.animar === 'function') detenerBucle = opts.animar(bucle);
      else {
        let ult = performance.now(), raf = 0;
        const paso = (tt) => { const dt = Math.min(0.1, (tt - ult) / 1000); ult = tt; bucle(tt, dt); raf = requestAnimationFrame(paso); };
        raf = requestAnimationFrame(paso);
        detenerBucle = () => cancelAnimationFrame(raf);
      }
      api3d.liberar = () => {
        cache.forEach((v) => { v.tex.dispose(); v.plat.dispose(); v.tint.dispose(); });
        lineas.forEach((o) => o.geometry.dispose());
        globo.geometry.dispose(); planoM.geometry.dispose(); atm.geometry.dispose(); ge.dispose(); mat.dispose();
        controls.dispose(); renderer.dispose();
      };
    }

    return {
      destruir() {
        S.vivo = false;
        if (detenerBucle) detenerBucle();
        if (io) io.disconnect(); if (ro) ro.disconnect();
        if (api3d && api3d.liberar) api3d.liberar();
        el.innerHTML = '';
      },
      /** Fija el tiempo y dibuja un cuadro de inmediato (útil en pruebas y en pestañas de fondo). */
      irA(ma) { S.t = Math.max(0, Math.min(250, +ma)); textos(); S.sucio = true; arrancar(); if (api3d) api3d.cuadro(0, true); },
      vista(plano) { if (api3d) api3d.ponerVista(!!plano); },
      estado: () => ({ t: S.t, listo: S.listo, fallo: S.fallo, plano: S.plano, dibujados: { ...S.dibujados }, maxCuadroMs: +(S.maxCuadro || 0).toFixed(1), maxTexturaMs: +(S.maxTextura || 0).toFixed(1) }),
      reiniciarMedidas() { S.maxCuadro = 0; S.maxTextura = 0; },
      /** Solo para pruebas: canvas de textura del paso i (R tierra, G plataforma, B costa). */
      _textura: (i) => (api3d ? api3d.texturaPaso(i).tex.image : null),
    };
  }

  return { montar, hayWebGL, ERAS, EVENTOS };
})();
