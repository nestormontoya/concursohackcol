/**
 * ============================================================================
 *  MÓDULO: App — orquestador de la interfaz
 * ============================================================================
 *  RESPONSABILIDAD  Arrancar la aplicación (iniciar), conectar botones y
 *                   controles con los módulos, manejar pestañas, modos de uso
 *                   (ciudadano, educativo, científico, docente), el chat y
 *                   el recorrido cinematográfico.
 *  ORDEN DE ARRANQUE
 *    1. Datos.cargarLocales()   → archivos de data/
 *    2. Mapa.crear()            → al cargar: capas, evacuación, gráficas
 *    3. En paralelo y sin bloquear: USGS en vivo, clima y caudal
 *  DEPENDENCIAS     Todos los módulos (es la capa superior).
 *  ORDEN DE SCRIPTS en index.html: geo → datos → mapa → paneles → ia →
 *                   avisos → evacuacion → app → ui
 * ============================================================================
 */
const App = (() => {
  const $ = (id) => document.getElementById(id);
  let modoActual = 'ciudadano';
  let pestanaActual = 'ia';

  const SUGERENCIAS = {
    ciudadano: ['Muéstrame los sismos más fuertes cerca de Cartago', '¿Cómo nos afecta El Niño que estamos viviendo?', 'Llévame a la Universidad del Valle y dime sus riesgos', 'Prepara un aviso para los acudientes sobre el calor'],
    educativo: ['Simula la evacuación del Colegio María Auxiliadora en un sismo', 'Simula cómo llegaron a Cartago las ondas del sismo de 1999', 'Explícame la diferencia entre magnitud e intensidad con un sismo real', '¿Cuánta energía liberó el sismo de agosto de 2026?', 'Reto: ¿por qué unos sismos profundos se sienten menos?'],
    cientifico: ['Explícame las fallas geológicas cerca de Cartago', '¿Cómo se forma un vendaval?', 'Compara los sismos superficiales y profundos a menos de 100 km', 'Analiza el ONI de los últimos 3 años', 'Caudal del río: últimos 30 días vs pronóstico', 'Sismos M≥6 desde 1970 ordenados por cercanía'],
    docente: ['Diseña una clase de física de grado 10 con el sismo de 1999', 'Prepara un aviso a los acudientes del Colegio María Auxiliadora para un simulacro', 'Proyecto STEM sobre El Niño y el agua en Cartago', 'Actividad de estadística con los sismos por año'],
  };

  /* ---------- Utilidades de interfaz ---------- */
  function toast(msg, ms = 3200) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('ver');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('ver'), ms);
  }

  /** Vista inicial del mapa: Cartago y sus vecinos en 3D (la usan el arranque y el botón 🏠 Inicio). */
  const VISTA_INICIAL = { center: [-75.95, 4.66], zoom: 9.2, pitch: 55, bearing: -18 };

  /**
   * Botón 🏠 Inicio: devuelve el mapa a la vista inicial, quita filtros de
   * sismos, cierra simulaciones y fichas, y muestra de nuevo los paneles.
   */
  function inicio() {
    Mapa.filtro.magMin = 4; Mapa.filtro.anioDesde = 1970; Mapa.filtro.anioHasta = 2100;
    Mapa.aplicarFiltro(); sincronizarFiltros(); indicadorSismos();
    if (typeof Evacuacion !== 'undefined') Evacuacion.limpiar();
    document.querySelector('.cv-lector')?.remove();
    if (window.UI?.enfoque) UI.enfoque(false);
    if (window.UI?.plegar) { UI.plegar('izq', false); UI.plegar('der', false); }
    else ['panelCapas', 'panelDer'].forEach((id) => $(id).classList.remove('plegado'));
    if (window.innerWidth < 900) $('panelCapas').classList.add('plegado');
    pestana('ia');
    Mapa.map.flyTo({ ...VISTA_INICIAL, duration: 2200, essential: true });
    toast('🏠 Vista inicial de Cartago');
  }

  function pestana(p) {
    pestanaActual = p;
    document.querySelectorAll('.pest').forEach((b) => b.classList.toggle('activa', b.dataset.pest === p));
    document.querySelectorAll('.vista').forEach((v) => v.classList.toggle('activa', v.id === `vista-${p}`));
    $('panelDer').classList.remove('plegado');
    if (p === 'obs' || p === 'lab') setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  }

  /** La IA puede mostrar otra pestaña sin perder el chat: se ve 6 s y vuelve. */
  function pestanaTemporal(p) {
    if (pestanaActual === p) return;
    pestana(p);
    clearTimeout(pestanaTemporal._h);
    pestanaTemporal._h = setTimeout(() => pestana('ia'), 7000);
  }

  const escapar = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function markdown(md) {
    // Fórmulas apartadas antes del formato y dibujadas luego con KaTeX (js/mate-texto.js).
    const mate = typeof MateTexto !== 'undefined' ? MateTexto.apartar(md) : { texto: String(md || ''), poner: (h) => h };
    const lineas = escapar(mate.texto).split('\n');
    let html = '', lista = null;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`(.+?)`/g, '<code>$1</code>');
    for (const l of lineas) {
      const ul = l.match(/^\s*[-*•]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/), h = l.match(/^#{1,4}\s+(.*)/);
      const tipo = ul ? 'ul' : ol ? 'ol' : null;
      if (lista && lista !== tipo) { html += `</${lista}>`; lista = null; }
      if (tipo) { if (!lista) { html += `<${tipo}>`; lista = tipo; } html += `<li>${inline((ul || ol)[1])}</li>`; continue; }
      if (h) html += `<h4>${inline(h[1])}</h4>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    if (lista) html += `</${lista}>`;
    return mate.poner(html, escapar);
  }

  function burbuja(clase, html) {
    const d = document.createElement('div');
    d.className = `msg ${clase}`;
    d.innerHTML = html;
    $('chat').appendChild(d);
    $('chat').scrollTop = $('chat').scrollHeight;
    return d;
  }

  function sugerencias() {
    $('sugerencias').innerHTML = '';
    SUGERENCIAS[modoActual].forEach((s) => {
      const b = document.createElement('button');
      b.textContent = s;
      b.onclick = () => preguntar(s);
      $('sugerencias').appendChild(b);
    });
  }

  /* ---------- Chat ---------- */
  let ocupado = false;
  async function preguntar(texto) {
    texto = (texto || '').trim();
    if (!texto || ocupado) return;
    pestana('ia');
    if (!IA.lista()) {
      burbuja('yo', escapar(texto));
      burbuja('ia', '<p>Para conversar conmigo necesito una clave gratuita de <b>Google AI Studio</b>, <b>Groq</b> o <b>Mistral</b>. Pulsa <b>⚙️ IA</b> arriba a la derecha. Mientras tanto, todo el mapa, los observatorios y los laboratorios funcionan sin IA.</p>');
      $('dlgClave').showModal();
      return;
    }
    ocupado = true;
    $('btnEnviar').disabled = true;
    burbuja('yo', escapar(texto));
    const b = burbuja('ia pensando', '<div class="acciones-ia"></div><div class="puntos"><i></i><i></i><i></i></div>');
    const acc = b.querySelector('.acciones-ia');
    Respuestas.esperando(texto);
    try {
      const r = await IA.preguntar(texto, (etq) => {
        const s = document.createElement('span');
        s.textContent = etq;
        acc.appendChild(s);
        Respuestas.accion(etq);
        $('chat').scrollTop = $('chat').scrollHeight;
      });
      b.classList.remove('pensando');
      b.querySelector('.puntos').remove();
      b.insertAdjacentHTML('beforeend', markdown(r.texto) + `<small class="modelo">VIVA IA · ${escapar(r.modelo)} · puede equivocarse: verifica en las fuentes citadas</small>`);
      if (typeof MateTexto !== 'undefined') MateTexto.dibujar(b);
      // Barra ⤢ 📋 🔊 en la burbuja y, si el usuario lo pidió, ventana grande.
      Respuestas.registrar({ pregunta: texto, html: markdown(r.texto), modelo: r.modelo, acciones: [...acc.children].map((s) => s.textContent) }, b);
    } catch (e) {
      b.classList.remove('pensando');
      b.querySelector('.puntos')?.remove();
      const msg = String(e.message || e);
      Respuestas.fallo(msg);
      b.insertAdjacentHTML('beforeend', `<p>No pude responder: <code>${escapar(msg.slice(0, 220))}</code></p><p>Revisa la clave en <b>⚙️ IA</b> o prueba otro proveedor.</p>`);
    } finally {
      ocupado = false;
      $('btnEnviar').disabled = false;
      $('chat').scrollTop = $('chat').scrollHeight;
    }
  }

  /* ---------- Capas y filtros ---------- */
  async function capaClima(on) {
    Mapa.setCapa('clima', on);
    if (on && Datos.estado.clima) Mapa.marcadoresClima(Datos.estado.clima);
  }

  function sincronizarFiltros() {
    const F = Mapa.filtro;
    $('rngMag').value = F.magMin; $('outMag').textContent = Geo.fmtNum(F.magMin, 1);
    // 2100 = «sin límite»: el deslizador muestra el año actual; un año elegido (hasta 2050) se respeta.
    const hasta = F.anioHasta > 2050 ? new Date().getFullYear() : F.anioHasta;
    $('rngAnio').value = hasta; $('outAnio').textContent = hasta;
    indicadorSismos();
  }

  function indicadorSismos() {
    const n = Mapa.sismosFiltrados().length;
    $('indSismos').querySelector('b').textContent = n.toLocaleString('es-CO');
    notaFuturo();
  }

  /*
   * Años futuros del filtro (hasta 2050). Después del año actual NO hay registros:
   * los sismos no se pueden predecir. Lo que sí se puede decir es estadístico:
   * con la tasa media observada desde 1990, cuando el catálogo ya es completo
   * para M ≥ 4 (λ = sismos / años, con la misma
   * magnitud mínima y el mismo radio), el número esperado en t años es λ·t y la
   * probabilidad de al menos uno es 1 − e^(−λt) (modelo de Poisson: supone que
   * los sismos ocurren al azar y de forma independiente con tasa constante).
   */
  function notaFuturo() {
    const nota = $('notaFuturo'); if (!nota) return;
    const hoy = new Date(), anioHoy = hoy.getFullYear(), hasta = +$('rngAnio').value;
    const pct = ((anioHoy - 1970) / (2050 - 1970)) * 100;   // marca «hoy» en la escala
    $('marcaHoy').style.left = `${pct}%`;
    $('rngAnio').style.setProperty('--hoy', `${pct}%`);
    if (hasta <= anioHoy) { nota.hidden = true; return; }
    const F = Mapa.filtro;
    const catalogo = Datos.estado.sismos?.features || [];
    const desde = Date.UTC(1990, 0, 1);                                         // antes de 1990 el catálogo está incompleto
    const n = catalogo.filter((f) => f.properties.tiempo >= desde && f.properties.mag >= F.magMin && f.properties.dist_km <= F.radioKm).length;
    const anios = (hoy - new Date(desde)) / (365.25 * 864e5);                  // años de catálogo completo (≈ 37)
    const lambda = n / anios;                                                  // sismos por año
    const t = hasta - anioHoy;                                                 // de enero de ${anioHoy + 1} a diciembre de «hasta»
    const esperados = lambda * t, p = 1 - Math.exp(-esperados);
    const mag = Geo.fmtNum(F.magMin, 1);
    nota.hidden = false;
    nota.innerHTML = `🔮 <b>${anioHoy + 1}–${hasta}: aún no hay registros.</b> Los sismos no se pueden predecir.
      <span>Estadística: desde 1990 (catálogo completo) hubo ${n.toLocaleString('es-CO')} sismos M ≥ ${mag} a ${F.radioKm} km
      (≈ ${Geo.fmtNum(lambda, 1)} por año). Con esa tasa se esperarían <b>≈ ${Math.round(esperados).toLocaleString('es-CO')}</b> en ${t} ${t === 1 ? 'año' : 'años'};
      probabilidad de al menos uno: <b>${p > 0.995 ? '> 99' : Geo.fmtNum(p * 100, 0)} %</b>.</span>
      <small>Modelo de Poisson con tasa constante · catálogo USGS · no es un pronóstico.</small>`;
  }

  function conectar() {
    document.querySelectorAll('input[data-capa]').forEach((i) => i.addEventListener('change', () => {
      if (i.dataset.capa === 'clima') capaClima(i.checked);
      else Mapa.setCapa(i.dataset.capa, i.checked);
    }));
    $('chkRelieve').onchange = (e) => Mapa.relieve(e.target.checked);
    $('chkTooltips').checked = Mapa.tooltips();
    $('chkTooltips').onchange = (e) => { Mapa.tooltips(e.target.checked); App.toast(e.target.checked ? '💬 Tooltips activados' : '💬 Tooltips desactivados'); };
    document.querySelectorAll('#baseMapa button').forEach((b) => b.onclick = () => {
      Mapa.cambiarBase(b.dataset.base); // también marca el botón activo en todos los selectores
    });
    $('rngMag').oninput = (e) => { Mapa.filtro.magMin = +e.target.value; $('outMag').textContent = Geo.fmtNum(+e.target.value, 1); Mapa.aplicarFiltro(); indicadorSismos(); };
    $('rngAnio').oninput = (e) => { Mapa.filtro.anioDesde = 1970; Mapa.filtro.anioHasta = +e.target.value; $('outAnio').textContent = e.target.value; Mapa.aplicarFiltro(); indicadorSismos(); };
    $('btnPlay').onclick = () => {
      const corriendo = Mapa.reproducir((a) => { $('rngAnio').value = a; $('outAnio').textContent = a; indicadorSismos(); }, () => { $('btnPlay').textContent = '▶ Reproducir 1970 → hoy'; });
      $('btnPlay').textContent = corriendo ? '⏸ Detener' : '▶ Reproducir 1970 → hoy';
      if (corriendo) Mapa.volarA('Norte del Valle');
    };
    document.querySelectorAll('.pest').forEach((b) => b.onclick = () => pestana(b.dataset.pest));
    document.querySelectorAll('.modo').forEach((b) => b.onclick = () => {
      modoActual = b.dataset.modo;
      document.querySelectorAll('.modo').forEach((x) => x.classList.toggle('activo', x === b));
      sugerencias();
      // Educativo, Científico y Docente abren su espacio de trabajo; Ciudadano vuelve al mapa.
      if (modoActual === 'ciudadano') Modos.cerrar(); else Modos.abrir(modoActual);
      toast(`Modo ${b.textContent.trim()}: VIVA IA adapta sus respuestas.`);
    });
    document.querySelectorAll('.plegar').forEach((b) => b.onclick = () => $(b.dataset.plegar).classList.toggle('plegado'));
    $('formChat').onsubmit = (e) => { e.preventDefault(); const t = $('txtChat').value; $('txtChat').value = ''; preguntar(t); };
    $('txtChat').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('formChat').requestSubmit(); } });
    $('rngLabM').oninput = (e) => Paneles.labEnergia(+e.target.value);
    $('btnOndas').onclick = () => Paneles.ondas();
    $('btnTour').onclick = recorrido;
    $('btnInicio').onclick = inicio;

    // Configuración de la IA
    const dlg = $('dlgClave');
    $('btnClave').onclick = () => {
      const c = IA.config();
      $('selProv').value = c.proveedor || 'gemini';
      $('inpClave').value = c.clave || '';
      $('inpModelo').value = c.modelo || '';
      $('estadoClave').textContent = c.clave ? 'Hay una clave guardada en este navegador.' : '';
      dlg.showModal();
    };
    const leer = () => ({ proveedor: $('selProv').value, clave: $('inpClave').value.trim(), modelo: $('inpModelo').value.trim() });
    $('btnProbar').onclick = async () => {
      $('estadoClave').textContent = 'Probando…';
      try { $('estadoClave').textContent = `✅ ${await IA.probar(leer())}`; } catch (e) { $('estadoClave').textContent = `❌ ${e.message}`; }
    };
    $('formClave').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') return;
      IA.guardarConfig(leer());
      IA.reiniciarModelo();
      toast('Configuración de VIVA IA guardada en este navegador.');
    });
  }

  /* ---------- Recorrido cinematográfico ---------- */
  async function recorrido() {
    const m = Mapa.map;
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    toast('Colombia · donde se encuentran las placas de Nazca, Caribe y Suramérica', 4000);
    m.flyTo({ center: [-74.5, 4.6], zoom: 5.3, pitch: 20, bearing: 0, duration: 2500 });
    await esperar(3200);
    toast('El norte del Valle: entre la cordillera Occidental y la Central', 4000);
    m.flyTo({ center: [-75.95, 4.62], zoom: 8.7, pitch: 60, bearing: -25, duration: 5000, essential: true });
    await esperar(5600);
    toast('470 sismos M≥4 registrados por el USGS a menos de 200 km desde 1970', 4200);
    Mapa.setCapa('energia', true);
    m.easeTo({ bearing: 20, duration: 5000 });
    await esperar(5200);
    Mapa.setCapa('energia', false);
    toast('Cartago: 8 comunas y 213 barrios con cartografía oficial', 4000);
    m.flyTo({ center: [-75.915, 4.748], zoom: 12.8, pitch: 58, bearing: -15, duration: 5000 });
  }

  /* ---------- Fichas (delegadas) ---------- */
  const fichaSismo = (f) => Paneles.fichaSismo(f);
  const fichaComuna = (n) => Paneles.fichaComuna(n);
  const fichaMunicipio = (f) => Paneles.fichaMunicipio(f);
  const fichaInstitucion = (f) => Paneles.fichaInstitucion(f);

  /* ---------- Arranque ---------- */
  async function iniciar() {
    Paneles.temaCharts();
    conectar();
    if (innerWidth < 900) $('panelCapas').classList.add('plegado');
    sugerencias();
    burbuja('ia', `<p>¡Hola! Soy <b>VIVA IA</b>, tu asistente científico y territorial. Puedo <b>mover el mapa</b>, mostrarte sismos reales, explicarte El Niño, el clima y el río, y proponerte retos.</p><p>Prueba una de las sugerencias o escríbeme. Elige arriba si eres ciudadano, estudiante, científico o docente.</p>`);
    let E;
    try {
      E = await Datos.cargarLocales();
    } catch (e) {
      toast(`No se pudieron cargar los datos: ${e.message}. Abre la app con un servidor local.`, 9000);
      return;
    }
    Avisos.conectar();
    Respuestas.conectar();
    Mapa.crear(async () => {
      Mapa.agregarCapas(E);
      Evacuacion.conectar();
      Perfil.conectar();
      Tarjetas.conectar();
      Mensajero.conectar();
      Ciencia.conectar();
      indicadorSismos();
      Paneles.enso(); Paneles.sismosPorAnio(); Paneles.labEnergia(6);
      const u = Datos.oniActual();
      $('indEnso').querySelector('b').innerHTML = `<span style="color:${u.color}">${u.oni > 0 ? '+' : ''}${Geo.fmtNum(u.oni, 2)}</span>`;
      $('indEnso').querySelector('small').textContent = `ONI ${u.temporada} ${u.anio} · ${u.fase} ${u.intensidad}`;
      setTimeout(() => Mapa.map.flyTo({ ...VISTA_INICIAL, duration: 4500 }), 600);

      Datos.sismosEnVivo().then((n) => { if (n) { Mapa.map.getSource('sismos').setData(E.sismos); indicadorSismos(); toast(`USGS en vivo: ${n} sismo(s) nuevo(s) desde la descarga.`); } }).catch(() => {});
      Datos.clima().then((c) => {
        Paneles.clima('Cartago');
        Ciencia.actualizarDatos(); Modos.datosActualizados();
        const k = c.Cartago;
        if (k) {
          const i = k.daily.time.indexOf(Datos.hoyISO());
          $('indClima').querySelector('b').textContent = `${Geo.fmtNum(k.current.temperature_2m, 0)} °C`;
          $('indClima').querySelector('small').textContent = `Cartago ahora · lluvia hoy ${i >= 0 ? k.daily.precipitation_probability_max[i] : '—'}% · UV ${k.current.uv_index ?? '—'}`;
        }
      }).catch(() => { $('indClima').querySelector('small').textContent = 'Open-Meteo sin conexión'; });
      Datos.rio().then((r) => {
        Paneles.rio();
        Ciencia.actualizarDatos(); Modos.datosActualizados();
        const i = r.daily.time.indexOf(Datos.hoyISO());
        $('indRio').querySelector('b').textContent = `${Geo.fmtNum(r.daily.river_discharge[i >= 0 ? i : 0], 0)} m³/s`;
        $('indRio').querySelector('small').textContent = 'río principal cerca de Cartago · GloFAS';
      }).catch(() => { $('indRio').querySelector('small').textContent = 'GloFAS sin conexión'; });
    });
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  return { toast, pestana, pestanaTemporal, preguntar, capaClima, sincronizarFiltros, fichaSismo, fichaComuna, fichaMunicipio, fichaInstitucion, modo: () => modoActual };
})();
