/**
 * ============================================================================
 *  MÓDULO: MateTexto — fórmulas en las respuestas de VIVA IA (KaTeX local)
 * ============================================================================
 *  Las respuestas de la IA traen LaTeX con cualquiera de estos delimitadores:
 *    $…$   \(…\)   (en línea)        $$…$$   \[…\]   (en bloque)
 *  Antes de aplicar el formato (negrita, cursiva, listas), cada fórmula se aparta
 *  para que los * y _ de la fórmula no se vuelvan cursivas; luego se devuelve con
 *  delimitadores que KaTeX entiende (\(…\) y $$…$$) y se dibuja con renderMathInElement
 *  (vendor/katex, funciona sin internet).
 *  Reparación: si la IA escribió \frac, \beta, \times, \rho… dentro de un JSON sin
 *  escapar la barra, llegan como caracteres de control (\f, \b, \t, \r, \v). Se
 *  devuelven a «\f», «\b», etc. Dentro de las fórmulas también \n seguido de letras
 *  (\nabla, \nu, \neq) vuelve a ser comando.
 *  API
 *    MateTexto.apartar(texto)  → { texto, poner(html, escapar) }
 *    MateTexto.dibujar(el)     dibuja las fórmulas de `el` (reintenta si KaTeX aún carga)
 * ============================================================================
 */
const MateTexto = (() => {
  const reparar = (s) => String(s || '')
    .replace(/\x0c/g, '\\f').replace(/\x08/g, '\\b').replace(/\x0b/g, '\\v')
    .replace(/\t(?=[a-zA-Z]{2})/g, '\\t').replace(/\r(?=[a-zA-Z]{2})/g, '\\r');
  const repararDentro = (f) => f.replace(/\n(?=(abla|u|eq|ot|eg|e|i|leq|geq|mid|exists|ewline)\b)/g, '\\n');

  /** Aparta las fórmulas; devuelve el texto con marcas y la función que las repone. */
  function apartar(texto) {
    const f = [];
    const marca = (tex, bloque) => `\u0000M${f.push({ tex: repararDentro(tex.trim()), bloque }) - 1}\u0000`;
    let s = reparar(texto)
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => marca(t, true))
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => marca(t, true))
      .replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => marca(t, false))
      // $…$ en línea: sin espacio junto a los $ y sin cifra justo después del cierre (evita «$5 y $10»).
      .replace(/(^|[^\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?![\d$])/g, (_, a, t) => a + marca(t, false));
    const poner = (html, escapar) => html.replace(/\u0000M(\d+)\u0000/g, (_, i) => {
      const { tex, bloque } = f[+i];
      return bloque ? `<div class="vc-formula">$$${escapar(tex)}$$</div>` : `<span class="vc-mate">\\(${escapar(tex)}\\)</span>`;
    });
    return { texto: s, poner, cuantas: f.length };
  }

  function dibujar(el, intento = 0) {
    if (!el) return;
    if (typeof renderMathInElement !== 'function') { if (intento < 40) setTimeout(() => dibujar(el, intento + 1), 250); return; }
    try {
      renderMathInElement(el, {
        delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }],
        throwOnError: false, ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'input'],
      });
    } catch (e) { console.warn('KaTeX', e); }
  }
  return { apartar, dibujar, reparar };
})();
