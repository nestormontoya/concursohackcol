/* ============================================================================
 *  Cartago Viva 360 IA · SeñaSegura · PERSONAJES ANIMADOS
 * ----------------------------------------------------------------------------
 *  Responsabilidad  Dibujar (una sola vez) los personajes originales de
 *                   SeñaSegura como <symbol> SVG y devolver instancias
 *                   ligeras (<use>) con pose y expresión:
 *                     · Sami: joven sorda/o protagonista (sudadera aguamarina,
 *                       audífono visible en la oreja).
 *                     · Don Óscar: rescatista vial (casco blanco, chaleco
 *                       naranja reflectivo, radio).
 *  Límite ético     Los gestos son GENÉRICOS (saludar, señalar, manos arriba,
 *                   cubrirse). NO son señas de la LSC ni se rotulan como tales.
 *  Rendimiento      Las animaciones son solo de transform/opacity (CSS). Las
 *                   figuras fuera de vista se pausan con IntersectionObserver.
 *                   Nada se crea hasta que SeñaSegura se abre.
 *  API              SSPersonajes.pj(nombre, pose, {clase, boca, titulo})
 *                     nombre: 'sami' | 'oscar'
 *                     pose:   'quieto' | 'saluda' | 'senala' | 'celebra' |
 *                             'arriba' | 'agacha' | 'susto' | 'piensa'
 *                   SSPersonajes.asegurar()   inserta las definiciones SVG
 *                   SSPersonajes.vigilar(raiz) pausa figuras fuera de vista
 * ========================================================================== */
