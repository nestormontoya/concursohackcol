/**
 * ============================================================================
 *  MÓDULO: Paneles — gráficas, fichas informativas y laboratorios
 * ============================================================================
 *  RESPONSABILIDAD  Dibujar en el panel derecho: gráficas (Chart.js) del
 *                   observatorio, fichas de sismo/comuna/municipio/institución
 *                   y los laboratorios de energía sísmica y ondas P y S.
 *  DEPENDENCIAS     Chart, Geo, Datos, Mapa, App, Avisos.
 *  ETIQUETAS        Cada bloque indica su naturaleza con una etiqueta de color:
 *                   Observado · Pronóstico · Modelo · Simulación educativa.
 * ============================================================================
 */
const Paneles = (() => {
  const graf = {};
  const $ = (id) => document.getElementById(id);
  const fecha = (ms) => new Date(ms).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' });
  const diaCorto = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric' });

  function temaCharts() {
    Chart.defaults.color = '#cbd5e1';
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    Chart.defaults.font.size = 11;
    Chart.defaults.borderColor = 'rgba(148,163,184,.15)';
    Chart.defaults.plugins.legend.labels.boxWidth = 10;
    Chart.defaults.animation.duration = 600;
  }

  function nuevo(id, cfg) {
    if (graf[id]) graf[id].destroy();
    graf[id] = new Chart($(id), cfg);
    return graf[id];
  }

  /* ---------- ENSO ---------- */
  function enso() {
    const s = Datos.estado.oni.serie.slice(-12 * 10);
    const u = Datos.oniActual();
    $('txtEnso').innerHTML = `Último valor: <b style="color:${u.color}">${u.oni > 0 ? '+' : ''}${Geo.fmtNum(u.oni, 2)} °C</b> (${u.temporada} ${u.anio}) → <b>${u.fase} ${u.intensidad}</b>. Umbral NOAA: ±0,5 °C. En Colombia, El Niño suele asociarse a menos lluvia y más calor en la región andina; cada evento es distinto.`;
    nuevo('grafEnso', {
      type: 'bar',
      data: {
        labels: s.map((x) => `${x.temporada} ${x.anio}`),
        datasets: [{ data: s.map((x) => x.oni), backgroundColor: s.map((x) => (x.oni >= 0.5 ? '#f97316' : x.oni <= -0.5 ? '#38bdf8' : '#64748b')), borderWidth: 0, barPercentage: 1, categoryPercentage: 1 }],
      },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `ONI ${c.raw.toFixed(2)} °C` } } },
        scales: { x: { ticks: { maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false } }, y: { title: { display: true, text: 'anomalía °C' } } },
      },
    });
  }

  /* ---------- Clima ---------- */
  function clima(municipio = 'Cartago') {
    const c = Datos.estado.clima?.[municipio];
    if (!c) return;
    const d = c.daily, hoy = Datos.hoyISO();
    nuevo('grafClima', {
      data: {
        labels: d.time.map(diaCorto),
        datasets: [
          { type: 'bar', label: 'Lluvia (mm)', data: d.precipitation_sum, backgroundColor: d.time.map((t) => (t < hoy ? 'rgba(56,189,248,.45)' : '#38bdf8')), yAxisID: 'y2' },
          { type: 'line', label: 'T máx (°C)', data: d.temperature_2m_max, borderColor: '#f97316', backgroundColor: '#f97316', tension: 0.35, pointRadius: 2, segment: { borderDash: (ctx) => (d.time[ctx.p0DataIndex] < hoy ? [4, 3] : undefined) } },
          { type: 'line', label: 'T mín (°C)', data: d.temperature_2m_min, borderColor: '#a78bfa', backgroundColor: '#a78bfa', tension: 0.35, pointRadius: 2 },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        scales: { y: { title: { display: true, text: '°C' } }, y2: { position: 'right', grid: { display: false }, title: { display: true, text: 'mm' }, beginAtZero: true }, x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } } },
        plugins: { subtitle: { display: true, text: '◀ últimos 7 días (modelo) · hoy · pronóstico 7 días ▶', color: '#94a3b8', font: { size: 10 } } },
      },
    });
    const sel = $('selMunClima');
    if (!sel.options.length) {
      Object.keys(Datos.estado.clima).forEach((n) => sel.add(new Option(n, n)));
      sel.onchange = () => clima(sel.value);
    }
    sel.value = municipio;
  }

  /* ---------- Río ---------- */
  function rio() {
    const r = Datos.estado.rio;
    if (!r?.daily) return;
    const d = r.daily, hoy = Datos.hoyISO();
    nuevo('grafRio', {
      type: 'line',
      data: {
        labels: d.time.map(diaCorto),
        datasets: [
          { label: 'Máx. del conjunto', data: d.river_discharge_max, borderColor: 'transparent', backgroundColor: 'rgba(56,189,248,.18)', fill: '+1', pointRadius: 0 },
          { label: 'Mín. del conjunto', data: d.river_discharge_min, borderColor: 'transparent', pointRadius: 0 },
          { label: 'Caudal (m³/s)', data: d.river_discharge, borderColor: '#38bdf8', borderWidth: 2.5, tension: 0.3, pointRadius: 0, segment: { borderDash: (ctx) => (d.time[ctx.p0DataIndex] >= hoy ? [5, 4] : undefined) } },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { filter: (i) => i.datasetIndex !== 1 } }, subtitle: { display: true, text: 'línea continua: 30 días pasados · punteada: pronóstico 14 días', color: '#94a3b8', font: { size: 10 } } },
        scales: { y: { title: { display: true, text: 'm³/s' } }, x: { ticks: { maxRotation: 0, maxTicksLimit: 8 } } },
      },
    });
    $('pieRio').textContent = `Copernicus GloFAS vía Open-Meteo · río principal en la celda de ~5 km más cercana a Cartago (${r.latitude.toFixed(3)}, ${r.longitude.toFixed(3)}). Es un modelo hidrológico, no una medición de estación ni una alerta.`;
  }

  /* ---------- Sismos por año ---------- */
  function sismosPorAnio() {
    const cuenta = {}, maxMag = {};
    Datos.estado.sismos.features.forEach((f) => {
      const a = f.properties.anio;
      cuenta[a] = (cuenta[a] || 0) + 1;
      maxMag[a] = Math.max(maxMag[a] || 0, f.properties.mag);
    });
    const anios = [];
    for (let a = 1970; a <= new Date().getFullYear(); a++) anios.push(a);
    nuevo('grafSismos', {
      type: 'bar',
      data: { labels: anios, datasets: [{ label: 'Sismos M≥4', data: anios.map((a) => cuenta[a] || 0), backgroundColor: anios.map((a) => ((maxMag[a] || 0) >= 6 ? '#ef4444' : '#f59e0b')), borderWidth: 0 }] },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: (c) => `Magnitud máxima: ${maxMag[c.label] ?? '—'}` } }, subtitle: { display: true, text: 'rojo: años con al menos un sismo M≥6', color: '#94a3b8', font: { size: 10 } } },
        scales: { x: { ticks: { maxTicksLimit: 8, maxRotation: 0 }, grid: { display: false } }, y: { beginAtZero: true } },
      },
    });
  }

  /* ---------- Fichas ---------- */
  function mostrarFicha(html) {
    const f = $('ficha');
    f.innerHTML = `<button class="cerrar" aria-label="Cerrar ficha">×</button>${html}`;
    f.classList.remove('oculto');
    f.querySelector('.cerrar').onclick = () => f.classList.add('oculto');
    App.pestana('obs');
    $('vista-obs').scrollTop = 0;
  }

  /**
   * Si el sismo es un evento destacado (data/eventos_destacados.json), compara
   * la solución del USGS con la del SGC. Devuelve HTML o ''.
   */
  function comparacionAgencias(f) {
    const ev = (Datos.estado.destacados || []).find((x) => x.id_usgs === f.properties.id);
    if (!ev?.sgc) return '';
    const s = ev.sgc, u = f.geometry.coordinates;
    const sep = Geo.distanciaKm(u, [s.lon, s.lat]);
    const dCartagoSgc = Geo.distanciaKm(Datos.CARTAGO, [s.lon, s.lat]);
    return `
      <div class="comparacion">
        <h4>⭐ ${ev.nombre}</h4>
        <table>
          <tr><th></th><th>USGS</th><th>SGC</th></tr>
          <tr><td>Epicentro</td><td>${u[1].toFixed(2)}°, ${u[0].toFixed(2)}°</td><td>${s.lat.toFixed(2)}°, ${s.lon.toFixed(2)}°</td></tr>
          <tr><td>Profundidad</td><td>${Geo.fmtNum(f.properties.prof_km, 0)} km</td><td>${s.profundidad_km} km</td></tr>
          <tr><td>A Cartago</td><td>${Geo.fmtNum(f.properties.dist_km, 0)} km</td><td>${Geo.fmtNum(dCartagoSgc, 0)} km</td></tr>
        </table>
        <p class="nota">Los dos epicentros están a <b>${Geo.fmtNum(sep, 1)} km</b> entre sí. ${ev.nota_didactica}</p>
        <p class="fuente-pie">SGC: ${s.fuente}. USGS: ${ev.usgs.fuente}.</p>
      </div>`;
  }

  function fichaSismo(f) {
    const p = f.properties;
    const E = Geo.energiaJ(p.mag);
    mostrarFicha(`
      <span class="etq obs">Observado · USGS</span>
      <h3>Sismo M ${Geo.fmtNum(p.mag, 1)} <small>${p.tipo_mag || ''}</small></h3>
      <p>${p.lugar}</p>
      <dl>
        <dt>Fecha (hora Colombia)</dt><dd>${fecha(p.tiempo)}</dd>
        <dt>Profundidad</dt><dd>${Geo.fmtNum(p.prof_km, 1)} km ${p.prof_km > 70 ? '(intermedio)' : '(superficial)'}</dd>
        <dt>Distancia epicentral a Cartago</dt><dd>${Geo.fmtNum(p.dist_km, 1)} km (Haversine)</dd>
        <dt>Energía radiada aprox.</dt><dd>${Geo.fmtCientifico(E)} J</dd>
      </dl>
      ${comparacionAgencias(f)}
      <div class="botones">
        <button class="btn" id="fBtnOndas">🌊 Simular ondas P y S</button>
        <button class="btn-fantasma" id="fBtnIA">✨ Explícamelo</button>
        ${p.url ? `<a class="btn-fantasma" href="${p.url}" target="_blank" rel="noopener">Ficha USGS ↗</a>` : ''}
      </div>`);
    $('fBtnOndas').onclick = () => { App.pestana('lab'); ondas(f); };
    $('fBtnIA').onclick = () => App.preguntar(`Explícame el sismo de magnitud ${p.mag} del ${fecha(p.tiempo)} (${p.lugar}): por qué se sintió o no en Cartago y qué aprendemos de él.`);
  }

  /* ---------- Resumen de una comuna (tooltip y ficha) ----------
   * Todo se CALCULA con capas verificables; nada se inventa:
   *  · área: geometría de la Gobernación del Valle (proyección local);
   *  · barrios: barrios cuyo centro cae dentro de la comuna (Gobernación);
   *  · instituciones educativas: OSM; equipamientos y parques: inventarios
   *    del POT publicados por la Gobernación (se cuenta su centro);
   *  · distancia al río: desde el centro de la comuna al cauce más cercano (OSM).
   *  · población: la capa oficial NO trae población por comuna y no hay una
   *    cifra abierta y verificable por comuna; se dice así, sin estimar. */
  const cacheComunas = {};
  function resumenComuna(nombre) {
    if (cacheComunas[nombre]) return cacheComunas[nombre];
    const E = Datos.estado;
    const partes = E.comunas.features.filter((f) => f.properties.nombre === nombre);
    if (!partes.length) return null;
    const dentro = (p) => p && partes.some((f) => Geo.dentroDe(p, f.geometry));
    const area = partes.reduce((t, f) => t + f.properties.area_km2, 0);
    const barrios = E.barrios.features.filter((b) => b.properties.comuna === nombre).map((b) => b.properties.nombre);
    const instituciones = E.instituciones.features.filter((f) => f.properties.comuna === nombre).map((f) => f.properties.nombre);
    const equip = (E.equipamientos?.features || []).filter((f) => dentro(Geo.centroide(f.geometry)));
    const porTipo = {};
    equip.forEach((f) => { porTipo[f.properties.tipo] = (porTipo[f.properties.tipo] || 0) + 1; });
    const parques = (E.espacioPublico?.features || []).filter((f) => f.properties.tipo === 'Parque existente' && dentro(Geo.centroide(f.geometry))).length;
    const mayor = partes.reduce((a, b) => (b.properties.area_km2 > a.properties.area_km2 ? b : a));
    const centro = Geo.centroide(mayor.geometry);
    let rio_km = null;
    if (E.rios && centro) rio_km = Math.min(...E.rios.features.map((f) => Geo.distanciaALineaKm(centro, f.geometry.coordinates)));
    return (cacheComunas[nombre] = { nombre, area_km2: area, partes: partes.length, barrios, instituciones, equipamientos: equip.length, porTipo, parques, rio_km });
  }

  /** HTML compacto del tooltip de una comuna. */
  function tooltipComuna(nombre) {
    const r = resumenComuna(nombre); if (!r) return '';
    const tipos = Object.entries(r.porTipo).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${n} ${t.toLowerCase()}`).join(' · ');
    const ejemplo = [...new Set(r.barrios)].sort((a, b) => a.localeCompare(b, 'es')).slice(0, 4).map((b) => b.replace(/^BARRIO\s+/i, '')).join(', ');
    return `
      <div class="tip-comuna">
        <b>${r.nombre} · Cartago</b>
        <div class="tc-cifras">
          <span><i>${Geo.fmtNum(r.area_km2, 2)}</i>km²</span>
          <span><i>${r.barrios.length}</i>barrios</span>
          <span><i>${r.instituciones.length}</i>colegios/univ.</span>
          <span><i>${r.parques}</i>parques</span>
        </div>
        ${ejemplo ? `<p>Barrios: ${ejemplo}${r.barrios.length > 4 ? '…' : ''}</p>` : ''}
        ${r.equipamientos ? `<p>Equipamientos POT: ${r.equipamientos}${tipos ? ` (${tipos})` : ''}</p>` : ''}
        ${r.rio_km != null ? `<p>Centro a ${Geo.fmtNum(r.rio_km, 1)} km del cauce más cercano</p>` : ''}
        <p class="tc-nota">Población por comuna: sin dato oficial abierto (la capa no la incluye).</p>
        <small>Gobernación del Valle · OSM · clic para la ficha completa</small>
      </div>`;
  }

  function fichaComuna(nombre) {
    const E = Datos.estado;
    const partes = E.comunas.features.filter((f) => f.properties.nombre === nombre);
    const area = partes.reduce((t, f) => t + f.properties.area_km2, 0);
    const barrios = E.barrios.features.filter((b) => b.properties.comuna === nombre).map((b) => b.properties.nombre).sort((a, b) => a.localeCompare(b, 'es'));
    const res = resumenComuna(nombre);
    mostrarFicha(`
      <span class="etq obs">Cartografía oficial · Gobernación del Valle</span>
      <h3>${nombre} · Cartago</h3>
      <dl>
        <dt>Área aproximada</dt><dd>${Geo.fmtNum(area, 2)} km²</dd>
        <dt>Barrios con centro en la comuna</dt><dd>${barrios.length}</dd>
        <dt>Colegios y universidades (OSM)</dt><dd>${res.instituciones.length}</dd>
        <dt>Parques existentes (POT)</dt><dd>${res.parques}</dd>
        <dt>Equipamientos colectivos (POT)</dt><dd>${res.equipamientos}</dd>
        ${res.rio_km != null ? `<dt>Centro al cauce más cercano</dt><dd>${Geo.fmtNum(res.rio_km, 1)} km</dd>` : ''}
        <dt>Población</dt><dd><small>Sin dato oficial abierto por comuna</small></dd>
      </dl>
      ${res.instituciones.length ? `<p class="nota">🏫 ${res.instituciones.join(' · ')}</p>` : ''}
      <div class="lista-barrios">${barrios.map((b) => `<span>${b}</span>`).join('')}</div>
      <div class="botones">
        <button class="btn-fantasma" id="fBtnIA">✨ Plan de prevención para esta comuna</button>
      </div>`);
    $('fBtnIA').onclick = () => App.preguntar(`Hazme un plan familiar de prevención para quienes viven en la ${nombre} de Cartago, usando los datos disponibles (sismos, El Niño, clima y río).`);
  }

  function fichaMunicipio(f) {
    const p = f.properties;
    const c = Datos.estado.clima?.[p.nombre];
    const cerca = Datos.estado.sismos.features.filter((s) => p.centro && Geo.distanciaKm(p.centro, s.geometry.coordinates) <= 50).length;
    mostrarFicha(`
      <span class="etq obs">Límite: © OpenStreetMap</span>
      <h3>${p.nombre} <small>${p.departamento}</small></h3>
      <dl>
        ${p.area_km2 ? `<dt>Área aproximada</dt><dd>${Geo.fmtNum(p.area_km2, 0)} km²</dd>` : ''}
        ${p.centro ? `<dt>Distancia a Cartago</dt><dd>${Geo.fmtNum(Geo.distanciaKm(Datos.CARTAGO, p.centro), 1)} km</dd>` : ''}
        <dt>Sismos M≥4 a menos de 50 km (desde 1970)</dt><dd>${cerca}</dd>
        ${c ? `<dt>Temperatura ahora <span class="etq pro">Pronóstico</span></dt><dd>${c.current.temperature_2m} °C · HR ${c.current.relative_humidity_2m}% · UV ${c.current.uv_index ?? '—'}</dd>` : ''}
      </dl>
      <div class="botones"><button class="btn-fantasma" id="fBtnIA">✨ ¿Cómo afecta El Niño a ${p.nombre}?</button></div>`);
    if (c) clima(p.nombre);
    $('fBtnIA').onclick = () => App.preguntar(`¿Cómo puede afectar el El Niño actual a ${p.nombre}? Usa el ONI y el pronóstico disponibles.`);
  }

  function fichaInstitucion(f) {
    const p = f.properties, c = f.geometry.coordinates;
    const sis = Datos.estado.sismos.features;
    const cerca = sis.filter((s) => Geo.distanciaKm(c, s.geometry.coordinates) <= 50);
    const fuerte = [...sis].sort((a, b) => b.properties.mag - a.properties.mag)[0];
    const r = Datos.estado.rio;
    const dRio = r ? Geo.distanciaKm(c, [r.longitude, r.latitude]) : null;
    const u = Datos.oniActual();
    mostrarFicha(`
      <span class="etq obs">${p.nivel} · © OpenStreetMap</span>
      <h3>${p.nombre}</h3>
      <p>${p.comuna}, Cartago</p>
      <dl>
        <dt>Sismos M≥4 a menos de 50 km (desde 1970)</dt><dd>${cerca.length}</dd>
        <dt>Mayor sismo del catálogo</dt><dd>M ${Geo.fmtNum(fuerte.properties.mag, 1)} a ${Geo.fmtNum(Geo.distanciaKm(c, fuerte.geometry.coordinates), 0)} km</dd>
        <dt>Fenómeno ENSO actual</dt><dd style="color:${u.color}">${u.fase} ${u.intensidad}</dd>
        ${dRio != null ? `<dt>Distancia a la celda del río modelada</dt><dd>${Geo.fmtNum(dRio, 1)} km</dd>` : ''}
      </dl>
      <div class="botones">
        <button class="btn" id="fBtnAviso">📣 Aviso para acudientes</button>
        <button class="btn-fantasma" id="fBtnIA">✨ Plan escolar de gestión del riesgo</button>
      </div>`);
    $('fBtnAviso').onclick = () => Avisos.preparar({ institucion: p.nombre, audiencia: p.nivel === 'Universidad' ? 'universitaria' : 'acudientes', tema: 'calor' });
    $('fBtnIA').onclick = () => App.preguntar(`Propón un plan escolar de gestión del riesgo para ${p.nombre} (${p.comuna} de Cartago) con base en los sismos, El Niño, el clima y el río que muestran los datos.`);
  }

  /* ---------- Laboratorios ---------- */
  function labEnergia(M) {
    $('rngLabM').value = M;
    $('outLabM').textContent = Geo.fmtNum(M, 1);
    const E = Geo.energiaJ(M);
    $('labE').textContent = `${Geo.fmtCientifico(E)} J`;
    const t = E / Geo.TNT_J;
    $('labTNT').textContent = t >= 1e6 ? `${Geo.fmtNum(t / 1e6, 1)} Mt de TNT` : t >= 1e3 ? `${Geo.fmtNum(t / 1e3, 1)} kt de TNT` : `${Geo.fmtNum(t, 1)} t de TNT`;
    const rel = E / Geo.energiaJ(6.1);
    $('labRel').textContent = rel >= 1 ? `${Geo.fmtNum(rel, 1)} veces más` : `${Geo.fmtNum(1 / rel, 1)} veces menos`;
    const ms = [4, 5, 6, 6.1, 7, 7.4, 8, M].sort((a, b) => a - b);
    nuevo('grafLab', {
      type: 'bar',
      data: { labels: ms.map((m) => (m === M ? `★ ${m}` : m === 6.1 ? '6,1 (1999)' : m === 7.4 ? '7,4 (2026)' : String(m))), datasets: [{ data: ms.map((m) => Math.log10(Geo.energiaJ(m))), backgroundColor: ms.map((m) => (m === M ? '#2dd4bf' : '#475569')) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `E ≈ ${Geo.fmtCientifico(10 ** c.raw)} J` } } }, scales: { y: { min: 10, title: { display: true, text: 'log₁₀(E/J)' } } } },
    });
  }

  function ondas(f) {
    f = f || Mapa.seleccionado;
    if (!f) { App.toast('Primero toca un sismo en el mapa.'); return null; }
    const res = Mapa.simularOndas(f, (t, r) => {
      $('ondP').textContent = t >= r.llegada_P_s ? `${Geo.fmtNum(r.llegada_P_s, 1)} s ✓` : `${Geo.fmtNum(t, 1)} s…`;
      $('ondS').textContent = t >= r.llegada_S_s ? `${Geo.fmtNum(r.llegada_S_s, 1)} s ✓` : '…';
    });
    $('ondD').textContent = `${Geo.fmtNum(res.distancia_hipocentral_km, 1)} km`;
    $('ondSP').textContent = `${Geo.fmtNum(res.diferencia_S_P_s, 1)} s`;
    return res;
  }

  /**
   * Tooltip de un corregimiento o centro poblado rural.
   * Todo sale de OpenStreetMap; el municipio se calculó con los límites municipales
   * (tools/descargar_datos.py → corregimientos). La población solo se muestra si OSM la trae.
   */
  const TIPO_OSM = { village: 'Centro poblado', hamlet: 'Caserío', locality: 'Localidad rural', neighbourhood: 'Sector / centro poblado' };
  function tooltipCorregimiento(f) {
    const p = f.properties;
    const E = Datos.estado;
    // Distancia al cauce con nombre más cercano (ríos y quebradas OSM), medida a los segmentos.
    let rio = null;
    (E.rios?.features || []).forEach((r) => {
      const d = Geo.distanciaALineaKm(f.geometry.coordinates, r.geometry.coordinates);
      if (!rio || d < rio.d) rio = { d, nombre: r.properties.nombre };
    });
    const muni = p.municipio ? `${p.municipio}${p.departamento ? ` (${p.departamento})` : ''}` : 'municipio sin determinar';
    const deCartago = p.municipio === 'Cartago';
    return `
      <div class="tip-comuna">
        <b>${p.nombre}</b>
        <p>${TIPO_OSM[p.tipo_osm] || 'Centro poblado'} · ${deCartago ? 'zona rural de <b>Cartago</b>' : `pertenece a <b>${muni}</b>`}</p>
        <div class="tc-cifras" style="grid-template-columns: repeat(2, 1fr)">
          <span><i>${Geo.fmtNum(p.dist_km, 1)}</i>km a Cartago</span>
          ${rio ? `<span><i>${Geo.fmtNum(rio.d, 1)}</i>km al ${rio.nombre}</span>` : ''}
        </div>
        <p class="tc-nota">Población: ${p.poblacion_osm ? `${Number(p.poblacion_osm).toLocaleString('es-CO')} (OSM)` : 'sin dato oficial abierto para este centro poblado'}.</p>
        <small>© OpenStreetMap · municipio según los límites municipales</small>
      </div>`;
  }

  return { temaCharts, enso, clima, rio, sismosPorAnio, fichaSismo, fichaComuna, resumenComuna, tooltipComuna, tooltipCorregimiento, fichaMunicipio, fichaInstitucion, labEnergia, ondas };
})();
