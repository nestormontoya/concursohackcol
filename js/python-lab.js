/* =====================================================================
 * Cartago Viva 360 IA — Laboratorio Python (Pyodide bajo demanda)
 * ---------------------------------------------------------------------
 * API (contrato §3):
 *   PythonLab.celda(contenedor, {
 *     titulo, codigo, paquetes: ['numpy', 'matplotlib', …],
 *     datos: { … },        // llega a Python como dict global `datos`
 *     alto: 260,           // alto del editor en px
 *     // opcionales: tiempoMax (s, 120; 0 = sin límite), soloLectura,
 *     //             alTerminar(resultado), ayuda (texto bajo el título)
 *   }) -> { el, ejecutar(), codigo (get/set), setDatos(d), restablecer(), limpiar(), destruir() }
 *   PythonLab.cargado() -> boolean           (¿motor Pyodide listo?)
 *   PythonLab.cargar(paquetes, {alProgreso}) -> Promise
 *   Extras: PythonLab.ejecutar(codigo, {datos, paquetes, tiempoMax}) -> Promise<resultado>,
 *           PythonLab.detener(), PythonLab.estimar(paquetes), PythonLab.estado(),
 *           PythonLab._puras (lógica sin DOM, probada en Node).
 *
 * Pyodide NO se descarga al abrir la app: solo la primera vez que se pulsa
 * «▶ Ejecutar», tras un aviso con el tamaño aproximado. Una sola instancia
 * compartida, preferiblemente en un Web Worker (no congela la interfaz y se
 * puede detener); si el navegador no permite el worker, corre en el hilo
 * principal con el mismo núcleo.
 * ===================================================================== */
