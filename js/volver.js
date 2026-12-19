/**
 * Volver — salida garantizada a la pantalla principal desde cualquier módulo.
 *
 * Cuando una capa a pantalla completa tapa la cabecera (alerta de SeñaSegura, letra gigante,
 * Riesgos, Laboratorio 3D, Centro de avisos, juegos, video, diálogos…) aparece el botón flotante
 * «⌂ Inicio» abajo a la izquierda. Al pulsarlo se cierran, de arriba hacia abajo, todas las capas
 * abiertas y se vuelve al mapa de Ciudadano.
 *
 * Cómo detecta que la cabecera está tapada: cada 700 ms (solo con la pestaña visible) mira qué
 * elemento está encima del centro y de la esquina izquierda de la cabecera (elementFromPoint).
 * Es una consulta barata que no recorre el documento.
 *
 * API: Volver.alInicio(), Volver.revisar().
 * Atajo de teclado: Alt+Inicio (Alt+Home).
 */
const Volver = (() => {
  'use strict';
  let btn = null, timer = 0;

  // Módulos con cerrar() público, del más alto al más bajo.
  const MODULOS = ['SenaSegura', 'Riesgos', 'Lab3D', 'CentroAvisos', 'Mensajero', 'VivaChat', 'Modos'];
  const modulo = (n) => { try { return new Function(`return typeof ${n} !== 'undefined' ? ${n} : null`)(); } catch { return null; } };

  const cabecera = () => document.querySelector('header.barra, .barra');
  const propio = (el) => !!el && (el === btn || btn?.contains(el));
  const ignorable = (el) => !!el && !!el.closest('#toast, .vc-lanzador, [class*="vc-lanz"], .toast');

  /** ¿Hay algo encima de la cabecera? */
  function tapada() {
    const h = cabecera();
    if (!h || h.offsetParent === null && getComputedStyle(h).position !== 'fixed') return true;
    const r = h.getBoundingClientRect();
    if (r.width < 10 || r.height < 10 || r.bottom < 0) return true;
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const puntos = [r.left + Math.min(60, r.width / 4), r.left + r.width / 2];
    return puntos.some((x) => {
      const el = document.elementFromPoint(x, y);
      return el && !h.contains(el) && !propio(el) && !ignorable(el);
    });
  }

  function revisar() {
    if (!btn) return;
    const mostrar = tapada();
    if (mostrar !== !btn.hidden) {
      btn.hidden = !mostrar;
      if (mostrar) { btn.classList.remove('vv-entra'); void btn.offsetWidth; btn.classList.add('vv-entra'); }
    }
  }

  /** Pulsa el botón de cierre de una capa (por su texto o su etiqueta). */
  function cerrarCapa(capa) {
    const cands = [...capa.querySelectorAll('button, [role="button"], a')];
    const b = cands.find((x) => /cerrar|close|salir|volver|ya pasó|✕|×/i.test(`${x.getAttribute('aria-label') || ''} ${x.title || ''} ${x.textContent || ''}`));
    if (b) { b.click(); return true; }
    return false;
  }

  function alInicio() {
    // 1. Capas de emergencia de SeñaSegura (las más altas).
    document.querySelector('#ssGrande [data-g="cerrar"]')?.click();
    if (document.getElementById('ssAlerta')) { const ss = modulo('SenaSegura'); ss?.cerrarAlerta ? ss.cerrarAlerta() : document.querySelector('#ssAlerta [data-al="ok"]')?.click(); }
    // 2. Diálogos nativos abiertos.
    document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch { d.removeAttribute('open'); } });
    // 3. Módulos con cerrar().
    for (const n of MODULOS) { const m = modulo(n); try { m?.cerrar?.(); } catch (e) { console.warn('Volver:', n, e); } }
    // 4. Lo que todavía tape la cabecera: busca su botón de cierre (hasta 4 capas).
    for (let i = 0; i < 4 && tapada(); i++) {
      const h = cabecera(); if (!h) break;
      const r = h.getBoundingClientRect();
      let el = document.elementFromPoint(r.left + r.width / 2, Math.max(0, r.top + r.height / 2));
      if (!el || h.contains(el) || propio(el)) break;
      while (el.parentElement && el.parentElement !== document.body) el = el.parentElement;
      if (!cerrarCapa(el)) { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
      if (tapada() && el.isConnected && !cerrarCapa(el)) break;
    }
    // 5. Pantalla principal: modo Ciudadano.
    document.querySelector('.modo[data-modo="ciudadano"], [role="tab"][data-modo="ciudadano"]')?.click();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    setTimeout(revisar, 120);
  }

  function iniciar() {
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'vvInicio'; btn.className = 'vv-inicio'; btn.hidden = true;
    btn.innerHTML = '<span aria-hidden="true">⌂</span> Inicio';
    btn.title = 'Volver a la pantalla principal (Alt+Inicio)';
    btn.setAttribute('aria-label', 'Volver a la pantalla principal');
    btn.addEventListener('click', alInicio);
    document.body.appendChild(btn);
    addEventListener('keydown', (e) => { if (e.altKey && e.key === 'Home') { e.preventDefault(); alInicio(); } });
    const ciclo = () => { if (!document.hidden) revisar(); };
    timer = setInterval(ciclo, 700);
    document.addEventListener('click', () => setTimeout(revisar, 80), true);
    setTimeout(revisar, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  return { alInicio, revisar, tapada };
})();