const SSPersonajes = (() => {
  'use strict';
  let listo = false;
  let io = null;

  // Expresión por defecto de cada pose (se puede forzar con {boca}).
  const BOCA = { quieto: 'feliz', saluda: 'feliz', senala: 'habla', celebra: 'grande', arriba: 'o', agacha: 'seria', susto: 'o', piensa: 'seria' };

  const DEFS = `
  <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false" id="ssPjDefs">
    <defs>
      <radialGradient id="ssgPiel" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#e0a57a"/><stop offset="0.6" stop-color="#b9774d"/><stop offset="1" stop-color="#8a5332"/></radialGradient>
      <radialGradient id="ssgPielO" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#f3c9a4"/><stop offset="0.6" stop-color="#d9a079"/><stop offset="1" stop-color="#a96f4b"/></radialGradient>
      <linearGradient id="ssgSudadera" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="0.42" stop-color="#14b8a6"/><stop offset="0.5" stop-color="#1e3a6b"/><stop offset="1" stop-color="#172554"/></linearGradient>
      <linearGradient id="ssgJean" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b5b9a"/><stop offset="0.5" stop-color="#2c4a85"/><stop offset="1" stop-color="#1e3463"/></linearGradient>
      <linearGradient id="ssgPelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2e1c"/><stop offset="1" stop-color="#1f130b"/></linearGradient>
      <linearGradient id="ssgChaleco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdba74"/><stop offset="0.45" stop-color="#f97316"/><stop offset="1" stop-color="#c2410c"/></linearGradient>
      <linearGradient id="ssgCamisa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#334a7a"/><stop offset="1" stop-color="#172036"/></linearGradient>
      <linearGradient id="ssgReflectivo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e5e7eb"/><stop offset="0.5" stop-color="#ffffff"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient>
      <radialGradient id="ssgCasco" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#e2e8f0"/><stop offset="1" stop-color="#94a3b8"/></radialGradient>
      <linearGradient id="ssgPantalon" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#475569"/><stop offset="1" stop-color="#1e293b"/></linearGradient>

      <!-- ===== Sami ===== -->
      <symbol id="ssSamiCuerpo" viewBox="0 0 120 200" overflow="visible">
        <path d="M46 130 Q45 160 47 182 L58 182 Q59 158 59 132 Z" fill="url(#ssgJean)"/>
        <path d="M61 132 Q61 158 62 182 L73 182 Q75 160 74 130 Z" fill="url(#ssgJean)"/>
        <ellipse cx="51" cy="185" rx="10" ry="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
        <ellipse cx="69" cy="185" rx="10" ry="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
        <path d="M37 88 Q60 76 83 88 L87 134 Q60 144 33 134 Z" fill="url(#ssgSudadera)" stroke="#0f766e" stroke-width="1.5"/>
        <path d="M54 82 L66 82 L64 136 L56 136 Z" fill="#f5efe0"/>
        <path d="M54 84 V134 M66 84 V134" stroke="#94a3b8" stroke-width="1.6"/>
        <path d="M35 128 Q60 138 85 128 L86 134 Q60 144 34 134 Z" fill="#1e3a6b"/>
        <path d="M44 90 Q48 98 52 92 M76 90 Q72 98 68 92" stroke="#ccfbf1" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M40 92 Q44 100 40 118" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssSamiCabeza" viewBox="0 0 120 200" overflow="visible">
        <rect x="54" y="70" width="12" height="12" rx="4" fill="#9a603c"/>
        <ellipse cx="36" cy="54" rx="4.5" ry="6.5" fill="url(#ssgPiel)"/>
        <ellipse cx="84" cy="54" rx="4.5" ry="6.5" fill="url(#ssgPiel)"/>
        <!-- audífono (dispositivo auditivo) -->
        <path d="M34 46 Q29 53 33 61" stroke="#fbbf24" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <circle cx="33" cy="61" r="2.4" fill="#fbbf24"/>
        <circle cx="60" cy="52" r="24" fill="url(#ssgPiel)"/>
        <path d="M35 50 Q31 26 52 22 Q58 14 68 20 Q80 18 84 30 Q88 40 85 50 Q82 38 70 36 Q64 42 56 37 Q48 43 42 39 Q37 43 35 50 Z" fill="url(#ssgPelo)"/><path d="M50 22 q4 -6 10 -4 M66 19 q6 -4 10 1" stroke="#1f130b" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M46 31 Q54 27 62 29" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <circle cx="47" cy="62" r="4.5" fill="#f472b6" opacity="0.35"/>
        <circle cx="73" cy="62" r="4.5" fill="#f472b6" opacity="0.35"/>
        <path d="M58 56 Q60 60 62 56" stroke="#8a5332" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssSamiBrazo" viewBox="-12 -4 24 60" overflow="visible">
        <path d="M-7 0 Q-9 22 -6 40 L6 40 Q8 22 7 0 Z" fill="url(#ssgSudadera)" stroke="#0f766e" stroke-width="1.3"/>
        <circle cx="0" cy="46" r="7" fill="url(#ssgPiel)"/>
      </symbol>

      <!-- ===== Don Óscar ===== -->
      <symbol id="ssOscarCuerpo" viewBox="0 0 120 200" overflow="visible">
        <path d="M44 132 Q43 160 45 182 L58 182 Q59 158 59 134 Z" fill="url(#ssgPantalon)"/>
        <path d="M61 134 Q61 158 62 182 L75 182 Q77 160 76 132 Z" fill="url(#ssgPantalon)"/>
        <path d="M41 180 h18 v8 h-21 q0 -6 3 -8 Z M61 180 h18 q3 2 3 8 h-21 Z" fill="#1c1917"/>
        <path d="M34 90 Q60 78 86 90 L89 136 Q60 146 31 136 Z" fill="url(#ssgCamisa)"/>
        <path d="M36 90 Q46 84 54 84 L56 136 Q44 138 32 134 Z" fill="url(#ssgChaleco)" stroke="#9a3412" stroke-width="1.3"/>
        <path d="M84 90 Q74 84 66 84 L64 136 Q76 138 88 134 Z" fill="url(#ssgChaleco)" stroke="#9a3412" stroke-width="1.3"/>
        <rect x="33" y="110" width="23" height="6" fill="url(#ssgReflectivo)" opacity="0.95"/>
        <rect x="64" y="110" width="23" height="6" fill="url(#ssgReflectivo)" opacity="0.95"/>
        <rect x="33" y="123" width="23" height="5" fill="url(#ssgReflectivo)"/>
        <rect x="64" y="123" width="23" height="5" fill="url(#ssgReflectivo)"/>
        <path d="M40 90 L46 112 M80 90 L74 112" stroke="url(#ssgReflectivo)" stroke-width="4"/>
        <rect x="68" y="94" width="9" height="13" rx="2" fill="#111827"/><rect x="74" y="88" width="2" height="7" fill="#111827"/>
        <circle cx="72.5" cy="99" r="1.6" fill="#22c55e"/>
        <path d="M40 94 Q44 104 40 128" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssOscarCabeza" viewBox="0 0 120 200" overflow="visible">
        <rect x="53" y="72" width="14" height="12" rx="4" fill="#c58a62"/>
        <ellipse cx="36" cy="57" rx="4.5" ry="6.5" fill="url(#ssgPielO)"/>
        <ellipse cx="84" cy="57" rx="4.5" ry="6.5" fill="url(#ssgPielO)"/>
        <circle cx="60" cy="55" r="24" fill="url(#ssgPielO)"/>
        <path d="M44 70 Q60 82 76 70 Q74 78 60 80 Q46 78 44 70 Z" fill="#9ca3af" opacity="0.55"/>
        <path d="M47 66 Q53 61 60 64 Q67 61 73 66 Q67 69 60 67 Q53 69 47 66 Z" fill="#57534e"/>
        <path d="M32 44 Q32 20 60 19 Q88 20 88 44 Z" fill="url(#ssgCasco)" stroke="#94a3b8" stroke-width="1.3"/>
        <rect x="56" y="19" width="8" height="25" rx="3" fill="#f97316"/>
        <path d="M28 45 H92" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
        <path d="M42 28 Q50 22 58 23" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.9"/>
        <circle cx="47" cy="63" r="4" fill="#f87171" opacity="0.25"/>
        <circle cx="73" cy="63" r="4" fill="#f87171" opacity="0.25"/>
        <path d="M58 57 Q60 61 62 57" stroke="#a96f4b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssOscarBrazo" viewBox="-12 -4 24 60" overflow="visible">
        <path d="M-8 0 Q-10 22 -7 40 L7 40 Q9 22 8 0 Z" fill="url(#ssgCamisa)" stroke="#1e3a8a" stroke-width="1.3"/>
        <circle cx="0" cy="46" r="7.5" fill="#f59e0b" stroke="#b45309" stroke-width="1.2"/>
      </symbol>

      <!-- ===== Caras (compartidas) ===== -->
      <symbol id="ssOjos" viewBox="0 0 120 200" overflow="visible">
        <ellipse cx="51" cy="52" rx="3.4" ry="4.4" fill="#1e293b"/><ellipse cx="69" cy="52" rx="3.4" ry="4.4" fill="#1e293b"/>
        <circle cx="52.2" cy="50.4" r="1.3" fill="#fff"/><circle cx="70.2" cy="50.4" r="1.3" fill="#fff"/>
      </symbol>
      <symbol id="ssCejas" viewBox="0 0 120 200" overflow="visible">
        <path d="M45.5 44 Q51 40.5 56 43.5 M64 43.5 Q69 40.5 74.5 44" stroke="#3b2416" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssCejasPreoc" viewBox="0 0 120 200" overflow="visible">
        <path d="M45.5 42 Q51 43 56 46 M64 46 Q69 43 74.5 42" stroke="#3b2416" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      </symbol>
      <symbol id="ssBocaFeliz" viewBox="0 0 120 200" overflow="visible"><path d="M52 64 Q60 71 68 64" stroke="#7f1d1d" stroke-width="2.4" fill="none" stroke-linecap="round"/></symbol>
      <symbol id="ssBocaGrande" viewBox="0 0 120 200" overflow="visible"><path d="M50 63 Q60 76 70 63 Z" fill="#7f1d1d"/><path d="M53 64 Q60 67 67 64" stroke="#fff" stroke-width="2" fill="none"/><path d="M55 69 Q60 72 65 69" fill="#f87171"/></symbol>
      <symbol id="ssBocaO" viewBox="0 0 120 200" overflow="visible"><ellipse cx="60" cy="66" rx="4" ry="5" fill="#7f1d1d"/></symbol>
      <symbol id="ssBocaSeria" viewBox="0 0 120 200" overflow="visible"><path d="M54 66 H66" stroke="#7f1d1d" stroke-width="2.4" stroke-linecap="round"/></symbol>
      <symbol id="ssBocaHabla" viewBox="0 0 120 200" overflow="visible"><path d="M53 64 Q60 72 67 64 Q60 67 53 64 Z" fill="#7f1d1d"/></symbol>
    </defs>
  </svg>`;

  function asegurar() {
    if (listo || typeof document === 'undefined') return;
    if (!document.getElementById('ssPjDefs')) document.body.insertAdjacentHTML('beforeend', DEFS);
    listo = true;
  }

  const BOCAS = { feliz: 'ssBocaFeliz', grande: 'ssBocaGrande', o: 'ssBocaO', seria: 'ssBocaSeria', habla: 'ssBocaHabla' };

  /** Devuelve el SVG (texto) de un personaje con pose y expresión. */
  function pj(nombre = 'sami', pose = 'quieto', op = {}) {
    asegurar();
    const N = nombre === 'oscar' ? 'Oscar' : 'Sami';
    const boca = BOCAS[op.boca || BOCA[pose] || 'feliz'];
    const preoc = ['susto', 'arriba', 'agacha'].includes(pose) || op.preocupado;
    const yCara = nombre === 'oscar' ? 3 : 0; // la cara de Don Óscar está 3 px más abajo
    const tit = op.titulo || (nombre === 'oscar' ? 'Don Óscar, rescatista vial' : 'Sami');
    return `<svg class="ss-pj ss-pj-${nombre} pose-${pose} ${op.clase || ''}" viewBox="0 0 120 200" role="img" aria-label="${tit}">
      <ellipse class="pj-sombra" cx="60" cy="191" rx="30" ry="5" fill="#000" opacity="0.28"/>
      <g class="pj-todo">
        <g class="pj-cuerpo"><use href="#ss${N}Cuerpo" width="120" height="200"/></g>
        <g transform="translate(${nombre === 'oscar' ? 36 : 38} ${nombre === 'oscar' ? 94 : 92})"><g class="pj-bi"><use href="#ss${N}Brazo" x="-12" y="-4" width="24" height="60"/></g></g>
        <g transform="translate(${nombre === 'oscar' ? 84 : 82} ${nombre === 'oscar' ? 94 : 92})"><g class="pj-bd"><use href="#ss${N}Brazo" x="-12" y="-4" width="24" height="60"/></g></g>
        <g class="pj-cabeza">
          <use href="#ss${N}Cabeza" width="120" height="200"/>
          <g transform="translate(0 ${yCara})">
            <g class="pj-ojos"><use href="#ssOjos" width="120" height="200"/></g>
            <use href="#${preoc ? 'ssCejasPreoc' : 'ssCejas'}" width="120" height="200"/>
            <use href="#${boca}" width="120" height="200"/>
          </g>
        </g>
      </g>
    </svg>`;
  }

  /** Pausa las animaciones de los personajes que no están a la vista. */
  function vigilar(raiz) {
    if (!raiz || typeof IntersectionObserver === 'undefined') return;
    io = io || new IntersectionObserver((ents) => ents.forEach((e) => e.target.classList.toggle('pj-pausa', !e.isIntersecting)), { threshold: 0 });
    raiz.querySelectorAll('.ss-pj:not([data-vigilado])').forEach((s) => { s.dataset.vigilado = '1'; io.observe(s); });
  }

  /** Cambia pose/expresión de un personaje ya pintado (reemplaza su SVG). */
  function cambiar(svg, nombre, pose, op) {
    if (!svg) return null;
    const tmp = document.createElement('div'); tmp.innerHTML = pj(nombre, pose, op);
    const nuevo = tmp.firstElementChild; nuevo.setAttribute('class', nuevo.getAttribute('class') + ' ' + (svg.dataset.extra || ''));
    svg.replaceWith(nuevo); vigilar(nuevo.parentElement);
    return nuevo;
  }

  return { pj, asegurar, vigilar, cambiar };
})();
