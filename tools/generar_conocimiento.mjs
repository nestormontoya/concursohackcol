#!/usr/bin/env node
/**
 * ============================================================================
 *  generar_conocimiento.mjs — base de conocimiento de VIVA (data/conocimiento.json)
 * ============================================================================
 *  QUÉ HACE   Lee la documentación y los textos de teoría de la propia app y los
 *             parte en trozos de ~600-900 caracteres con su origen:
 *               { id, modo, seccion, titulo, texto, fuente }
 *             VIVA (js/viva-chat.js) carga el JSON bajo demanda, lo indexa con
 *             BM25 en el navegador y responde con esos trozos (sin clave) o los
 *             entrega como contexto a la IA (con clave).
 *  FUENTES    docs/MANUAL_USUARIO.md, README.md, Cartago_Viva_360_IA.md,
 *             cabeceras de js/*.js (qué hace cada módulo), js/ciencia.js,
 *             js/banco-preguntas.js (preguntas con su explicación) y la teoría
 *             de js/modo-educativo.js, modo-cientifico.js, modo-docente.js,
 *             sena-segura.js y riesgos.js.
 *  CÓMO       Markdown: se parte por títulos (##, ###). JavaScript: se extrae el
 *             texto visible de las etiquetas HTML (<p>, <li>, <h4>…) y las
 *             cadenas largas de datos (texto: '…'); cada trozo hereda la sección
 *             del «ancla» más cercana anterior (p. ej. `function seccionLluvia`,
 *             `id: 'enos', titulo: …`). El banco de preguntas se evalúa con `vm`.
 *  USO        node tools/generar_conocimiento.mjs      (desde la raíz del proyecto)
 *  No usa dependencias externas. Ningún dato personal: solo textos de la app.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const MIN = 600, MAX = 900;
const trozos = [];

/* ---------- utilidades de texto ---------- */
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&middot;': '·', '&rarr;': '→', '&minus;': '−', '&times;': '×', '&deg;': '°' };
function limpiar(s) {
  return String(s)
    .replace(/\$\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, ' ')    // expresiones ${…} (hasta un nivel de llaves)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')                               // etiquetas HTML
    .replace(/&[a-z#0-9]+;/gi, (e) => ENT[e] ?? ' ')
    .replace(/\\\\/g, '\\').replace(/\\'/g, "'").replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/** ¿Parece prosa (y no código)? */
function esProsa(t) {
  if (t.length < 28) return false;
  if (/=>|\bconst\b|\bfunction\b|\breturn\b|document\.|\.querySelector|className|\(\)\s*\{/.test(t)) return false;
  const letras = (t.match(/[a-záéíóúñü]/gi) || []).length;
  return letras / t.length > 0.55 && / \S+ \S+ /.test(t);
}

/** Agrupa piezas consecutivas de la misma sección en trozos de ~600-900 caracteres. */
function agrupar(piezas, base) {
  let actual = null;
  const cerrar = () => { if (actual && actual.texto.length >= 60) trozos.push(actual); actual = null; };
  for (const p of piezas) {
    const clave = `${p.modo}|${p.seccion}`;
    if (actual && (actual.clave !== clave || actual.texto.length >= MIN)) cerrar();
    if (!actual) actual = { clave, modo: p.modo, seccion: p.seccion, titulo: p.titulo, texto: '', fuente: base };
    // Una pieza muy larga se parte por oraciones.
    let t = p.texto;
    while (t.length) {
      const espacio = MAX - actual.texto.length;
      if (t.length <= espacio) { actual.texto += (actual.texto ? ' ' : '') + t; break; }
      let corte = t.lastIndexOf('. ', espacio);
      if (corte < 200) corte = t.lastIndexOf(' ', espacio);
      if (corte < 50) corte = espacio;
      actual.texto += (actual.texto ? ' ' : '') + t.slice(0, corte + 1).trim();
      t = t.slice(corte + 1).trim();
      cerrar();
      actual = { clave, modo: p.modo, seccion: p.seccion, titulo: p.titulo, texto: '', fuente: base };
    }
  }
  cerrar();
}

/* ---------- 1) Markdown: por títulos ---------- */
function desdeMarkdown(archivo, modo) {
  const md = leer(archivo);
  const piezas = [];
  let titulo = path.basename(archivo, '.md'), seccion = 'inicio', h2 = '';
  for (const bloque of md.split(/\n(?=#{1,3} )/)) {
    const m = bloque.match(/^(#{1,3}) (.+)/);
    if (m) {
      const t = m[2].replace(/[`*]/g, '').trim();
      if (m[1].length <= 2) h2 = t;
      titulo = m[1].length === 3 && h2 ? `${h2} › ${t}` : t;
      seccion = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'inicio';
    }
    const cuerpo = (m ? bloque.slice(m[0].length) : bloque)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\|?[-:| ]+\|?$/gm, ' ')
      .replace(/[*_`>#]/g, '').replace(/\|/g, ' · ')
      .replace(/\s+/g, ' ').trim();
    if (cuerpo.length > 30) piezas.push({ modo, seccion, titulo, texto: cuerpo });
  }
  agrupar(piezas, archivo);
}

/* ---------- 2) JavaScript: texto visible + cadenas de datos, con anclas ---------- */
function desdeJs(archivo, modo, anclas, seccionInicial = 'general', tituloInicial = '') {
  const src = leer(archivo);
  // Posiciones de las anclas: [{pos, seccion, titulo}]
  const marcas = [];
  for (const a of anclas) {
    const ms = [...src.matchAll(a.re)];
    if (!ms.length) console.warn(`AVISO: el ancla ${a.re} no coincide en ${archivo} (¿cambió el código?)`);
    for (const m of ms) marcas.push({ pos: m.index, ...a.dar(m) });
  }
  marcas.sort((x, y) => x.pos - y.pos);
  const seccionEn = (pos) => {
    let s = { seccion: seccionInicial, titulo: tituloInicial || seccionInicial };
    for (const k of marcas) { if (k.pos > pos) break; if (k.seccion) s = k; }
    return s;
  };
  const piezas = [];
  const RE = [
    /<(p|li|h[2-6]|dd|dt|td|th|figcaption|summary|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/g,               // HTML visible
    /\b(?:texto|t|d|txt|desc|descripcion|explicacion|resumen|idea|dato|nota|pista|que|porque|consejo|pregunta|respuesta|enunciado|cuerpo|definicion|ejemplo|error|sabias|info|detalle|lectura|frase|titulo|largo)\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])+?)\1/g, // cadenas de datos
  ];
  const vistos = new Set();
  for (const re of RE) {
    for (const m of src.matchAll(re)) {
      const crudo = m[2];
      if (/^\s*\$\{[^}]*\}\s*$/.test(crudo)) continue;
      const t = limpiar(crudo);
      if (!esProsa(t) || vistos.has(t)) continue;
      vistos.add(t);
      const s = seccionEn(m.index);
      piezas.push({ pos: m.index, modo, seccion: s.seccion, titulo: s.titulo, texto: t });
    }
  }
  piezas.sort((a, b) => a.pos - b.pos);
  agrupar(piezas, archivo);
}

/* ---------- 3) Cabeceras de módulos: qué hace cada parte de la app ---------- */
function cabecera(archivo, titulo, modo = 'app', seccion = path.basename(archivo, '.js')) {
  const src = leer(archivo);
  const m = src.match(/\/\*[\s\S]*?\*\//);
  if (!m) return;
  const t = m[0].replace(/^\s*\/?\*+\/?/gm, ' ').replace(/[=\-─]{4,}/g, ' ')
    // Rótulos de cabecera de código («MÓDULO:», «RESPONSABILIDAD», «API»…) → separador legible.
    .replace(/MÓDULO:\s*\w+\s*—?/g, '').replace(/\b(RESPONSABILIDAD|DEPENDENCIAS|DEPENDE|INTERFAZ|PRIVACIDAD|SEGURIDAD|ALMACENAMIENTO|CONOCIMIENTO|VENTANA|CLAVE|CÓMO|QUÉ HACE|RENDIMIENTO|USO|API|LÍMITE ÉTICO|DATOS EN VIVO|DATOS|FUENTES|MODELOS|PROVEEDORES|CONTRATO DE UN MÓDULO|AYUDAS|ACCESIBILIDAD|CONFIGURACIÓN IA|PARA AGREGAR UNA HERRAMIENTA|REGLAS DEL MODELO)\b:?/g, ' · ')
    .replace(/\s+/g, ' ').replace(/(·\s*){2,}/g, '· ').replace(/^[\s·]+/, '').trim();
  agrupar([{ modo, seccion, titulo, texto: t }], archivo);
}

/* ---------- 4) Banco de preguntas (se evalúa el módulo de solo datos) ---------- */
function desdeBanco() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${leer('js/banco-preguntas.js')}\nthis.B = BancoPreguntas;`, ctx);
  const B = ctx.B;
  const piezas = [];
  for (const p of B.PREGUNTAS) {
    const tema = B.TEMAS[p.tema]?.nombre || p.tema;
    const correcta = limpiar(p.opciones[p.correcta]);
    const txt = limpiar(`Pregunta: ${p.enunciado} Respuesta: ${correcta}. ${p.explicacion || ''}`);
    if (txt.length > 40) piezas.push({ modo: 'juegos', seccion: p.tema, titulo: `Banco de preguntas · ${tema}`, texto: txt });
  }
  piezas.sort((a, b) => a.seccion.localeCompare(b.seccion));
  agrupar(piezas, 'js/banco-preguntas.js');
}

/* ======================== Ejecución ======================== */
desdeMarkdown('docs/MANUAL_USUARIO.md', 'manual');
desdeMarkdown('README.md', 'proyecto');
desdeMarkdown('Cartago_Viva_360_IA.md', 'proyecto');

const MODULOS = [
  ['js/ia.js', 'VIVA IA: asistente con herramientas'], ['js/evacuacion.js', 'Simulador de evacuación'], ['js/movilidad.js', 'Modelo de movilidad (Weidmann, BPR, Monte Carlo)'],
  ['js/mensajero.js', 'Mensajero de emergencia: avisar a la familia'], ['js/perfil.js', 'Mi perfil'], ['js/direcciones.js', 'Direcciones colombianas'],
  ['js/tarjetas.js', 'Tarjetas de indicadores'], ['js/ciencia.js', 'Tarjetas de la pestaña Ciencia'], ['js/modos.js', 'Modos Educativo, Científico y Docente'],
  ['js/modo-educativo.js', 'Modo Educativo'], ['js/modo-cientifico.js', 'Modo Científico'], ['js/modo-docente.js', 'Modo Docente'],
  ['js/sena-segura.js', 'SeñaSegura: inclusión de personas sordas'], ['js/riesgos.js', 'Riesgos: deslizamientos, inundaciones y vendavales'],
  ['js/lab3d.js', 'Laboratorio 3D'], ['js/pangea3d.js', 'De Pangea a hoy (globo 3D)'], ['js/juegos.js', 'Juegos educativos'], ['js/python-lab.js', 'Laboratorio Python'],
  ['js/plano.js', 'Plano estilo GeoGebra'], ['js/avisos.js', 'Avisos a la comunidad educativa'],
  ['js/taller-generador.js', 'Generador de talleres del docente'], ['js/examen-icfes.js', 'Examen tipo ICFES'],
];
for (const [f, t] of MODULOS) if (fs.existsSync(path.join(RAIZ, f))) cabecera(f, t);

// Educativo: tabla SECCIONES (id, título, función) → anclas por función.
{
  const src = leer('js/modo-educativo.js');
  const tabla = [...src.matchAll(/\{ id: '(\w+)', titulo: '([^']+)'(?:, largo: '([^']+)')?[^}]*?f: (seccion\w+)/g)];
  const anclas = tabla.map(([, id, titulo, largo, fn]) => ({ re: new RegExp(`function ${fn}\\(`, 'g'), dar: () => ({ seccion: id, titulo: largo || titulo }) }));
  desdeJs('js/modo-educativo.js', 'educativo', anclas, 'portada', 'Modo Educativo');
}
desdeJs('js/modo-cientifico.js', 'cientifico', [
  { re: /const sec\w+ = \{\s*id: '(\w+)', titulo: '([^']+)'/g, dar: (m) => ({ seccion: m[1], titulo: m[2] }) },
], 'tablero', 'Modo Científico');
desdeJs('js/modo-docente.js', 'docente', [
  { re: /\b(?:seccion|sec)\('(\w+)', '[^']*', '([^']+)'/g, dar: (m) => ({ seccion: m[1], titulo: m[2] }) },
  { re: /const CHEQUEO = \{/g, dar: () => ({ seccion: 'simulacro', titulo: 'Simulacro de evacuación' }) },
  { re: /const CRITERIOS = \[/g, dar: () => ({ seccion: 'rubrica', titulo: 'Rúbrica rápida' }) },
  { re: /const SECUENCIAS = \[/g, dar: () => ({ seccion: 'secuencias', titulo: 'Secuencias didácticas' }) },
  { re: /const GUIAS = \[/g, dar: () => ({ seccion: 'guias', titulo: 'Guías de clase' }) },
  { re: /const ILUS = \{/g, dar: () => ({ seccion: 'general', titulo: 'Modo Docente' }) },
  { re: /const TEMAS_ACT = \[/g, dar: () => ({ seccion: 'actividades', titulo: 'Generador de actividades' }) },
  { re: /const DIRS = \{/g, dar: () => ({ seccion: 'general', titulo: 'Modo Docente' }) },
], 'general', 'Modo Docente');
desdeJs('js/sena-segura.js', 'senasegura', [
  { re: /function pintarAlertaSec\(/g, dar: () => ({ seccion: 'alerta', titulo: 'Alerta visual' }) },
  { re: /function pintarAuxilio\(/g, dar: () => ({ seccion: 'auxilio', titulo: 'Auxilio por pictogramas' }) },
  { re: /function pintarVia\(/g, dar: () => ({ seccion: 'lecciones', titulo: 'Vía segura' }) },
  { re: /function pintarLeccion\(/g, dar: () => ({ seccion: 'lecciones', titulo: 'Lecciones' }) },
  { re: /function pintarSimulacro\(/g, dar: () => ({ seccion: 'simulacro', titulo: 'Simulacro' }) },
  { re: /function pintarSismografo\(/g, dar: () => ({ seccion: 'sismografo', titulo: 'Sismógrafo de bolsillo' }) },
  { re: /function pintarFacil\(/g, dar: () => ({ seccion: 'facil', titulo: 'Lectura fácil' }) },
], 'lecciones', 'SeñaSegura');
desdeJs('js/riesgos.js', 'riesgos', [
  { re: /\n {4}(deslizamiento|inundacion|vendaval): \{/g, dar: (m) => ({ seccion: m[1], titulo: { deslizamiento: 'Deslizamientos', inundacion: 'Inundaciones', vendaval: 'Vendavales' }[m[1]] }) },
  { re: /function montarTema\(/g, dar: () => ({ seccion: 'inicio', titulo: 'Riesgos' }) },
], 'inicio', 'Riesgos');
desdeJs('js/ciencia.js', 'ciencia', [
  { re: /\n {4}(sismos|fallas|enso|vendavales|deslizamientos|inundaciones|calor): /g, dar: (m) => ({ seccion: m[1], titulo: `Ciencia · ${m[1]}` }) },
], 'sismos', 'Tarjetas de Ciencia');
desdeBanco();

// Identificadores estables y salida.
const salida = trozos.map((t, i) => ({ id: `k${String(i + 1).padStart(4, '0')}`, modo: t.modo, seccion: t.seccion, titulo: t.titulo, texto: t.texto, fuente: t.fuente }));
const json = { generado: new Date().toISOString().slice(0, 10), descripcion: 'Base de conocimiento de VIVA generada por tools/generar_conocimiento.mjs a partir de los textos de la app.', total: salida.length, trozos: salida };
fs.writeFileSync(path.join(RAIZ, 'data/conocimiento.json'), JSON.stringify(json));
const por = {};
salida.forEach((t) => { por[t.modo] = (por[t.modo] || 0) + 1; });
console.log(`data/conocimiento.json: ${salida.length} trozos, ${(JSON.stringify(json).length / 1024).toFixed(0)} KB`, por);
