/**
 * ============================================================================
 *  MÓDULO: Ciencia — tarjetas científicas interactivas
 * ============================================================================
 *  RESPONSABILIDAD  Mostrar en la pestaña 🔬 Ciencia una colección de
 *                   tarjetas sobre las amenazas del territorio (sismos,
 *                   fallas, El Niño, vendavales, deslizamientos,
 *                   inundaciones, calor). Cada tarjeta:
 *                     · se pliega y se restaura (estado guardado);
 *                     · se abre a pantalla completa para proyectar en clase;
 *                     · trae una ilustración SVG propia;
 *                     · muestra un DATO EN VIVO calculado con datos reales;
 *                     · tiene un botón que actúa sobre el mapa;
 *                     · tiene una pregunta de repaso con retroalimentación;
 *                     · puede pedir a VIVA IA que la explique.
 *  CONTENIDO        data/ciencia.json (textos editables sin tocar código).
 *  DEPENDENCIAS     Datos, Geo, Mapa, App.
 *  ALMACENAMIENTO   localStorage 'cv360.ciencia' → { plegadas: [ids], aciertos: {id: bool} }
 *  ETIQUETAS        Los datos vivos indican su naturaleza: Observado,
 *                   Pronóstico o Modelo, igual que el resto de la app.
 * ============================================================================
 */