const PythonLab = (() => {
  'use strict';

  const VERSION = '0.26.4';
  const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`;
  const SCRIPT_URL = INDEX_URL + 'pyodide.js';

  /* ---------- Tamaños de descarga (MB, transferencia real medida en jsDelivr, v0.26.4) ----------
   * Motor = pyodide.js + pyodide.asm.js + pyodide.asm.wasm + python_stdlib.zip + pyodide-lock.json (brotli).
   * Dependencias tomadas de pyodide-lock.json de esa versión. */
  const MB_MOTOR = 5.57;
  const PAQ = {
    numpy: [2.46, []],
    scipy: [10.40, ['numpy', 'openblas']],
    openblas: [1.49, []],
    pandas: [4.10, ['numpy', 'python-dateutil', 'pytz']],
    'python-dateutil': [0.23, ['six']],
    six: [0.01, []],
    pytz: [0.19, []],
    matplotlib: [5.06, ['cycler', 'fonttools', 'kiwisolver', 'numpy', 'packaging', 'pillow', 'pyparsing', 'python-dateutil', 'pytz', 'matplotlib-pyodide']],
    cycler: [0.01, ['six']],
    fonttools: [0.93, []],
    kiwisolver: [0.03, []],
    packaging: [0.05, []],
    pillow: [0.94, []],
    pyparsing: [0.10, []],
    'matplotlib-pyodide': [0.02, []],
    sympy: [3.35, ['mpmath']],
    mpmath: [0.39, []],
  };
  const MB_DESCONOCIDO = 1.0; // paquete fuera de la tabla: estimación prudente

  const normalizar = (n) => String(n || '').trim().toLowerCase().replace(/_/g, '-');

  /** Cierre transitivo de dependencias (sin duplicados), en orden de aparición. */
  function cierreDependencias(nombres) {
    const vistos = [];
    const visitar = (n) => {
      const k = normalizar(n);
      if (!k || vistos.includes(k)) return;
      vistos.push(k);
      (PAQ[k] ? PAQ[k][1] : []).forEach(visitar);
    };
    (nombres || []).forEach(visitar);
    return vistos;
  }

  /**
   * Estima la descarga para cargar `paquetes`, descontando lo ya cargado.
   * Devuelve { total, motor, paquetes: [{nombre, mb}] } con mb = paquete + sus dependencias nuevas.
   */
  function estimarDescarga(paquetes, yaCargados = [], incluirMotor = true) {
    const tiene = new Set((yaCargados || []).map(normalizar));
    const lista = [];
    let total = incluirMotor ? MB_MOTOR : 0;
    for (const p of (paquetes || []).map(normalizar)) {
      if (!p || tiene.has(p)) continue;
      let mb = 0;
      for (const d of cierreDependencias([p])) {
        if (tiene.has(d)) continue;
        tiene.add(d);
        mb += PAQ[d] ? PAQ[d][0] : MB_DESCONOCIDO;
      }
      mb = Math.round(mb * 100) / 100;
      lista.push({ nombre: p, mb });
      total += mb;
    }
    return { total: Math.round(total * 100) / 100, motor: incluirMotor ? MB_MOTOR : 0, paquetes: lista };
  }

  const formatearMB = (mb) => (mb < 0.1 ? '<0,1' : (Math.round(mb * 10) / 10).toFixed(1).replace('.', ',')) + ' MB';
  const formatearSeg = (s) => (s < 10 ? s.toFixed(2) : s.toFixed(1)).replace('.', ',') + ' s';

  /** Lista legible: «a, b y c». */
  const enumerar = (xs) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]);

  /* ---------- Código Python del envoltorio (se ejecuta una vez al iniciar el motor) ----------
   * El código del estudiante NUNCA se incrusta aquí: se pasa como argumento a _cv_ejecutar,
   * que lo corre con eval_code_async(filename='<celda>') para que el traceback señale
   * las líneas tal como se ven en el editor. */
  const PRELUDIO = String.raw`
import sys, os, io, json, base64, time, traceback, linecache, warnings, importlib.util
os.environ['MPLBACKEND'] = 'Agg'

_CV_COLORES = ['#2dd4bf', '#a78bfa', '#fbbf24', '#f472b6', '#38bdf8', '#fb923c', '#a3e635', '#ef4444']
_CV_LIMITE_TEXTO = 200000
_CV_LIMITE_FIGURAS = 24

def _cv_rc():
    from cycler import cycler
    return {
        'figure.facecolor': '#0f1c28', 'figure.edgecolor': '#0f1c28',
        'savefig.facecolor': '#0f1c28', 'savefig.edgecolor': '#0f1c28',
        'axes.facecolor': '#0b1620', 'axes.edgecolor': '#475569',
        'axes.labelcolor': '#e2e8f0', 'axes.titlecolor': '#f1f5f9',
        'axes.titleweight': 'bold', 'axes.titlesize': 13, 'axes.labelsize': 11,
        'axes.grid': True, 'axes.axisbelow': True,
        'axes.spines.top': False, 'axes.spines.right': False,
        'axes.prop_cycle': cycler(color=_CV_COLORES),
        'grid.color': '#334155', 'grid.alpha': 0.6, 'grid.linewidth': 0.6,
        'xtick.color': '#94a3b8', 'ytick.color': '#94a3b8',
        'xtick.labelcolor': '#cbd5e1', 'ytick.labelcolor': '#cbd5e1',
        'text.color': '#e2e8f0',
        'legend.facecolor': '#111f2c', 'legend.edgecolor': '#334155', 'legend.framealpha': 0.92,
        'lines.linewidth': 2.0, 'lines.markersize': 6,
        'patch.edgecolor': '#0b1620',
        'figure.figsize': (7.2, 4.2), 'figure.dpi': 100, 'savefig.dpi': 120,
        'font.size': 11, 'image.cmap': 'viridis',
    }

class _CVEscritor(io.TextIOBase):
    """Escribe en una lista compartida de eventos: conserva el orden entre stdout y stderr."""
    def __init__(self, tipo, salida, cuenta):
        self.tipo, self.salida, self.cuenta = tipo, salida, cuenta
    def writable(self):
        return True
    @property
    def encoding(self):
        return 'utf-8'
    def write(self, s):
        if not isinstance(s, str):
            s = str(s)
        if not s:
            return 0
        n = len(s)
        if self.cuenta['n'] >= _CV_LIMITE_TEXTO:
            if not self.cuenta.get('cortado'):
                self.cuenta['cortado'] = True
                self.salida.append({'tipo': 'err', 'texto': '\n… (salida truncada: demasiado texto)\n'})
            return n
        s = s[: _CV_LIMITE_TEXTO - self.cuenta['n']]
        self.cuenta['n'] += len(s)
        if self.salida and self.salida[-1]['tipo'] == self.tipo:
            self.salida[-1]['texto'] += s
        else:
            self.salida.append({'tipo': self.tipo, 'texto': s})
        return n
    def flush(self):
        pass

def _cv_input(*args, **kwargs):
    raise RuntimeError('input() no está disponible en el laboratorio: escribe los valores en variables o usa el diccionario datos.')

def _cv_capturar(salida):
    """Convierte cada figura abierta de matplotlib en PNG (base64) y la cierra."""
    plt = sys.modules.get('matplotlib.pyplot')
    if plt is None:
        return
    for num in plt.get_fignums():
        if sum(1 for e in salida if e['tipo'] == 'fig') >= _CV_LIMITE_FIGURAS:
            salida.append({'tipo': 'err', 'texto': 'Hay demasiadas figuras: solo se muestran las primeras %d.\n' % _CV_LIMITE_FIGURAS})
            break
        fig = plt.figure(num)
        buf = io.BytesIO()
        try:
            fig.savefig(buf, format='png', bbox_inches='tight', facecolor=fig.get_facecolor())
            salida.append({'tipo': 'fig', 'png': base64.b64encode(buf.getvalue()).decode('ascii')})
        except Exception as e:
            salida.append({'tipo': 'err', 'texto': 'No se pudo dibujar la figura %s: %s\n' % (num, e)})
    plt.close('all')

def _cv_quiere_mpl(codigo):
    if 'matplotlib' in sys.modules:
        return True
    if importlib.util.find_spec('matplotlib') is None:
        return False
    return any(p in codigo for p in ('matplotlib', 'pylab', '.plot(', '.hist(', '.plot.', '.boxplot(', '.scatter('))

def _cv_preparar_mpl(salida):
    import matplotlib
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        if matplotlib.get_backend().lower() != 'agg':
            matplotlib.use('Agg', force=True)
        matplotlib.rcdefaults()
        matplotlib.rcParams.update(_cv_rc())
    import matplotlib.pyplot as plt
    plt.close('all')
    def _cv_show(*args, **kwargs):
        _cv_capturar(salida)
    plt.show = _cv_show

def _cv_es_sympy(v):
    sp = sys.modules.get('sympy')
    if sp is None:
        return False
    tipos = (sp.Basic, sp.MatrixBase)
    if isinstance(v, tipos):
        return True
    if isinstance(v, (list, tuple, set, frozenset)):
        return len(v) > 0 and any(isinstance(x, tipos) for x in v)
    if isinstance(v, dict):
        return len(v) > 0 and any(isinstance(x, tipos) for x in list(v.keys()) + list(v.values()))
    return False

def _cv_es_mpl(v):
    m = type(v).__module__ or ''
    if m.startswith('matplotlib'):
        return True
    if isinstance(v, (list, tuple)) and v:
        return (type(v[0]).__module__ or '').startswith('matplotlib')
    return False

def _cv_celda_tabla(x):
    if isinstance(x, float):
        return '%.6g' % x
    return str(x)

def _cv_tabla(v, pd):
    df = v.to_frame() if isinstance(v, pd.Series) else v
    filas, cols = df.shape
    parte = df.iloc[:30, :20]
    return {
        'columnas': [str(c) for c in parte.columns],
        'indice': [str(i) for i in parte.index],
        'filas': [[_cv_celda_tabla(x) for x in fila] for fila in parte.itertuples(index=False, name=None)],
        'forma': [int(filas), int(cols)],
    }

def _cv_formatear(v, res):
    if v is None or _cv_es_mpl(v):
        return
    try:
        if _cv_es_sympy(v):
            res['latex'] = sys.modules['sympy'].latex(v)
    except Exception:
        pass
    pd = sys.modules.get('pandas')
    if pd is not None:
        try:
            if isinstance(v, (pd.DataFrame, pd.Series)):
                res['tabla'] = _cv_tabla(v, pd)
        except Exception:
            pass
    try:
        r = repr(v)
    except Exception:
        r = '<%s>' % type(v).__name__
    if len(r) > 20000:
        r = r[:20000] + ' …'
    res['texto'] = r

def _cv_traza(e):
    """Traceback sin los marcos internos de Pyodide: desde la primera línea de la celda."""
    if isinstance(e, SyntaxError) and (e.filename or '') == '<celda>':
        return ''.join(traceback.format_exception_only(type(e), e))
    marcos = traceback.extract_tb(e.__traceback__)
    i = next((k for k, f in enumerate(marcos) if f.filename == '<celda>'), None)
    marcos = marcos[i:] if i is not None else []
    txt = ''
    if marcos:
        txt = 'Traceback (most recent call last):\n' + ''.join(traceback.format_list(marcos))
    return txt + ''.join(traceback.format_exception_only(type(e), e))

async def _cv_ejecutar(codigo, datos=None):
    from pyodide.code import eval_code_async
    salida, cuenta = [], {'n': 0}
    res = {'ok': True, 'latex': None, 'tabla': None, 'texto': None}
    if datos is None:
        datos = {}
    ns = {'__name__': '__main__', 'datos': datos, 'input': _cv_input}
    linecache.cache['<celda>'] = (len(codigo), None, codigo.splitlines(True), '<celda>')
    viejos = sys.stdout, sys.stderr
    sys.stdout = _CVEscritor('out', salida, cuenta)
    sys.stderr = _CVEscritor('err', salida, cuenta)
    t0 = time.perf_counter()
    try:
        warnings.filterwarnings('ignore', message='.*(non-GUI backend|non-interactive).*')
        warnings.filterwarnings('ignore', message=r'\s*Pyarrow will become a required dependency')
        if _cv_quiere_mpl(codigo):
            _cv_preparar_mpl(salida)
        valor = await eval_code_async(codigo, globals=ns, return_mode='last_expr',
                                      quiet_trailing_semicolon=True, filename='<celda>')
        _cv_formatear(valor, res)
    except BaseException as e:
        res['ok'] = False
        sys.stderr.write(_cv_traza(e))
    finally:
        try:
            sys.stdout.flush()
        except Exception:
            pass
        sys.stdout, sys.stderr = viejos
    try:
        _cv_capturar(salida)
    except Exception as e:
        salida.append({'tipo': 'err', 'texto': 'Error al capturar figuras: %s\n' % e})
    res['salida'] = salida
    res['tiempo'] = time.perf_counter() - t0
    res['python'] = sys.version.split()[0]
    return json.dumps(res)
`;

  /* ---------- Núcleo (sin DOM; se usa igual en el Worker, en el hilo principal y en Node) ----------
   * Debe ser autocontenido: se serializa con toString() dentro del Worker. */
  function fabricaNucleo() {
    let py = null;
    const sinRuido = { messageCallback() {}, errorCallback() {} };
    return {
      listo: () => !!py,
      cargados: () => (py ? Object.keys(py.loadedPackages || {}) : []),
      async iniciar(cargarPyodide, indexURL, preludio) {
        if (py) return { python: true };
        const op = { stdout: () => {}, stderr: () => {} };
        if (indexURL) op.indexURL = indexURL;
        const p = await cargarPyodide(op);
        await p.runPythonAsync(preludio);
        py = p;
        return { python: true };
      },
      async paquete(nombre) {
        const errores = [];
        await py.loadPackage(nombre, { messageCallback() {}, errorCallback: (m) => errores.push(String(m)) });
        const cargados = Object.keys(py.loadedPackages || {});
        const norm = (x) => String(x).toLowerCase().replace(/_/g, '-');
        if (!cargados.some((k) => norm(k) === norm(nombre))) throw new Error(errores.join(' ') || 'No se pudo cargar el paquete ' + nombre);
        return { cargados };
      },
      async ejecutar(codigo, datos) {
        try { await py.loadPackagesFromImports(codigo, sinRuido); } catch (e) { /* lo reportará el import */ }
        const d = datos == null ? null : py.toPy(datos);
        const f = py.globals.get('_cv_ejecutar');
        try {
          const r = JSON.parse(await f(codigo, d));
          r.cargados = Object.keys(py.loadedPackages || {});
          return r;
        } finally {
          f.destroy();
          if (d && typeof d.destroy === 'function') d.destroy();
        }
      },
    };
  }

  /** Cuerpo del Worker (también autocontenido). */
  function cuerpoWorker() {
    /* global fabricaNucleo, importScripts, loadPyodide */
    const nucleo = fabricaNucleo();
    self.onmessage = async (ev) => {
      const m = ev.data || {};
      try {
        let r;
        if (m.tipo === 'iniciar') {
          try { importScripts(m.url); } catch (e) { throw new Error('RED: no se pudo descargar pyodide.js (' + (e && e.message || e) + ')'); }
          r = await nucleo.iniciar(self.loadPyodide, m.indexURL, m.preludio);
        } else if (m.tipo === 'paquete') {
          r = await nucleo.paquete(m.nombre);
        } else if (m.tipo === 'ejecutar') {
          r = await nucleo.ejecutar(m.codigo, m.datos);
        }
        self.postMessage({ id: m.id, ok: true, r });
      } catch (e) {
        self.postMessage({ id: m.id, ok: false, error: String((e && e.message) || e) });
      }
    };
    self.postMessage({ tipo: 'hola' });
  }

  const fuenteWorker = () => `const fabricaNucleo = ${fabricaNucleo.toString()};\n(${cuerpoWorker.toString()})();\n`;

  /* ---------- Resaltado de sintaxis (puro) ---------- */
  const KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' '));
  const BI = new Set('print len range enumerate zip map filter sum min max abs round sorted reversed list dict set tuple str int float bool complex type isinstance hasattr getattr setattr open iter next any all divmod pow repr format input super object property staticmethod classmethod Exception ValueError TypeError KeyError IndexError ZeroDivisionError RuntimeError'.split(' '));
  const RE_TOK = /(#[^\n]*)|([rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?))|(\b0[xXoObB][\da-fA-F_]+\b|(?:\b\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?[jJ]?\b)|(@[A-Za-z_][\w.]*)|([A-Za-z_]\w*)/g;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function resaltar(src) {
    let out = '', ult = 0, previa = '';
    RE_TOK.lastIndex = 0;
    let m;
    while ((m = RE_TOK.exec(src))) {
      if (m[0] === '') { RE_TOK.lastIndex++; continue; }
      out += esc(src.slice(ult, m.index));
      const t = m[0];
      let c = '';
      if (m[1]) c = 'com';
      else if (m[2]) c = 'cad';
      else if (m[3]) c = 'num';
      else if (m[4]) c = 'dec';
      else if (m[5]) {
        if (previa === 'def' || previa === 'class') c = 'fn';
        else if (t === 'True' || t === 'False' || t === 'None') c = 'cte';
        else if (KW.has(t)) c = 'kw';
        else if (BI.has(t)) c = 'bi';
        else if (t === 'self' || t === 'datos') c = 'esp';
        previa = t;
      }
      if (!m[5]) previa = '';
      out += c ? `<span class="py-t-${c}">${esc(t)}</span>` : esc(t);
      ult = m.index + t.length;
    }
    return out + esc(src.slice(ult));
  }

  /** Sangría automática tras Enter: conserva la de la línea y suma 4 espacios si termina en «:». */
  function sangriaNueva(lineaAntes) {
    const base = (lineaAntes.match(/^[ \t]*/) || [''])[0];
    const sinCom = lineaAntes.replace(/#.*$/, '').trimEnd();
    return sinCom.endsWith(':') ? base + '    ' : base;
  }

  /** Quita hasta 4 espacios (o una tabulación) al inicio de cada línea. */
  function desindentar(bloque) {
    return bloque.split('\n').map((l) => l.replace(/^( {1,4}|\t)/, '')).join('\n');
  }
  const indentar = (bloque) => bloque.split('\n').map((l) => '    ' + l).join('\n');

  /* =====================================================================
   * Motor compartido (navegador)
   * ===================================================================== */
  const est = {
    modo: null,          // 'worker' | 'principal'
    worker: null,
    nucleoLocal: null,
    listo: false,
    cargados: new Set(),
    iniciando: null,     // promesa de inicio en curso
    pendientes: new Map(),
    sigId: 1,
    aceptado: false,     // el usuario ya aceptó la descarga en esta sesión
    cola: Promise.resolve(),
    ocupado: false,
  };

  function enCola(fn) {
    const p = est.cola.then(fn, fn);
    est.cola = p.catch(() => {});
    return p;
  }

  function errorDetenido() { const e = new Error('Ejecución detenida.'); e.detenido = true; return e; }

  function llamarWorker(tipo, datos = {}) {
    return new Promise((resolve, reject) => {
      const id = est.sigId++;
      est.pendientes.set(id, { resolve, reject });
      try { est.worker.postMessage({ id, tipo, ...datos }); } catch (e) { est.pendientes.delete(id); reject(e); }
    });
  }

  function crearWorker() {
    return new Promise((resolve) => {
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return resolve(null);
      let w, url, hecho = false;
      const fin = (ok) => {
        if (hecho) return; hecho = true;
        clearTimeout(t);
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (!ok && w) { try { w.terminate(); } catch (e) { /* nada */ } }
        resolve(ok ? w : null);
      };
      try {
        url = URL.createObjectURL(new Blob([fuenteWorker()], { type: 'text/javascript' }));
        w = new Worker(url);
      } catch (e) { return resolve(null); }
      const t = setTimeout(() => fin(false), 5000);
      w.onerror = (ev) => {
        ev.preventDefault?.();
        if (!hecho) { fin(false); return; }
        // Fallo inesperado del worker ya en uso: rechaza lo pendiente y recrea el motor la próxima vez.
        const e = new Error('El motor de Python se cerró inesperadamente' + (ev.message ? ': ' + ev.message : ''));
        for (const p of est.pendientes.values()) p.reject(e);
        est.pendientes.clear();
        if (est.worker === w) reiniciarMotor();
      };
      w.onmessage = (ev) => {
        const m = ev.data || {};
        if (m.tipo === 'hola') { fin(true); return; }
        const p = est.pendientes.get(m.id);
        if (!p) return;
        est.pendientes.delete(m.id);
        if (m.ok) p.resolve(m.r); else p.reject(new Error(m.error));
      };
    });
  }

  function inyectarScript() {
    return new Promise((resolve, reject) => {
      if (typeof window !== 'undefined' && typeof window.loadPyodide === 'function') return resolve();
      const s = document.createElement('script');
      s.src = SCRIPT_URL; s.async = true; s.crossOrigin = 'anonymous'; s.dataset.pyodide = '1';
      const t = setTimeout(() => { s.remove(); reject(new Error('RED: tiempo de espera agotado al descargar pyodide.js')); }, 180000);
      s.onload = () => { clearTimeout(t); resolve(); };
      s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error('RED: no se pudo descargar pyodide.js')); };
      document.head.appendChild(s);
    });
  }

  /** Llama al núcleo, en el worker o en el hilo principal. */
  function llamar(tipo, datos) {
    if (est.modo === 'worker') return llamarWorker(tipo, datos);
    const n = est.nucleoLocal;
    if (tipo === 'paquete') return n.paquete(datos.nombre);
    if (tipo === 'ejecutar') return n.ejecutar(datos.codigo, datos.datos);
    return Promise.reject(new Error('Operación desconocida ' + tipo));
  }

  async function iniciarMotor() {
    if (est.listo) return;
    if (est.iniciando) return est.iniciando;
    est.iniciando = (async () => {
      const w = await crearWorker();
      if (w) {
        est.modo = 'worker'; est.worker = w;
        await llamarWorker('iniciar', { url: SCRIPT_URL, indexURL: INDEX_URL, preludio: PRELUDIO });
      } else {
        est.modo = 'principal';
        await inyectarScript();
        est.nucleoLocal = est.nucleoLocal || fabricaNucleo();
        await est.nucleoLocal.iniciar(window.loadPyodide, INDEX_URL, PRELUDIO);
      }
      est.listo = true;
    })();
    try { await est.iniciando; } catch (e) { reiniciarMotor(); throw e; } finally { est.iniciando = null; }
  }

  /** Destruye el motor (Detener o fallo): la próxima ejecución lo recrea (el navegador ya tiene los archivos en caché). */
  function reiniciarMotor() {
    if (est.worker) { try { est.worker.terminate(); } catch (e) { /* nada */ } }
    for (const p of est.pendientes.values()) p.reject(errorDetenido());
    est.pendientes.clear();
    est.worker = null; est.listo = false; est.cargados.clear(); est.iniciando = null;
    if (est.modo === 'principal' && est.nucleoLocal && !est.nucleoLocal.listo()) est.nucleoLocal = null;
    if (est.modo === 'worker') est.modo = null;
  }

  /**
   * Carga el motor y los paquetes que falten, informando etapas a `alProgreso({etapas, actual, fraccion, texto})`.
   */
  async function cargarInterno(paquetes, alProgreso) {
    const pedidos = [...new Set((paquetes || []).map(normalizar).filter(Boolean))];
    const faltan = pedidos.filter((p) => !est.cargados.has(p));
    const plan = estimarDescarga(faltan, [...est.cargados], !est.listo);
    const etapas = [];
    if (!est.listo) etapas.push({ clave: '__motor', nombre: 'Motor Python (Pyodide ' + VERSION + ')', mb: plan.motor });
    plan.paquetes.forEach((p) => etapas.push({ clave: p.nombre, nombre: p.nombre, mb: Math.max(p.mb, 0.01) }));
    const total = etapas.reduce((a, e) => a + e.mb, 0) || 1;
    let hecho = 0;
    const avisar = (i, txt) => alProgreso && alProgreso({
      etapas, actual: i, fraccion: Math.min(1, hecho / total), texto: txt, totalMB: plan.total,
    });
    for (let i = 0; i < etapas.length; i++) {
      const e = etapas[i];
      if (e.clave === '__motor') {
        avisar(i, `Descargando el motor de Python (≈${formatearMB(e.mb)})…`);
        await iniciarMotor();
      } else {
        const k = etapas.slice(0, i + 1).filter((x) => x.clave !== '__motor').length;
        avisar(i, `Descargando ${e.nombre} (≈${formatearMB(e.mb)})… paquete ${k} de ${plan.paquetes.length}`);
        const r = await llamar('paquete', { nombre: e.clave });
        (r && r.cargados || [e.clave]).forEach((k) => est.cargados.add(normalizar(k)));
      }
      hecho += e.mb;
      avisar(i + 1, i + 1 < etapas.length ? 'Listo: ' + e.nombre : 'Python listo');
    }
    if (!etapas.length && !est.listo) await iniciarMotor();
  }

  async function ejecutarInterno(codigo, op = {}) {
    await cargarInterno(op.paquetes || [], op.alProgreso);
    op.alEjecutar && op.alEjecutar();
    let datos = op.datos == null ? null : op.datos;
    if (est.modo === 'worker' && datos != null) {
      try { datos = JSON.parse(JSON.stringify(datos)); } catch (e) { datos = null; }
    }
    const limite = op.tiempoMax == null ? 120 : Number(op.tiempoMax);
    let reloj = null;
    const corrida = llamar('ejecutar', { codigo: String(codigo || ''), datos });
    const conLimite = est.modo === 'worker' && limite > 0
      ? Promise.race([corrida, new Promise((_, rej) => { reloj = setTimeout(() => {
        // Primero se rechaza con el motivo «tiempo» (gana la carrera) y luego se destruye el motor.
        const e = errorDetenido(); e.message = `Se superó el tiempo máximo (${limite} s) y se detuvo Python.`; e.tiempo = true; rej(e);
        reiniciarMotor();
      }, limite * 1000); })])
      : corrida;
    try {
      const r = await conLimite;
      (r.cargados || []).forEach((k) => est.cargados.add(normalizar(k)));
      return r;
    } finally { clearTimeout(reloj); }
  }

  /* =====================================================================
   * Interfaz: celda
   * ===================================================================== */
  let contadorCeldas = 0;
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  // Deja que el navegador pinte «Ejecutando…» antes de empezar (con respaldo si la pestaña está oculta).
  const pintar = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });

  function dibujarLatex(div, latex) {
    if (typeof Modos !== 'undefined' && Modos && typeof Modos.tex === 'function' && typeof renderMathInElement === 'function') {
      div.textContent = '$$' + latex + '$$';
      Modos.tex(div);
    } else if (typeof katex !== 'undefined' && katex.render) {
      try { katex.render(latex, div, { displayMode: true, throwOnError: false }); } catch (e) { div.textContent = latex; }
    } else if (typeof Modos !== 'undefined' && Modos && typeof Modos.tex === 'function') {
      div.textContent = '$$' + latex + '$$';
      Modos.tex(div); // Modos reintenta cuando KaTeX termina de cargar (defer)
    } else {
      div.textContent = latex;
    }
  }

  function celda(contenedor, opciones = {}) {
    if (typeof contenedor === 'string') contenedor = document.querySelector(contenedor);
    if (!contenedor) throw new Error('PythonLab.celda: contenedor no encontrado');
    const op = { titulo: 'Laboratorio Python', codigo: '', paquetes: [], datos: null, alto: 260, tiempoMax: 120, soloLectura: false, ...opciones };
    const n = ++contadorCeldas;
    const original = String(op.codigo || '').replace(/\r\n?/g, '\n');
    let datos = op.datos;
    let corriendo = false, salirConTab = false, confirmarReset = null, ultimoNumLineas = 0, rafResalte = 0;

    const raiz = h('section', 'py-celda');
    raiz.setAttribute('aria-label', 'Celda de Python: ' + op.titulo);

    // Cabecera
    const cab = h('header', 'py-cab');
    const logo = h('span', 'py-logo', 'Py'); logo.setAttribute('aria-hidden', 'true');
    const tit = h('div', 'py-tit');
    const h4 = h('h4', 'py-titulo', op.titulo);
    tit.appendChild(h4);
    if (op.ayuda) tit.appendChild(h('p', 'py-sub', op.ayuda));
    const chips = h('div', 'py-chips');
    (op.paquetes || []).forEach((p) => chips.appendChild(h('span', 'py-chip', p)));
    const estado = h('span', 'py-estado');
    estado.setAttribute('role', 'status'); estado.setAttribute('aria-live', 'polite');
    cab.append(logo, tit, chips, estado);

    // Editor
    const editor = h('div', 'py-editor');
    editor.style.height = (Number(op.alto) || 260) + 'px';
    const canal = h('pre', 'py-canal'); canal.setAttribute('aria-hidden', 'true');
    const area = h('div', 'py-area');
    const capa = h('pre', 'py-capa'); capa.setAttribute('aria-hidden', 'true');
    const codeCapa = h('code'); capa.appendChild(codeCapa);
    const ta = h('textarea', 'py-texto');
    ta.value = original;
    ta.spellcheck = false; ta.wrap = 'off';
    ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('autocorrect', 'off');
    ta.setAttribute('aria-label', 'Editor de código Python: ' + op.titulo);
    const idAyuda = 'py-ayuda-' + n;
    ta.setAttribute('aria-describedby', idAyuda);
    if (op.soloLectura) ta.readOnly = true;
    area.append(capa, ta);
    editor.append(canal, area);

    // Barra de botones
    const barra = h('div', 'py-barra');
    const bEjec = h('button', 'py-btn py-ejecutar'); bEjec.type = 'button';
    bEjec.innerHTML = '<span aria-hidden="true">▶</span> Ejecutar';
    bEjec.title = 'Ejecutar el código (Ctrl+Enter)';
    const bDet = h('button', 'py-btn py-detener'); bDet.type = 'button'; bDet.hidden = true;
    bDet.innerHTML = '<span aria-hidden="true">■</span> Detener';
    bDet.title = 'Detener Python (se reinicia el motor)';
    const bReset = h('button', 'py-btn py-sec'); bReset.type = 'button';
    bReset.innerHTML = '<span aria-hidden="true">↺</span> Restablecer código';
    const bCopiar = h('button', 'py-btn py-sec'); bCopiar.type = 'button';
    bCopiar.innerHTML = '<span aria-hidden="true">⧉</span> Copiar';
    bCopiar.title = 'Copiar el código al portapapeles';
    const ayuda = h('span', 'py-ayuda', 'Ctrl+Enter ejecuta · Tab sangra 4 espacios · Esc y luego Tab sale del editor');
    ayuda.id = idAyuda;
    barra.append(bEjec, bDet, bReset, bCopiar, ayuda);

    // Aviso de descarga, progreso y salida
    const aviso = h('div', 'py-aviso'); aviso.hidden = true; aviso.setAttribute('role', 'dialog'); aviso.setAttribute('aria-label', 'Aviso de descarga de Python');
    const prog = h('div', 'py-progreso'); prog.hidden = true;
    const progTxt = h('div', 'py-prog-txt'); progTxt.setAttribute('aria-live', 'polite');
    const progBarra = h('div', 'py-prog-barra'); progBarra.setAttribute('role', 'progressbar');
    progBarra.setAttribute('aria-valuemin', '0'); progBarra.setAttribute('aria-valuemax', '100'); progBarra.setAttribute('aria-label', 'Progreso de la descarga de Python');
    const progRelleno = h('i'); progBarra.appendChild(progRelleno);
    const progEtapas = h('ol', 'py-etapas');
    prog.append(progTxt, progBarra, progEtapas);

    const salida = h('div', 'py-salida'); salida.hidden = true;
    const salCab = h('div', 'py-salida-cab');
    const salTit = h('span', 'py-salida-tit', 'Salida');
    const salTiempo = h('span', 'py-tiempo');
    const bLimpiar = h('button', 'py-mini', 'Limpiar'); bLimpiar.type = 'button'; bLimpiar.title = 'Borrar la salida';
    salCab.append(salTit, salTiempo, bLimpiar);
    const salCuerpo = h('div', 'py-salida-cuerpo'); salCuerpo.setAttribute('aria-live', 'polite');
    salida.append(salCab, salCuerpo);

    raiz.append(cab, editor, barra, aviso, prog, salida);
    contenedor.appendChild(raiz);

    /* ----- Editor: resaltado, numeración, desplazamiento ----- */
    function actualizarEditor() {
      cancelAnimationFrame(rafResalte);
      rafResalte = requestAnimationFrame(() => {
        const v = ta.value;
        codeCapa.innerHTML = resaltar(v) + '\n ';
        const nl = v.split('\n').length;
        if (nl !== ultimoNumLineas) {
          ultimoNumLineas = nl;
          let s = ''; for (let i = 1; i <= nl; i++) s += i + '\n';
          canal.textContent = s;
        }
        sincronizar();
      });
    }
    function sincronizar() {
      capa.scrollTop = ta.scrollTop; capa.scrollLeft = ta.scrollLeft; canal.scrollTop = ta.scrollTop;
    }
    function insertar(texto) {
      ta.focus();
      let ok = false;
      try { ok = document.execCommand && document.execCommand('insertText', false, texto); } catch (e) { ok = false; }
      if (!ok) { ta.setRangeText(texto, ta.selectionStart, ta.selectionEnd, 'end'); }
      actualizarEditor();
    }
    function borrarSeleccion() {
      ta.focus();
      let ok = false;
      try { ok = document.execCommand && document.execCommand('delete'); } catch (e) { ok = false; }
      if (!ok) ta.setRangeText('', ta.selectionStart, ta.selectionEnd, 'end');
      actualizarEditor();
    }
    function reemplazarLineas(fn) {
      const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
      const ini = v.lastIndexOf('\n', a - 1) + 1;
      let fin = v.indexOf('\n', b > a && v[b - 1] === '\n' ? b - 1 : b); if (fin < 0) fin = v.length;
      const bloque = v.slice(ini, fin), nuevo = fn(bloque);
      ta.setSelectionRange(ini, fin);
      insertar(nuevo);
      ta.setSelectionRange(ini, ini + nuevo.length);
    }

    ta.addEventListener('input', actualizarEditor);
    ta.addEventListener('scroll', sincronizar);
    ta.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); ejecutar(); return; }
      if (ev.key === 'Escape') { salirConTab = true; return; }
      if (ev.key === 'Tab') {
        if (salirConTab) { salirConTab = false; return; } // deja salir el foco (sin trampa de teclado)
        if (ta.readOnly) return;
        ev.preventDefault();
        const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
        if (ev.shiftKey) reemplazarLineas(desindentar);
        else if (sel.includes('\n')) reemplazarLineas(indentar);
        else insertar('    ');
        return;
      }
      salirConTab = false;
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.altKey && !ta.readOnly) {
        const v = ta.value, a = ta.selectionStart;
        const lineaAntes = v.slice(v.lastIndexOf('\n', a - 1) + 1, a);
        ev.preventDefault();
        insertar('\n' + sangriaNueva(lineaAntes));
        return;
      }
      if (ev.key === 'Backspace' && !ta.readOnly && ta.selectionStart === ta.selectionEnd) {
        const v = ta.value, a = ta.selectionStart;
        const lineaAntes = v.slice(v.lastIndexOf('\n', a - 1) + 1, a);
        if (lineaAntes.length >= 4 && /^ +$/.test(lineaAntes) && lineaAntes.length % 4 === 0) {
          ev.preventDefault(); ta.setSelectionRange(a - 4, a); borrarSeleccion();
        }
      }
    });

    /* ----- Estado y mensajes ----- */
    function ponerEstado(txt, clase = '') { estado.textContent = txt; estado.className = 'py-estado ' + clase; }
    function estadoInicial() {
      if (est.listo) ponerEstado('Python listo', 'ok');
      else ponerEstado('Python · se descarga al ejecutar', '');
    }
    estadoInicial();

    function mostrarProgreso(p) {
      prog.hidden = false;
      progTxt.textContent = p.texto || '';
      const pct = Math.round((p.fraccion || 0) * 100);
      progRelleno.style.width = Math.max(3, pct) + '%';
      progBarra.setAttribute('aria-valuenow', String(pct));
      progEtapas.innerHTML = '';
      p.etapas.forEach((e, i) => {
        const li = h('li', i < p.actual ? 'hecha' : i === p.actual ? 'activa' : '');
        li.textContent = `${e.clave === '__motor' ? e.nombre : e.nombre} · ${formatearMB(e.mb)}`;
        progEtapas.appendChild(li);
      });
      ponerEstado(p.actual < p.etapas.length ? 'Descargando…' : 'Python listo', p.actual < p.etapas.length ? 'carga' : 'ok');
    }

    function pedirPermiso() {
      return new Promise((resolve) => {
        const plan = estimarDescarga(op.paquetes || [], [...est.cargados], !est.listo);
        aviso.innerHTML = '';
        const ico = h('div', 'py-aviso-ico'); ico.setAttribute('aria-hidden', 'true'); ico.textContent = '⬇';
        const cuerpo = h('div', 'py-aviso-cuerpo');
        cuerpo.appendChild(h('strong', '', `Ejecutar Python requiere descargar ≈${formatearMB(plan.total)}`));
        const det = [];
        if (plan.motor) det.push(`motor ${formatearMB(plan.motor)}`);
        plan.paquetes.forEach((p) => det.push(`${p.nombre} ${formatearMB(p.mb)}`));
        cuerpo.appendChild(h('p', '', `Se usará Pyodide (Python 3.12 en el navegador) desde jsDelivr: ${enumerar(det)}. Requiere internet. Se descarga una sola vez por sesión y el navegador la guarda en caché; nada de tu código sale del equipo.`));
        const bot = h('div', 'py-aviso-bot');
        const si = h('button', 'py-btn py-ejecutar', 'Descargar y ejecutar'); si.type = 'button';
        const no = h('button', 'py-btn py-sec', 'Ahora no'); no.type = 'button';
        bot.append(si, no);
        cuerpo.appendChild(bot);
        aviso.append(ico, cuerpo);
        aviso.hidden = false;
        si.focus();
        const cerrar = (ok) => { aviso.hidden = true; aviso.innerHTML = ''; if (ok) est.aceptado = true; resolve(ok); };
        si.onclick = () => cerrar(true);
        no.onclick = () => { cerrar(false); bEjec.focus(); };
        aviso.onkeydown = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(false); bEjec.focus(); } };
      });
    }

    function abrirSalida() { salida.hidden = false; }
    function limpiarSalida() { salCuerpo.innerHTML = ''; salTiempo.textContent = ''; salida.hidden = true; }

    function mostrarFalla(err) {
      abrirSalida();
      salCuerpo.innerHTML = '';
      const caja = h('div', 'py-falla');
      const msg = String(err.message || err);
      const sinRed = (typeof navigator !== 'undefined' && navigator.onLine === false) || /^RED:/.test(msg) || /Failed to fetch|NetworkError|importScripts|ERR_INTERNET|ERR_NAME/i.test(msg);
      caja.appendChild(h('strong', '', sinRed ? 'No se pudo descargar Python' : 'Python no pudo iniciar'));
      caja.appendChild(h('p', '', sinRed
        ? 'Comprueba la conexión a internet (Pyodide se descarga de cdn.jsdelivr.net) y vuelve a intentarlo.'
        : 'Ocurrió un problema al preparar el motor o los paquetes. Puedes reintentar.'));
      caja.appendChild(h('code', 'py-falla-det', String(err.message || err).replace(/^RED:\s*/, '')));
      const r = h('button', 'py-btn py-ejecutar', '↻ Reintentar'); r.type = 'button';
      r.onclick = () => ejecutar();
      caja.appendChild(r);
      salCuerpo.appendChild(caja);
      ponerEstado('Sin Python', 'error');
    }

    function mostrarResultado(r, seg) {
      abrirSalida();
      salCuerpo.innerHTML = '';
      salTiempo.textContent = (r.ok ? '✓ ' : '✗ ') + formatearSeg(r.tiempo != null ? r.tiempo : seg);
      salTiempo.className = 'py-tiempo ' + (r.ok ? 'ok' : 'error');
      let nFig = 0;
      (r.salida || []).forEach((ev) => {
        if (ev.tipo === 'fig') {
          nFig++;
          const fig = h('figure', 'py-fig');
          const img = h('img');
          img.src = 'data:image/png;base64,' + ev.png;
          img.alt = `Figura ${nFig} generada con matplotlib en «${op.titulo}»`;
          img.loading = 'lazy';
          const cap = h('figcaption');
          cap.appendChild(h('span', '', 'Figura ' + nFig));
          const a = h('a', 'py-mini', 'Descargar PNG');
          a.href = img.src; a.download = `figura-${nFig}.png`;
          cap.appendChild(a);
          fig.append(img, cap);
          salCuerpo.appendChild(fig);
        } else {
          salCuerpo.appendChild(h('pre', ev.tipo === 'err' ? 'py-err' : 'py-out', ev.texto));
        }
      });
      if (r.latex) {
        const caja = h('div', 'py-res');
        caja.appendChild(h('span', 'py-res-etq', 'Resultado'));
        const div = h('div', 'py-latex');
        div.setAttribute('role', 'math'); div.setAttribute('aria-label', r.texto || r.latex);
        caja.appendChild(div);
        salCuerpo.appendChild(caja);
        dibujarLatex(div, r.latex);
      } else if (r.tabla) {
        const caja = h('div', 'py-res');
        const t = r.tabla;
        caja.appendChild(h('span', 'py-res-etq', `Resultado · tabla ${t.forma[0]} × ${t.forma[1]}`));
        const envol = h('div', 'py-tabla');
        const tabla = h('table');
        const thead = h('thead'), trh = h('tr');
        trh.appendChild(h('th', '', ''));
        t.columnas.forEach((c) => trh.appendChild(h('th', '', c)));
        thead.appendChild(trh);
        const tbody = h('tbody');
        t.filas.forEach((fila, i) => {
          const tr = h('tr');
          tr.appendChild(h('th', '', t.indice[i]));
          fila.forEach((x) => tr.appendChild(h('td', '', x)));
          tbody.appendChild(tr);
        });
        tabla.append(thead, tbody);
        envol.appendChild(tabla);
        caja.appendChild(envol);
        if (t.forma[0] > t.filas.length || t.forma[1] > t.columnas.length) caja.appendChild(h('small', 'py-nota', 'Se muestran las primeras 30 filas y 20 columnas.'));
        salCuerpo.appendChild(caja);
      } else if (r.texto != null) {
        const caja = h('div', 'py-res');
        caja.appendChild(h('span', 'py-res-etq', 'Resultado'));
        caja.appendChild(h('pre', 'py-out', r.texto));
        salCuerpo.appendChild(caja);
      }
      if (!salCuerpo.childNodes.length) salCuerpo.appendChild(h('p', 'py-vacio', 'El código se ejecutó sin imprimir nada. Usa print(…) o deja una expresión en la última línea.'));
    }

    function modoCorriendo(si) {
      corriendo = si;
      bEjec.disabled = si;
      bEjec.innerHTML = si ? '<span class="py-giro" aria-hidden="true"></span> Ejecutando…' : '<span aria-hidden="true">▶</span> Ejecutar';
      bDet.hidden = !si || est.modo !== 'worker';
      raiz.classList.toggle('py-activa', si);
      salida.classList.toggle('py-vieja', si); // la salida anterior se atenúa mientras corre la nueva
    }

    async function ejecutar() {
      if (corriendo) return null;
      if (!est.listo && !est.aceptado) {
        const ok = await pedirPermiso();
        if (!ok) return null;
      }
      modoCorriendo(true);
      ponerEstado(est.ocupado ? 'En cola: otra celda está usando Python…' : 'Preparando…', 'carga');
      await pintar();
      const t0 = performance.now();
      try {
        const r = await enCola(async () => {
          est.ocupado = true;
          try {
            return await ejecutarInterno(ta.value, {
              paquetes: op.paquetes, datos, tiempoMax: op.tiempoMax,
              alProgreso: mostrarProgreso,
              alEjecutar: () => {
                prog.hidden = true;
                ponerEstado('Ejecutando…', 'carga');
                bDet.hidden = est.modo !== 'worker';
              },
            });
          } finally { est.ocupado = false; }
        });
        prog.hidden = true;
        mostrarResultado(r, (performance.now() - t0) / 1000);
        ponerEstado(r.ok ? 'Python listo' : 'Terminó con error', r.ok ? 'ok' : 'error');
        if (typeof op.alTerminar === 'function') { try { op.alTerminar(r); } catch (e) { console.warn(e); } }
        return r;
      } catch (err) {
        prog.hidden = true;
        if (err && err.detenido) {
          abrirSalida();
          salCuerpo.innerHTML = '';
          salTiempo.textContent = '■ detenido'; salTiempo.className = 'py-tiempo error';
          salCuerpo.appendChild(h('pre', 'py-err', (err.tiempo ? err.message : 'Ejecución detenida por el usuario.') + ' El motor se reiniciará en la próxima ejecución.\n'));
          ponerEstado('Detenido', 'error');
        } else {
          mostrarFalla(err || new Error('Error desconocido'));
        }
        return null;
      } finally {
        modoCorriendo(false);
      }
    }

    /* ----- Botones ----- */
    bEjec.addEventListener('click', ejecutar);
    bDet.addEventListener('click', () => { detener(); });
    bLimpiar.addEventListener('click', limpiarSalida);
    bReset.addEventListener('click', () => {
      if (ta.value === original) { ponerEstado('El código ya es el original', ''); return; }
      if (!confirmarReset) {
        bReset.innerHTML = '¿Seguro? Pulsa otra vez';
        bReset.classList.add('py-alerta');
        confirmarReset = setTimeout(() => { confirmarReset = null; bReset.classList.remove('py-alerta'); bReset.innerHTML = '<span aria-hidden="true">↺</span> Restablecer código'; }, 3500);
        return;
      }
      clearTimeout(confirmarReset); confirmarReset = null;
      bReset.classList.remove('py-alerta'); bReset.innerHTML = '<span aria-hidden="true">↺</span> Restablecer código';
      ta.focus(); ta.select(); insertar(original); ta.setSelectionRange(0, 0); ta.scrollTop = 0;
      ponerEstado('Código restablecido', 'ok');
    });
    bCopiar.addEventListener('click', async () => {
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(ta.value); ok = true; } } catch (e) { ok = false; }
      if (!ok) {
        const a = ta.selectionStart, b = ta.selectionEnd;
        ta.focus(); ta.select();
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.setSelectionRange(a, b);
      }
      ponerEstado(ok ? 'Código copiado' : 'No se pudo copiar: selecciónalo y usa Ctrl+C', ok ? 'ok' : 'error');
    });

    actualizarEditor();

    return {
      el: raiz,
      ejecutar,
      get codigo() { return ta.value; },
      set codigo(v) { ta.value = String(v == null ? '' : v); actualizarEditor(); },
      setDatos(d) { datos = d; },
      restablecer() { ta.value = original; actualizarEditor(); },
      limpiar: limpiarSalida,
      destruir() { cancelAnimationFrame(rafResalte); clearTimeout(confirmarReset); raiz.remove(); },
    };
  }

  /* =====================================================================
   * API pública
   * ===================================================================== */
  function detener() {
    if (est.modo !== 'worker') return false; // en el hilo principal no se puede interrumpir
    reiniciarMotor();
    return true;
  }

  return {
    celda,
    cargado: () => est.listo,
    cargar: (paquetes = [], op = {}) => {
      est.aceptado = true;
      return enCola(() => cargarInterno(paquetes, op.alProgreso));
    },
    ejecutar: (codigo, op = {}) => {
      est.aceptado = true;
      return enCola(() => ejecutarInterno(codigo, op));
    },
    detener,
    estimar: (paquetes = []) => estimarDescarga(paquetes, [...est.cargados], !est.listo),
    estado: () => ({ modo: est.modo, cargado: est.listo, paquetes: [...est.cargados], version: VERSION }),
    _puras: {
      PRELUDIO, VERSION, INDEX_URL, SCRIPT_URL, MB_MOTOR, PAQ,
      normalizar, cierreDependencias, estimarDescarga, formatearMB, formatearSeg, enumerar,
      resaltar, sangriaNueva, desindentar, indentar, fabricaNucleo, fuenteWorker,
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PythonLab;
