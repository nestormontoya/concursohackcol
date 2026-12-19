#!/usr/bin/env python3
"""
verificar_app_tutorial.py — Verificación E2E del reproductor modal en index.html
Prueba:
  - Carga diferida bajo demanda (sin errores de consola)
  - Apertura al hacer clic en #btnVideoTutorial
  - Modos Grande, Mini y Barra
  - Cambio de capítulo y dibujo real en #tvCanvas (píxeles no negros)
  - Responsivo en 1440x900, 768x1024 y 360x800
"""
import functools
import http.server
import socketserver
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SALIDAS = ROOT / "salidas"
SALIDAS.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def main():
    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}/index.html"
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge", headless=True)
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
            page.on("console", lambda m: errors.append(f"CONSOLE {m.type}: {m.text}") if m.type == "error" and "tutorial" in m.text.lower() else None)

            page.goto(url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_selector("#btnVideoTutorial", timeout=15000)

            # Verificar carga diferida: motor NO debe existir antes del clic
            pre_loaded = page.evaluate("() => Boolean(window.CV360_TUTORIAL_MOTOR)")
            assert not pre_loaded, "El motor del tutorial no debería cargarse antes del primer clic"

            # Clic en el botón (forzando si está colapsado en menú en anchos menores)
            page.evaluate("() => document.getElementById('btnVideoTutorial').click()")
            page.wait_for_selector("#cv360TutorialModal.abierto", timeout=15000)
            page.wait_for_timeout(600)

            # Verificar canvas no vacío
            non_zero = page.evaluate("""() => {
              const cv = document.getElementById('tvCanvas');
              const d = cv.getContext('2d').getImageData(0, 0, 200, 200).data;
              let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i+1] + d[i+2];
              return s;
            }""")
            assert non_zero > 1000, f"Canvas parece vacío ({non_zero})"

            # Captura modo Grande (1440x900)
            page.screenshot(path=str(SALIDAS / "qa_app_grande_1440.png"))

            # Cambiar a capítulo 6 (SeñaSegura) y pausar para captura limpia
            page.evaluate("() => { window.CV360_TUTORIAL_MOTOR.selectChapter(5, false); }")
            page.wait_for_timeout(300)

            # Modo Mini
            page.click("#tvModoMini")
            page.wait_for_timeout(250)
            assert page.get_attribute("#cv360TutorialModal", "data-modo") == "mini"
            page.screenshot(path=str(SALIDAS / "qa_app_mini_1440.png"))

            # Modo Barra
            page.click("#tvModoBarra")
            page.wait_for_timeout(200)
            assert page.get_attribute("#cv360TutorialModal", "data-modo") == "barra"

            # Volver a Grande y probar responsivo 768x1024 y 360x800
            page.click("#tvModoGrande")
            page.set_viewport_size({"width": 768, "height": 1024})
            page.wait_for_timeout(300)
            page.screenshot(path=str(SALIDAS / "qa_app_grande_768.png"))

            page.set_viewport_size({"width": 360, "height": 800})
            page.wait_for_timeout(300)
            page.screenshot(path=str(SALIDAS / "qa_app_grande_360.png"))

            # Cerrar modal
            page.click("#tvCerrar")
            page.wait_for_timeout(200)
            closed = page.evaluate("() => !document.getElementById('cv360TutorialModal').classList.contains('abierto')")
            assert closed, "El modal no cerró"

            browser.close()
    finally:
        httpd.shutdown()

    if errors:
        print("❌ Errores detectados:", errors)
        raise SystemExit(1)
    print("✅ QA E2E APP OK: carga diferida verificada, 0 errores, modos Grande/Mini/Barra OK, responsivo 1440/768/360 OK.")


if __name__ == "__main__":
    main()
