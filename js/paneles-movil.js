/**
 * ============================================================================
 *  MÓDULO: PanelesMovil — plegar los paneles de la pantalla principal en el celular
 * ============================================================================
 *  En pantallas angostas (≤ 900 px, la «hoja» del celular o la tableta vertical):
 *    · ▴ Tirador bajo la cabecera: pliega la fila de modos (Ciudadano, Educativo…) y la
 *      franja de indicadores; la cabecera queda en una sola línea y el mapa gana espacio.
 *      ▾ la despliega otra vez. Los modos siguen a mano en la cabecera plegada con
 *      un toque en el tirador.
 *    · Tocar la barrita gris del panel inferior lo pliega o lo despliega (además del «−»).
 *  El estado se recuerda en el aparato ('cv360.paneles.movil'). Sin datos personales.
 *  DEPENDE DE  UI.medirCabecera (js/ui.js) para recolocar todo bajo la cabecera.
 * ============================================================================
 */
const PanelesMovil = (() => {
  const CLAVE = 'cv360.paneles.movil';
  const angosta = matchMedia('(max-width: 900px)');
  const html = document.documentElement;
  let asa = null;

  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { return {}; } }
  function guardar(e) { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch { /* privado */ } }

  function remedir() {
    // Recoloca capas, panel inferior, avisos y botones flotantes bajo la cabecera nueva.
    requestAnimationFrame(() => {
      try { if (typeof UI !== 'undefined' && UI.medirCabecera) UI.medirCabecera(); } catch { /* sin UI */ }
      window.dispatchEvent(new Event('resize'));
    });
  }

  function aplicar() {
    const plegada = angosta.matches && !!leer().arriba;
    html.classList.toggle('pm-arriba-plegada', plegada);
    if (asa) {
      asa.hidden = !angosta.matches;
      asa.textContent = plegada ? '▾' : '▴';
      asa.setAttribute('aria-expanded', String(!plegada));
      asa.setAttribute('aria-label', plegada ? 'Mostrar los modos y los indicadores' : 'Plegar los modos y los indicadores para ver más mapa');
      asa.title = asa.getAttribute('aria-label');
    }
    remedir();
  }

  function alternarArriba(forzar) {
    const e = leer();
    e.arriba = typeof forzar === 'boolean' ? forzar : !e.arriba;
    guardar(e);
    aplicar();
  }

  function crearAsa() {
    const barra = document.querySelector('.barra');
    if (!barra || asa) return;
    asa = document.createElement('button');
    asa.type = 'button';
    asa.className = 'pm-asa';
    asa.addEventListener('click', (ev) => { ev.stopPropagation(); alternarArriba(); });
    barra.appendChild(asa);
  }

  /* Tocar (sin arrastrar) la barrita gris del panel inferior lo pliega o despliega. */
  function tiradorInferior() {
    const sep = document.querySelector('#panelDer [role="separator"]');
    if (!sep || sep.dataset.pmTap) return;
    sep.dataset.pmTap = '1';
    let y0 = 0, t0 = 0;
    sep.addEventListener('pointerdown', (e) => { y0 = e.clientY; t0 = Date.now(); });
    sep.addEventListener('pointerup', (e) => {
      if (Math.abs(e.clientY - y0) > 8 || Date.now() - t0 > 450) return;   // fue un arrastre
      const panel = document.getElementById('panelDer');
      const b = panel && [...panel.querySelectorAll('button')].find((x) => /^(Plegar|Restaurar) panel$/.test(x.getAttribute('aria-label') || ''));
      b?.click();
    });
  }

  function iniciar() {
    crearAsa();
    tiradorInferior();
    aplicar();
    angosta.addEventListener?.('change', aplicar);
    // El panel inferior se arma después de la carga: reintenta un par de veces.
    setTimeout(tiradorInferior, 1500);
    setTimeout(tiradorInferior, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  return { plegarArriba: alternarArriba, estado: () => ({ arriba: html.classList.contains('pm-arriba-plegada') }) };
})();
