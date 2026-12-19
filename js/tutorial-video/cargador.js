/**
 * cargador.js — Carga diferida (bajo demanda) del Video Tutorial Animado.
 * No descarga CSS, guion, motor ni escenas hasta que el usuario hace clic en «🎬 Video».
 */
(function () {
  'use strict';

  let cargando = null;

  function loadCSS(href) {
    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = reject;
      document.head.appendChild(link);
    });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = resolve;
      s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  async function asegurarMotor() {
    if (window.CV360_TUTORIAL_MOTOR) return window.CV360_TUTORIAL_MOTOR;
    if (!cargando) {
      cargando = (async () => {
        await loadCSS('css/tutorial-video.css');
        const archivos = [
          'js/tutorial-video/guion.js',
          'js/tutorial-video/voz.js',
          'js/tutorial-video/lib.js',
          'js/tutorial-video/escenas_1.js',
          'js/tutorial-video/escenas_2.js',
          'js/tutorial-video/motor.js'
        ];
        for (const src of archivos) {
          await loadScript(src);
        }
        return window.CV360_TUTORIAL_MOTOR;
      })();
    }
    return cargando;
  }

  function init() {
    const btn = document.getElementById('btnVideoTutorial');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const motor = await asegurarMotor();
        motor.abrir();
      } catch (err) {
        console.error('Error al cargar el video tutorial:', err);
      } finally {
        btn.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
