/**
 * motor.js — Motor de sincronía k.b(i, f) + Reproductor Modal Colapsable (Grande / Mini / Barra)
 * Un solo motor alimenta tanto el reproductor dentro de la app como el renderizador MP4 1080p.
 * Cero eval(), cero inline scripts, carga diferida bajo demanda.
 */
(function (root) {
  'use strict';

  const PAUSA_BEAT = 0.45; // segundos de respiro tras cada clip de voz

  function getGuion() { return root.CV360_TUTORIAL_GUION || []; }
  function getLib() { return root.CV360_TUTORIAL_LIB; }
  function getEscenas() { return root.CV360_TUTORIAL_ESCENAS || {}; }
  function getVoz() { return root.CV360_TUTORIAL_VOZ || {}; }

  // Construye la línea de tiempo exacta de un capítulo a partir de las duraciones reales de voz.js
  function buildTimeline(cap) {
    const voz = getVoz();
    const beats = cap.beats || [];
    const spans = [];
    let t = 0.35; // breve respiro de entrada del capítulo
    beats.forEach((b, i) => {
      const clave = b.v || b.t;
      const entry = voz[clave] || voz[b.t];
      const audioDur = entry && entry[1] ? Number(entry[1]) : Math.max(2.4, clave.length / 14.5);
      const dur = audioDur + PAUSA_BEAT;
      spans.push({
        i,
        t: b.t,
        v: clave,
        archivo: entry ? entry[0] : null,
        audioDur,
        inicio: t,
        dur,
        fin: t + dur
      });
      t += dur;
    });
    const totalDur = Math.max(t + 0.35, 1);
    const k = {
      dur: totalDur,
      spans,
      b(i, f) {
        const sp = spans[Math.max(0, Math.min(i, spans.length - 1))];
        if (!sp) return 0;
        const frac = f == null ? 0 : f;
        return (sp.inicio + frac * sp.dur) / totalDur;
      }
    };
    return k;
  }

  // Renderiza un fotograma exacto del capítulo capIdx en el tiempo local lt (segundos)
  function renderFrame(ctx, capIdx, lt, opts) {
    const L = getLib();
    const guion = getGuion();
    const escenas = getEscenas();
    const cap = guion[capIdx];
    if (!L || !cap) return;
    const k = (opts && opts.k) || buildTimeline(cap);
    const tClamped = L.clamp(lt, 0, k.dur);
    const u = tClamped / k.dur;

    ctx.save();
    L.fondo(ctx, tClamped);
    const drawFn = escenas[cap.id];
    if (typeof drawFn === 'function') {
      drawFn(ctx, u, k, tClamped);
    }
    L.titulo(ctx, cap.parte, cap.ch, u, { icono: cap.icono });

    // Encontrar subtítulo activo
    let activeText = '';
    for (let i = 0; i < k.spans.length; i++) {
      if (tClamped >= k.spans[i].inicio && tClamped <= k.spans[i].fin) {
        activeText = k.spans[i].t;
        break;
      }
    }
    if (!opts || opts.subtitulos !== false) {
      L.subtitulo(ctx, activeText, u, capIdx, guion.length);
    }

    // Fundido muy breve de entrada (0.25 s) y salida (0.25 s)
    let fade = 0;
    if (tClamped < 0.25) fade = 1 - tClamped / 0.25;
    else if (tClamped > k.dur - 0.25) fade = (tClamped - (k.dur - 0.25)) / 0.25;
    if (fade > 0.01) {
      ctx.fillStyle = 'rgba(7, 17, 26, ' + L.clamp(fade, 0, 1).toFixed(3) + ')';
      ctx.fillRect(0, 0, L.W, L.H);
    }
    ctx.restore();
    return { u, k, activeText };
  }

  // ===========================================================================
  // REPRODUCTOR MODAL COLAPSABLE DENTRO DE LA APP (Grande / Mini / Barra)
  // ===========================================================================
  const state = {
    abierto: false,
    modo: 'grande', // grande | mini | barra
    capIdx: 0,
    lt: 0,
    playing: false,
    speed: 1,
    muted: false,
    raf: 0,
    lastTs: 0,
    audio: null,
    lastBeatPlayed: -1,
    timelines: [],
    dom: null
  };

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  function stopAudio() {
    if (state.audio) {
      try { state.audio.pause(); state.audio.currentTime = 0; } catch (_) {}
      state.audio = null;
    }
    state.lastBeatPlayed = -1;
  }

  function playBeatAudio(span) {
    stopAudio();
    if (state.muted || !span || !span.archivo) return;
    try {
      const a = new Audio(span.archivo);
      a.playbackRate = state.speed;
      a.play().catch(() => {});
      state.audio = a;
    } catch (_) {}
  }

  function syncAudioForTime(k, lt) {
    if (!state.playing) return;
    for (let i = 0; i < k.spans.length; i++) {
      const sp = k.spans[i];
      if (lt >= sp.inicio && lt < sp.inicio + sp.audioDur) {
        if (state.lastBeatPlayed !== i) {
          state.lastBeatPlayed = i;
          playBeatAudio(sp);
        }
        return;
      }
    }
  }

  function ensureTimelines() {
    state.timelines = getGuion().map(buildTimeline);
  }

  function drawNow() {
    if (!state.dom) return;
    const k = state.timelines[state.capIdx];
    if (!k) return;
    renderFrame(state.dom.ctx, state.capIdx, state.lt, { k, subtitulos: true });
    state.dom.barra.value = String(Math.round((state.lt / k.dur) * 1000));
    state.dom.tiempo.textContent = fmtTime(state.lt) + ' / ' + fmtTime(k.dur);
    state.dom.btnPlay.textContent = state.playing ? '⏸' : '▶';
    state.dom.btnPlay.title = state.playing ? 'Pausar (Espacio)' : 'Reproducir (Espacio)';
    const cap = getGuion()[state.capIdx];
    if (cap) state.dom.capActual.textContent = (state.capIdx + 1) + '. ' + cap.ch;
  }

  function tick(ts) {
    if (!state.playing) return;
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.1, (ts - state.lastTs) / 1000) * state.speed;
    state.lastTs = ts;
    const k = state.timelines[state.capIdx];
    state.lt += dt;
    if (state.lt >= k.dur) {
      if (state.capIdx < getGuion().length - 1) {
        selectChapter(state.capIdx + 1, true);
      } else {
        state.lt = k.dur;
        setPlaying(false);
        drawNow();
        return;
      }
    } else {
      syncAudioForTime(k, state.lt);
      drawNow();
    }
    state.raf = requestAnimationFrame(tick);
  }

  function setPlaying(on) {
    state.playing = !!on;
    state.lastTs = 0;
    if (state.playing) {
      const k = state.timelines[state.capIdx];
      if (state.lt >= k.dur - 0.1) state.lt = 0.4;
      syncAudioForTime(k, state.lt);
      state.raf = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(state.raf);
      stopAudio();
    }
    drawNow();
  }

  function selectChapter(idx, autoPlay) {
    const guion = getGuion();
    state.capIdx = Math.max(0, Math.min(idx, guion.length - 1));
    // Saltar a +0.4 s dentro del capítulo para no caer en el fundido negro inicial
    state.lt = 0.4;
    stopAudio();
    updateChapterList();
    drawNow();
    if (autoPlay) setPlaying(true);
  }

  function setModo(m) {
    state.modo = m;
    if (!state.dom) return;
    state.dom.wrap.dataset.modo = m;
    state.dom.btnGrande.classList.toggle('activo', m === 'grande');
    state.dom.btnMini.classList.toggle('activo', m === 'mini');
    state.dom.btnBarra.classList.toggle('activo', m === 'barra');
  }

  function updateChapterList() {
    if (!state.dom) return;
    const btns = state.dom.lista.querySelectorAll('.tv-cap-item');
    btns.forEach((el, i) => el.classList.toggle('activo', i === state.capIdx));
  }

  function buildDOM() {
    if (state.dom) return;
    ensureTimelines();
    const guion = getGuion();

    const wrap = document.createElement('div');
    wrap.id = 'cv360TutorialModal';
    wrap.className = 'tv-modal';
    wrap.dataset.modo = 'grande';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', 'Video tutorial animado de Cartago Viva 360 IA');

    wrap.innerHTML = [
      '<div class="tv-cabecera">',
      '  <div class="tv-titulo-wrap">',
      '    <span class="tv-icono">🎬</span>',
      '    <div><strong class="tv-titulo">Video Tutorial · Cartago Viva 360 IA</strong>',
      '    <span class="tv-sub" id="tvCapActual"></span></div>',
      '  </div>',
      '  <div class="tv-modos">',
      '    <button type="button" class="tv-btn-modo activo" id="tvModoGrande" title="Modo grande con capítulos">⬜ Grande</button>',
      '    <button type="button" class="tv-btn-modo" id="tvModoMini" title="Modo mini flotante para practicar">🗗 Mini</button>',
      '    <button type="button" class="tv-btn-modo" id="tvModoBarra" title="Contraer a barra">▬ Barra</button>',
      '    <button type="button" class="tv-btn-cerrar" id="tvCerrar" title="Cerrar (Esc)">✕</button>',
      '  </div>',
      '</div>',
      '<div class="tv-cuerpo">',
      '  <aside class="tv-lista" id="tvLista" aria-label="Capítulos del tutorial"></aside>',
      '  <div class="tv-stage">',
      '    <canvas id="tvCanvas" width="1280" height="720"></canvas>',
      '    <div class="tv-controles">',
      '      <button type="button" class="tv-ctl" id="tvPrev" title="Capítulo anterior">⏮</button>',
      '      <button type="button" class="tv-ctl tv-ctl-play" id="tvPlay" title="Reproducir">▶</button>',
      '      <button type="button" class="tv-ctl" id="tvNext" title="Capítulo siguiente">⏭</button>',
      '      <input type="range" class="tv-barra" id="tvBarra" min="0" max="1000" value="0" aria-label="Progreso del capítulo">',
      '      <span class="tv-tiempo" id="tvTiempo">0:00 / 0:00</span>',
      '      <button type="button" class="tv-ctl" id="tvVel" title="Velocidad de reproducción">1× </button>',
      '      <button type="button" class="tv-ctl" id="tvMute" title="Silenciar voz">🔊</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(wrap);

    const lista = wrap.querySelector('#tvLista');
    guion.forEach((cap, idx) => {
      const k = state.timelines[idx];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tv-cap-item' + (idx === 0 ? ' activo' : '');
      b.innerHTML = '<span class="tv-cap-num">' + String(idx + 1).padStart(2, '0') + '</span>' +
        '<span class="tv-cap-txt">' + cap.icono + ' ' + cap.ch + '</span>' +
        '<span class="tv-cap-dur">' + fmtTime(k.dur) + '</span>';
      b.addEventListener('click', () => selectChapter(idx, true));
      lista.appendChild(b);
    });

    const canvas = wrap.querySelector('#tvCanvas');
    const ctx = canvas.getContext('2d');

    state.dom = {
      wrap, lista, canvas, ctx,
      capActual: wrap.querySelector('#tvCapActual'),
      barra: wrap.querySelector('#tvBarra'),
      tiempo: wrap.querySelector('#tvTiempo'),
      btnPlay: wrap.querySelector('#tvPlay'),
      btnVel: wrap.querySelector('#tvVel'),
      btnMute: wrap.querySelector('#tvMute'),
      btnGrande: wrap.querySelector('#tvModoGrande'),
      btnMini: wrap.querySelector('#tvModoMini'),
      btnBarra: wrap.querySelector('#tvModoBarra')
    };

    wrap.querySelector('#tvCerrar').addEventListener('click', cerrar);
    state.dom.btnGrande.addEventListener('click', () => setModo('grande'));
    state.dom.btnMini.addEventListener('click', () => setModo('mini'));
    state.dom.btnBarra.addEventListener('click', () => setModo('barra'));
    state.dom.btnPlay.addEventListener('click', () => setPlaying(!state.playing));
    wrap.querySelector('#tvPrev').addEventListener('click', () => selectChapter(state.capIdx - 1, state.playing));
    wrap.querySelector('#tvNext').addEventListener('click', () => selectChapter(state.capIdx + 1, state.playing));

    state.dom.barra.addEventListener('input', () => {
      const k = state.timelines[state.capIdx];
      state.lt = (Number(state.dom.barra.value) / 1000) * k.dur;
      stopAudio();
      drawNow();
    });

    const vels = [1, 1.25, 1.5, 0.85];
    let vi = 0;
    state.dom.btnVel.addEventListener('click', () => {
      vi = (vi + 1) % vels.length;
      state.speed = vels[vi];
      state.dom.btnVel.textContent = state.speed + '×';
      if (state.audio) state.audio.playbackRate = state.speed;
    });

    state.dom.btnMute.addEventListener('click', () => {
      state.muted = !state.muted;
      state.dom.btnMute.textContent = state.muted ? '🔇' : '🔊';
      if (state.muted) stopAudio();
    });

    document.addEventListener('keydown', (ev) => {
      if (!state.abierto) return;
      if (ev.key === 'Escape') { cerrar(); }
      else if (ev.key === ' ' && ev.target.tagName !== 'INPUT' && ev.target.tagName !== 'TEXTAREA') {
        ev.preventDefault();
        setPlaying(!state.playing);
      }
    });
  }

  function abrir(capIdx) {
    buildDOM();
    state.abierto = true;
    state.dom.wrap.classList.add('abierto');
    if (typeof capIdx === 'number') selectChapter(capIdx, true);
    else { drawNow(); setPlaying(true); }
  }

  function cerrar() {
    state.abierto = false;
    setPlaying(false);
    if (state.dom) state.dom.wrap.classList.remove('abierto');
  }

  const API = { buildTimeline, renderFrame, abrir, cerrar, setModo, selectChapter };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (root) {
    root.CV360_TUTORIAL_MOTOR = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