const Ciencia = (() => {
  const $ = (id) => document.getElementById(id);
  const LS = 'cv360.ciencia';
  let contenido = null;          // data/ciencia.json
  let filtroCategoria = 'todas';

  /* ------------------------------------------------------------------------
   * 1. ESTADO PERSISTENTE (qué tarjetas están plegadas y qué preguntas se acertaron)
   * ---------------------------------------------------------------------- */
  const leerEstado = () => { try { return { plegadas: [], aciertos: {}, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { return { plegadas: [], aciertos: {} }; } };
  const guardarEstado = (e) => localStorage.setItem(LS, JSON.stringify(e));

  /* ------------------------------------------------------------------------
   * 2. ILUSTRACIONES (SVG propios, sin imágenes externas)
   *    viewBox común 320×130. Las clases .anim-* se animan desde CSS y se
   *    detienen con prefers-reduced-motion.
   * ---------------------------------------------------------------------- */
  const ILUSTRACION = {
    sismos: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Corte de la Tierra: la placa de Nazca se hunde bajo Suramérica y genera un sismo">
        <defs><linearGradient id="ilCont" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a16207"/><stop offset="1" stop-color="#57300a"/></linearGradient></defs>
        <rect width="320" height="130" fill="#0b2233"/>
        <path d="M0 44 H120 L150 40 Q200 20 240 28 L320 22 V130 H0Z" fill="url(#ilCont)"/>
        <path d="M0 44 H120 L150 40 V44 H0Z" fill="#0ea5e9" opacity=".55"/>
        <path d="M0 52 L130 52 Q170 56 250 120 L230 128 Q160 70 0 66Z" fill="#334155" stroke="#64748b"/>
        <text x="20" y="62" fill="#cbd5e1" font-size="9">Placa de Nazca</text>
        <text x="210" y="45" fill="#fde68a" font-size="9">Placa Suramericana</text>
        <path d="M150 58 l6 -6" stroke="#e2e8f0" stroke-width="1.5" marker-end="url(#fl)"/>
        <g transform="translate(196 86)">
          <circle class="anim-onda" r="8" fill="none" stroke="#fbbf24" stroke-width="2"/>
          <circle class="anim-onda d2" r="8" fill="none" stroke="#f97316" stroke-width="2"/>
          <path d="M0 -6 L2 -2 6 -2 3 1 4 6 0 3 -4 6 -3 1 -6 -2 -2 -2Z" fill="#ef4444"/>
        </g>
        <text x="206" y="104" fill="#fecaca" font-size="9">hipocentro</text>
        <path d="M196 30 v8" stroke="#ef4444" stroke-width="2"/><text x="170" y="18" fill="#fecaca" font-size="9">epicentro</text>
        <circle cx="262" cy="24" r="4" fill="#fbbf24"/><text x="268" y="14" fill="#fde68a" font-size="9">Cartago</text>
      </svg>`,
    fallas: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Tres tipos de falla: normal, inversa y de rumbo">
        <rect width="320" height="130" fill="#0b2233"/>
        ${[['Normal', 0, 'M30 40 L60 40 L70 95 L30 95Z', 'M60 50 L95 50 L95 105 L70 105Z', '↓'],
           ['Inversa', 107, 'M30 50 L60 50 L70 105 L30 105Z', 'M60 40 L95 40 L95 95 L70 95Z', '↑'],
           ['De rumbo', 214, 'M30 45 L62 45 L62 100 L30 100Z', 'M64 55 L95 55 L95 110 L64 110Z', '⇅']].map(([t, x, a, b, f]) => `
          <g transform="translate(${x} 0)">
            <path d="${a}" fill="#a16207" stroke="#fde68a" stroke-width=".8"/>
            <path d="${b}" fill="#78350f" stroke="#fde68a" stroke-width=".8" class="anim-bloque"/>
            <text x="62" y="24" text-anchor="middle" fill="#fde68a" font-size="11" font-weight="700">${t}</text>
            <text x="82" y="78" fill="#fff" font-size="14">${f}</text>
          </g>`).join('')}
      </svg>`,
    enso: `
      <svg viewBox="0 0 320 130" role="img" aria-label="El Pacífico tropical se calienta durante El Niño y cambia las lluvias en Colombia">
        <defs><linearGradient id="ilMar" x1="0" x2="1"><stop offset="0" stop-color="#1d4ed8"/><stop offset=".55" stop-color="#f97316"/><stop offset="1" stop-color="#ef4444"/></linearGradient></defs>
        <rect width="320" height="130" fill="#0b2233"/>
        <rect x="0" y="78" width="260" height="34" fill="url(#ilMar)" opacity=".9"/>
        <path d="M260 60 Q275 50 290 58 L300 112 H260Z" fill="#a16207"/>
        <text x="266" y="52" fill="#fde68a" font-size="9">Colombia</text>
        <text x="10" y="124" fill="#93c5fd" font-size="9">Australia</text><text x="150" y="124" fill="#fed7aa" font-size="9">Pacífico más caliente</text>
        <g class="anim-nube"><ellipse cx="150" cy="44" rx="34" ry="13" fill="#cbd5e1"/><ellipse cx="132" cy="38" rx="16" ry="12" fill="#e2e8f0"/></g>
        <g fill="#38bdf8">${[136, 150, 164].map((x) => `<path class="anim-lluvia" d="M${x} 60 l-3 8" stroke="#38bdf8" stroke-width="2"/>`).join('')}</g>
        <circle cx="285" cy="22" r="11" fill="#fbbf24"/><text x="226" y="26" fill="#fde68a" font-size="9">más sol</text>
      </svg>`,
    vendavales: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Una nube de tormenta lanza una ráfaga descendente que se esparce al tocar el suelo">
        <rect width="320" height="130" fill="#0b2233"/>
        <path d="M90 52 Q80 30 104 26 Q112 6 142 12 Q168 0 188 18 Q214 14 222 34 Q240 40 232 52Z" fill="#64748b"/>
        <path d="M100 52 H230" stroke="#475569" stroke-width="6"/>
        <path d="M160 56 V96" stroke="#e2e8f0" stroke-width="3" marker-end="url(#flecha)"/>
        <g class="anim-viento" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round">
          <path d="M158 104 Q120 108 70 104"/><path d="M162 104 Q200 108 250 104"/>
          <path d="M150 112 Q110 118 60 114"/><path d="M170 112 Q210 118 260 114"/>
        </g>
        <rect x="0" y="118" width="320" height="12" fill="#14532d"/>
        <g transform="translate(276 118) rotate(18)"><rect x="-2" y="-24" width="4" height="24" fill="#78350f"/><circle cy="-28" r="9" fill="#22c55e"/></g>
        <text x="8" y="20" fill="#bae6fd" font-size="9">ráfaga descendente</text>
      </svg>`,
    deslizamientos: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Ladera empinada con lluvia: el suelo saturado se desliza hacia la vía">
        <rect width="320" height="130" fill="#0b2233"/>
        <path d="M0 20 L200 112 H320 V130 H0Z" fill="#57300a"/>
        <path class="anim-masa" d="M70 52 Q100 56 128 78 L112 86 Q90 72 64 64Z" fill="#a16207"/>
        <path d="M66 50 l6 4 -4 4 6 4" stroke="#fde68a" fill="none" stroke-width="1.5"/>
        <path d="M200 112 H320" stroke="#94a3b8" stroke-width="5"/><text x="232" y="106" fill="#cbd5e1" font-size="9">vía</text>
        <g>${[30, 60, 90, 120, 150, 180, 210, 240].map((x, i) => `<path class="anim-lluvia${i % 2 ? ' d2' : ''}" d="M${x} ${6 + (i % 3) * 6} l-3 8" stroke="#38bdf8" stroke-width="2"/>`).join('')}</g>
        <path d="M118 74 l12 10" stroke="#fef3c7" stroke-width="2" marker-end="url(#flecha)"/>
        <text x="20" y="104" fill="#fde68a" font-size="9">suelo saturado + pendiente</text>
      </svg>`,
    inundaciones: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Corte de un río: nivel normal y nivel de creciente que cubre la llanura de inundación">
        <rect width="320" height="130" fill="#0b2233"/>
        <path d="M0 60 H70 Q100 64 120 96 Q160 112 200 96 Q220 64 250 60 H320 V130 H0Z" fill="#57300a"/>
        <path class="anim-crecida" d="M0 62 H320 V70 Q250 66 230 70 Q200 112 160 112 Q120 112 90 70 Q70 66 0 70Z" fill="#0ea5e9" opacity=".45"/>
        <path d="M118 92 Q160 110 202 92Z" fill="#0284c7"/>
        <g fill="#e2e8f0"><rect x="30" y="46" width="18" height="14"/><path d="M28 46 L39 38 L50 46Z" fill="#ef4444"/><rect x="262" y="46" width="18" height="14"/><path d="M260 46 L271 38 L282 46Z" fill="#ef4444"/></g>
        <text x="132" y="88" fill="#e0f2fe" font-size="9">cauce</text>
        <text x="8" y="22" fill="#bae6fd" font-size="9">llanura de inundación</text><path d="M40 26 v10" stroke="#bae6fd"/>
      </svg>`,
    calor: `
      <svg viewBox="0 0 320 130" role="img" aria-label="Sol casi vertical y escala del índice UV">
        <rect width="320" height="130" fill="#0b2233"/>
        <g class="anim-sol" transform="translate(70 58)">
          ${Array.from({ length: 12 }, (_, i) => `<rect x="-2" y="-46" width="4" height="14" rx="2" fill="#fbbf24" transform="rotate(${i * 30})"/>`).join('')}
          <circle r="24" fill="#fbbf24"/><circle r="17" fill="#fde047"/>
        </g>
        ${[['#22c55e', '0–2'], ['#eab308', '3–5'], ['#f97316', '6–7'], ['#ef4444', '8–10'], ['#a855f7', '11+']].map(([c, t], i) => `
          <rect x="${150 + i * 32}" y="70" width="30" height="20" rx="4" fill="${c}"/><text x="${165 + i * 32}" y="104" fill="#e2e8f0" font-size="9" text-anchor="middle">${t}</text>`).join('')}
        <text x="150" y="60" fill="#fde68a" font-size="11" font-weight="700">Índice UV (OMS)</text>
      </svg>`,
  };
  // Marcadores de flecha compartidos por las ilustraciones.
  const DEFS = '<svg width="0" height="0" style="position:absolute"><defs><marker id="flecha" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8Z" fill="#e2e8f0"/></marker><marker id="fl" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8Z" fill="#e2e8f0"/></marker></defs></svg>';

  /* ------------------------------------------------------------------------
   * 3. DATOS EN VIVO (calculados con Datos.estado; nunca inventados)
   *    Cada función devuelve { etq, html } o null si el dato aún no llegó.
   * ---------------------------------------------------------------------- */
  const fmt = (v, d = 0) => Geo.fmtNum(v, d);
  const hoyIdx = (serie) => { const i = serie.daily.time.indexOf(Datos.hoyISO()); return i >= 0 ? i : 0; };
  const climaDe = (nombre) => Datos.estado.clima && (Datos.estado.clima[nombre] || Datos.estado.clima.Cartago);

  /** Barra horizontal proporcional (0–1) con rótulo y valor. */
  const barra = (rotulo, frac, valor, color) => `
    <div class="cv-barra"><span>${rotulo}</span><i style="--p:${Math.max(2, Math.min(100, frac * 100)).toFixed(1)}%;--c:${color}"></i><b>${valor}</b></div>`;

  const DATO_VIVO = {
    sismos: () => {
      const fs = Datos.estado.sismos.features;
      const somero = fs.filter((f) => f.properties.prof_km < 70).length;
      const inter = fs.filter((f) => f.properties.prof_km >= 70 && f.properties.prof_km < 300).length;
      const prof = fs.length - somero - inter;
      const mayor = [...fs].sort((a, b) => b.properties.mag - a.properties.mag)[0].properties;
      return { etq: 'obs', html: `
        <p>De los <b>${fs.length}</b> sismos M ≥ 4 registrados por el USGS a menos de 200 km de Cartago desde 1970:</p>
        ${barra('Someros (&lt; 70 km)', somero / fs.length, somero, '#f97316')}
        ${barra('Intermedios (70–300 km)', inter / fs.length, inter, '#a78bfa')}
        ${prof ? barra('Profundos (&gt; 300 km)', prof / fs.length, prof, '#38bdf8') : ''}
        <p class="cv-pie">El mayor: M ${fmt(mayor.mag, 1)} el ${new Date(mayor.tiempo).toLocaleDateString('es-CO', { dateStyle: 'long' })}, a ${fmt(mayor.prof_km)} km de profundidad.</p>` };
    },
    fallas: () => {
      const fuertes = Datos.estado.sismos.features.filter((f) => f.properties.mag >= 6).sort((a, b) => a.properties.dist_km - b.properties.dist_km);
      const fila = (f) => `<li><b>M ${fmt(f.properties.mag, 1)}</b> · ${f.properties.anio} · ${fmt(f.properties.prof_km)} km de prof. · a ${fmt(f.properties.dist_km)} km</li>`;
      const someros = fuertes.filter((f) => f.properties.prof_km < 70).slice(0, 4);
      const inter = fuertes.filter((f) => f.properties.prof_km >= 70).slice(0, 4);
      return { etq: 'obs', html: `
        <p>Sismos M ≥ 6 más cercanos a Cartago (catálogo USGS):</p>
        <div class="cv-dos"><div><h5>🟠 Someros (corteza)</h5><ul>${someros.map(fila).join('') || '<li>—</li>'}</ul></div>
        <div><h5>🟣 Intermedios (placa de Nazca)</h5><ul>${inter.map(fila).join('') || '<li>—</li>'}</ul></div></div>` };
    },
    enso: () => {
      const u = Datos.oniActual();
      const serie = Datos.estado.oni.serie || Datos.estado.oni.datos || Datos.estado.oni;
      const ult = (Array.isArray(serie) ? serie : []).slice(-36);
      const max = Math.max(2.5, ...ult.map((s) => Math.abs(s.oni)));
      const barras = ult.map((s, i) => {
        const h = (Math.abs(s.oni) / max) * 34;
        const y = s.oni >= 0 ? 40 - h : 40;
        const c = s.oni >= 0.5 ? '#f97316' : s.oni <= -0.5 ? '#38bdf8' : '#64748b';
        return `<rect x="${i * 8 + 1}" y="${y.toFixed(1)}" width="6" height="${Math.max(0.5, h).toFixed(1)}" fill="${c}"><title>${s.temporada || ''} ${s.anio || ''}: ${fmt(s.oni, 2)}</title></rect>`;
      }).join('');
      return { etq: 'obs', html: `
        <p>Último ONI: <b style="color:${u.color}">${u.oni > 0 ? '+' : ''}${fmt(u.oni, 2)} °C</b> (${u.temporada || ''} ${u.anio || ''}) → <b>${u.fase} ${u.intensidad}</b></p>
        ${ult.length ? `<svg class="cv-serie" viewBox="0 0 ${ult.length * 8} 80" preserveAspectRatio="none"><line x1="0" x2="${ult.length * 8}" y1="40" y2="40" stroke="#475569"/>${barras}</svg>
        <p class="cv-pie">Últimas ${ult.length} temporadas de 3 meses. Naranja: El Niño (≥ +0,5); azul: La Niña (≤ −0,5).</p>` : ''}` };
    },
    vendavales: () => {
      const c = climaDe('Cartago'); if (!c?.daily?.wind_gusts_10m_max) return null;
      const i = hoyIdx(c);
      const dias = c.daily.time.slice(i, i + 3).map((t, k) => ({ t, v: c.daily.wind_gusts_10m_max[i + k] }));
      return { etq: 'pron', html: `
        <p>Ráfagas máximas pronosticadas en Cartago:</p>
        ${dias.map((d) => barra(new Date(`${d.t}T12:00`).toLocaleDateString('es-CO', { weekday: 'long' }), d.v / 90, `${fmt(d.v)} km/h`, d.v >= 60 ? '#ef4444' : d.v >= 40 ? '#fbbf24' : '#38bdf8')).join('')}
        <p class="cv-pie">Ráfaga actual: ${fmt(c.current?.wind_gusts_10m ?? 0)} km/h. Referencia: desde unos 60 km/h pueden caer ramas y tejas sueltas.</p>` };
    },
    deslizamientos: () => {
      const c = climaDe('Alcalá'); if (!c?.daily) return null;
      const i = hoyIdx(c);
      const suma = (a, b) => c.daily.precipitation_sum.slice(a, b).reduce((s, v) => s + (v || 0), 0);
      const pasada = suma(Math.max(0, i - 7), i), futura = suma(i, i + 3);
      return { etq: 'pron', html: `
        <p>Lluvia acumulada en <b>Alcalá</b> (vía de montaña desde Cartago):</p>
        ${barra('Últimos 7 días (observado)', pasada / 150, `${fmt(pasada, 1)} mm`, '#38bdf8')}
        ${barra('Próximos 3 días (pronóstico)', futura / 150, `${fmt(futura, 1)} mm`, '#a78bfa')}
        <p class="cv-pie">Dato educativo, no es una alerta: el riesgo real depende del suelo y la ladera. Las alertas oficiales las emiten IDEAM, SGC y el Consejo Municipal de Gestión del Riesgo.</p>` };
    },
    inundaciones: () => {
      const r = Datos.estado.rio; if (!r?.daily) return null;
      const i = hoyIdx(r), q = r.daily.river_discharge;
      const pasado = q.slice(Math.max(0, i - 30), i).filter((v) => v != null);
      const media = pasado.reduce((s, v) => s + v, 0) / (pasado.length || 1);
      const maxPron = Math.max(...q.slice(i, i + 14).filter((v) => v != null));
      const top = Math.max(media, q[i], maxPron) * 1.2;
      return { etq: 'mod', html: `
        <p>Caudal del río principal en la celda más cercana a Cartago (GloFAS):</p>
        ${barra('Promedio 30 días', media / top, `${fmt(media)} m³/s`, '#64748b')}
        ${barra('Hoy', q[i] / top, `${fmt(q[i])} m³/s`, '#0ea5e9')}
        ${barra('Máximo pronosticado (14 días)', maxPron / top, `${fmt(maxPron)} m³/s`, '#a78bfa')}
        <p class="cv-pie">Hoy está al ${fmt((q[i] / media) * 100)} % de su promedio del último mes. Es un modelo global de ~5 km: orienta, pero no reemplaza las mediciones de la CVC ni las alertas del IDEAM.</p>` };
    },
    calor: () => {
      const c = climaDe('Cartago'); if (!c?.daily) return null;
      const i = hoyIdx(c), uv = c.daily.uv_index_max[i], tmax = c.daily.temperature_2m_max[i];
      const nivel = uv >= 11 ? ['extremo', '#a855f7'] : uv >= 8 ? ['muy alto', '#ef4444'] : uv >= 6 ? ['alto', '#f97316'] : uv >= 3 ? ['moderado', '#eab308'] : ['bajo', '#22c55e'];
      return { etq: 'pron', html: `
        <div class="cv-grandes"><div><small>UV máximo hoy</small><b style="color:${nivel[1]}">${fmt(uv, 1)}</b><span>${nivel[0]}</span></div>
        <div><small>Temperatura máxima</small><b>${fmt(tmax, 1)} °C</b><span>Cartago</span></div></div>` };
    },
  };
  const ETQ = { obs: ['obs', 'Observado'], pron: ['pron', 'Pronóstico'], mod: ['mod', 'Modelo'] };

  /* ------------------------------------------------------------------------
   * 4. ACCIONES SOBRE EL MAPA (validadas, igual que las herramientas de la IA)
   * ---------------------------------------------------------------------- */
  const ACCIONES = {
    sismos_fuertes: () => {
      Mapa.filtro.magMin = 6; Mapa.aplicarFiltro(); App.sincronizarFiltros();
      Mapa.setCapa('sismos', true); Mapa.setCapa('energia', true); Mapa.volarA('Norte del Valle');
      App.toast('Mostrando los sismos M ≥ 6. Cada columna 3D es proporcional a su energía.');
    },
    armenia_1999: () => {
      const f = Datos.estado.sismos.features.find((s) => s.properties.anio === 1999 && s.properties.mag >= 6);
      if (f) Mapa.seleccionarSismo(f, true);
    },
    observatorio_enso: () => { App.pestana('obs'); setTimeout(() => $('grafEnso')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200); },
    clima: () => { App.capaClima(true); Mapa.volarA('Norte del Valle'); App.toast('Temperatura y lluvia de hoy en cada municipio (Open-Meteo).'); },
    alcala: () => { Mapa.relieve(true); Mapa.volarA('Alcalá'); setTimeout(() => Mapa.map.easeTo({ pitch: 72, bearing: 60, duration: 2500 }), 2600); },
    evacuar_inundacion: () => {
      Mapa.setCapa('rios', true); App.pestana('evac');
      document.querySelector('#evacEscenario [data-esc="inundacion"]')?.click();
      App.toast('Elige un punto de partida y pulsa 🚨 Iniciar simulacro.');
    },
  };

  /* ------------------------------------------------------------------------
   * 5. RENDERIZADO
   * ---------------------------------------------------------------------- */
  function htmlDatoVivo(id) {
    try {
      const d = DATO_VIVO[id]?.();
      if (!d) return '<p class="cv-cargando">⏳ Esperando datos en vivo…</p>';
      const [cls, txt] = ETQ[d.etq];
      return `<div class="cv-vivo-cab"><span>📡 Dato en vivo</span><span class="etq ${cls}">${txt}</span></div>${d.html}`;
    } catch (e) {
      return `<p class="cv-cargando">Dato no disponible ahora (${e.message}).</p>`;
    }
  }

  function htmlPregunta(t, acierto) {
    const p = t.pregunta;
    return `
      <div class="cv-quiz" data-id="${t.id}">
        <h5>🧠 Ponte a prueba ${acierto ? '<span class="cv-ok">✔ resuelta</span>' : ''}</h5>
        <p>${p.enunciado}</p>
        <div class="cv-opciones">${p.opciones.map((o, i) => `<button data-i="${i}">${o}</button>`).join('')}</div>
        <p class="cv-expl" hidden></p>
      </div>`;
  }

  function htmlTarjeta(t, est) {
    const plegada = est.plegadas.includes(t.id);
    return `
      <article class="cv-card${plegada ? ' plegada' : ''}" id="cv-${t.id}" data-id="${t.id}" data-cat="${t.categoria}" style="--cv:${t.color}">
        <header class="cv-cab" tabindex="0" role="button" aria-expanded="${!plegada}" title="Clic para plegar o restaurar">
          <span class="cv-icono">${t.icono}</span>
          <span class="cv-tit"><b>${t.titulo}</b><small>${t.subtitulo}</small></span>
          ${est.aciertos[t.id] ? '<span class="cv-medalla" title="Pregunta resuelta">🏅</span>' : ''}
          <button class="cv-btn cv-ampliar" title="Abrir a pantalla completa" aria-label="Abrir ${t.titulo} a pantalla completa">⤢</button>
          <button class="cv-btn cv-plegar" title="Plegar o restaurar" aria-label="Plegar o restaurar ${t.titulo}">${plegada ? '+' : '−'}</button>
        </header>
        <div class="cv-cuerpo">
          <div class="cv-ilus">${ILUSTRACION[t.id] || ''}</div>
          <p class="cv-resumen">${t.resumen}</p>
          <div class="cv-vivo" data-vivo="${t.id}">${htmlDatoVivo(t.id)}</div>
          <div class="cv-secciones">${t.secciones.map((s, i) => `
            <details${i === 0 ? ' open' : ''}><summary>${s.titulo}</summary><p>${s.texto}</p></details>`).join('')}</div>
          <div class="cv-esencial"><h5>⭐ Lo esencial</h5><ul>${t.esencial.map((e) => `<li>${e}</li>`).join('')}</ul></div>
          ${htmlPregunta(t, est.aciertos[t.id])}
          <div class="botones">
            <button class="btn cv-accion">🗺️ ${t.accion.texto}</button>
            <button class="btn-fantasma cv-ia">✨ Explícamelo, VIVA IA</button>
          </div>
          <p class="fuente-pie">Fuentes: ${t.fuentes.join(' · ')}</p>
        </div>
      </article>`;
  }

  function render() {
    const cont = $('ciencia');
    if (!cont || !contenido) return;
    const est = leerEstado();
    const total = contenido.temas.length, resueltas = contenido.temas.filter((t) => est.aciertos[t.id]).length;
    cont.innerHTML = `${DEFS}
      <div class="cv-barra-sup">
        <div class="cv-chips" role="tablist" aria-label="Filtrar temas">
          <button data-cat="todas" class="${filtroCategoria === 'todas' ? 'activo' : ''}">Todos</button>
          ${Object.entries(contenido.categorias).map(([k, v]) => `<button data-cat="${k}" class="${filtroCategoria === k ? 'activo' : ''}">${v}</button>`).join('')}
        </div>
        <div class="cv-herr">
          <span class="cv-progreso" title="Preguntas de repaso resueltas">🏅 ${resueltas}/${total}</span>
          <button class="cv-btn" id="cvPlegarTodas" title="Plegar todas">⊟</button>
          <button class="cv-btn" id="cvAbrirTodas" title="Restaurar todas">⊞</button>
        </div>
      </div>
      <div class="cv-lista">${contenido.temas.filter((t) => filtroCategoria === 'todas' || t.categoria === filtroCategoria).map((t) => htmlTarjeta(t, est)).join('')}</div>`;
    conectarEventos(cont);
  }

  /** Solo refresca los bloques de dato en vivo (cuando llegan clima, río o sismos nuevos). */
  function actualizarDatos() {
    document.querySelectorAll('[data-vivo]').forEach((el) => { el.innerHTML = htmlDatoVivo(el.dataset.vivo); });
  }

  /* ------------------------------------------------------------------------
   * 6. INTERACCIÓN
   * ---------------------------------------------------------------------- */
  function plegar(id, plegada) {
    const card = $(`cv-${id}`); if (!card) return;
    plegada = plegada ?? !card.classList.contains('plegada');
    card.classList.toggle('plegada', plegada);
    card.querySelector('.cv-cab').setAttribute('aria-expanded', String(!plegada));
    card.querySelector('.cv-plegar').textContent = plegada ? '+' : '−';
    const est = leerEstado();
    est.plegadas = plegada ? [...new Set([...est.plegadas, id])] : est.plegadas.filter((x) => x !== id);
    guardarEstado(est);
  }

  function responder(id, i, quiz) {
    const t = contenido.temas.find((x) => x.id === id), p = t.pregunta, ok = i === p.correcta;
    quiz.querySelectorAll('button').forEach((b, k) => {
      b.disabled = true;
      b.classList.toggle('correcta', k === p.correcta);
      b.classList.toggle('incorrecta', k === i && !ok);
    });
    const ex = quiz.querySelector('.cv-expl');
    ex.hidden = false;
    ex.innerHTML = `${ok ? '✅ ¡Correcto!' : '❌ No exactamente.'} ${p.explicacion} <button class="cv-reintentar">↺ Intentar de nuevo</button>`;
    ex.querySelector('.cv-reintentar').onclick = () => {
      // La pregunta puede estar en la lista o dentro del lector a pantalla completa.
      const lector = quiz.closest('.cv-lector');
      quiz.outerHTML = htmlPregunta(t, leerEstado().aciertos[id]);
      conectarEventos(lector || $('ciencia'), !!lector);
    };
    if (ok) {
      const est = leerEstado(); est.aciertos[id] = true; guardarEstado(est);
      const r = contenido.temas.filter((x) => est.aciertos[x.id]).length;
      document.querySelector('.cv-progreso').textContent = `🏅 ${r}/${contenido.temas.length}`;
    }
  }

  /** Lector a pantalla completa (para proyectar en clase). Se cierra con ✕, Esc o clic fuera. */
  function ampliar(id) {
    const card = $(`cv-${id}`); if (!card) return;
    cerrarLector();
    const fondo = document.createElement('div');
    fondo.className = 'cv-lector';
    fondo.innerHTML = `<div class="cv-lector-caja" role="dialog" aria-modal="true" aria-label="${card.querySelector('.cv-tit b').textContent}">
      <button class="cv-btn cv-cerrar" title="Cerrar (Esc)" aria-label="Cerrar">✕</button>${card.outerHTML.replace(` id="cv-${id}"`, '')}</div>`;
    document.body.appendChild(fondo);
    const copia = fondo.querySelector('.cv-card');
    copia.classList.remove('plegada');
    copia.querySelector('.cv-ampliar').remove();
    copia.querySelector('.cv-plegar').remove();
    conectarEventos(fondo, true); // la raíz debe CONTENER la tarjeta copiada
    fondo.onclick = (e) => { if (e.target === fondo) cerrarLector(); };
    fondo.querySelector('.cv-cerrar').onclick = cerrarLector;
    fondo.querySelector('.cv-cerrar').focus();
  }
  function cerrarLector() { document.querySelector('.cv-lector')?.remove(); }

  function conectarEventos(raiz, enLector = false) {
    raiz.querySelectorAll('.cv-chips button').forEach((b) => { b.onclick = () => { filtroCategoria = b.dataset.cat; render(); }; });
    const pt = raiz.querySelector('#cvPlegarTodas'), at = raiz.querySelector('#cvAbrirTodas');
    if (pt) pt.onclick = () => contenido.temas.forEach((t) => plegar(t.id, true));
    if (at) at.onclick = () => contenido.temas.forEach((t) => plegar(t.id, false));
    raiz.querySelectorAll('.cv-card').forEach((card) => {
      const id = card.dataset.id, t = contenido.temas.find((x) => x.id === id);
      const cab = card.querySelector('.cv-cab');
      if (!enLector) {
        cab.onclick = (e) => { if (!e.target.closest('.cv-ampliar')) plegar(id); };
        cab.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); plegar(id); } };
        card.querySelector('.cv-ampliar').onclick = (e) => { e.stopPropagation(); ampliar(id); };
      }
      card.querySelector('.cv-accion').onclick = () => { cerrarLector(); ACCIONES[t.accion.tipo]?.(); };
      card.querySelector('.cv-ia').onclick = () => { cerrarLector(); App.preguntar(`Explícame «${t.titulo}» para un estudiante de Cartago, usando los datos reales de la app y un ejemplo de nuestra región.`); };
      card.querySelectorAll('.cv-quiz').forEach((q) => q.querySelectorAll('.cv-opciones button').forEach((b) => { b.onclick = () => responder(id, +b.dataset.i, q); }));
    });
  }

  /* ------------------------------------------------------------------------
   * 7. API PÚBLICA
   * ---------------------------------------------------------------------- */
  async function conectar() {
    try {
      contenido = await fetch('data/ciencia.json').then((r) => r.json());
    } catch {
      $('ciencia').innerHTML = '<p class="nota">No se pudo cargar el contenido científico (data/ciencia.json).</p>';
      return;
    }
    render();
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarLector(); });
  }

  /**
   * Abre la pestaña Ciencia en un tema (lo usa VIVA IA) y devuelve un resumen
   * con el texto esencial y el dato vivo en texto plano, para que la IA explique.
   */
  function abrirTema(id, { mostrar = true } = {}) {
    const t = contenido?.temas.find((x) => x.id === id);
    if (!t) return { ok: false, error: `Tema desconocido. Temas: ${(contenido?.temas || []).map((x) => x.id).join(', ')}` };
    if (filtroCategoria !== 'todas' && filtroCategoria !== t.categoria) { filtroCategoria = 'todas'; render(); }
    plegar(id, false);
    const card = $(`cv-${id}`);
    // Desde VIVA IA (mostrar=false) no se cambia de pestaña: la respuesta del chat sigue a la vista.
    if (mostrar) {
      App.pestana('lab');
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      card.classList.add('cv-destello'); setTimeout(() => card.classList.remove('cv-destello'), 2200);
    }
    const vivo = document.createElement('div'); vivo.innerHTML = htmlDatoVivo(id);
    const limpio = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\s+/g, ' ').trim(); };
    return { ok: true, tema: t.titulo, resumen: limpio(t.resumen), esencial: t.esencial, dato_en_vivo: vivo.textContent.replace(/\s+/g, ' ').trim(), fuentes: t.fuentes };
  }

  const temas = () => (contenido?.temas || []).map((t) => t.id);

  return { conectar, actualizarDatos, abrirTema, plegar, ampliar, temas };
})();
