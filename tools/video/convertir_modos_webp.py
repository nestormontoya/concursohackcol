#!/usr/bin/env python3
"""Convierte Educativo/Científico y renderiza la lámina vectorial Docente en WebP (< 200 KB)."""
from pathlib import Path
from PIL import Image, ImageOps
from playwright.sync_api import sync_playwright

SRC = Path(r"C:\Users\nesto\.gemini\antigravity\brain\6da0a7f2-0b40-4f50-9e7e-2f2bc1022ee4")
DST = Path(r"C:\Users\nesto\Desktop\proyectoHackathon\assets\ilustraciones\modos")
DST.mkdir(parents=True, exist_ok=True)

for src_name, dst_name in [
    ("andes_diorama_hero_1797705950950.jpg", "educativo-atmosfera-sismos.webp"),
    ("andean_subduction_cutaway_1797705952711.jpg", "cientifico-subduccion-datos.webp"),
]:
    im = Image.open(SRC / src_name).convert("RGB")
    im = ImageOps.fit(im, (1536, 864), method=Image.Resampling.LANCZOS)
    out = DST / dst_name
    for q in (88, 84, 80, 76, 72):
        im.save(out, "WEBP", quality=q, method=6)
        if out.stat().st_size < 200 * 1024:
            break
    print(f"OK {dst_name:34s} 1536x864  q={q}  {out.stat().st_size/1024:6.1f} KB")

html = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><style>
body{margin:0;width:1536px;height:864px;background:radial-gradient(circle at 20% 20%,#113049 0%,#081929 58%,#061320 100%);font-family:Inter,Segoe UI,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;justify-content:space-between;padding:48px 58px;box-sizing:border-box;overflow:hidden}
.top{display:flex;justify-content:space-between;align-items:center}
.kicker{background:rgba(118,237,219,.14);border:1px solid rgba(118,237,219,.45);color:#76eddb;padding:8px 18px;border-radius:999px;font-weight:700;font-size:15px;letter-spacing:.08em;text-transform:uppercase}
.k2{color:#ffca80;border-color:rgba(255,202,128,.45);background:rgba(255,202,128,.12)}
h1{font-size:44px;margin:14px 0 8px;color:#fff;font-weight:800;letter-spacing:-.02em}
.sub{font-size:20px;color:#94a3b8;margin:0}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:24px;flex:1;align-items:stretch}
.card{background:rgba(12,28,44,.86);border:1.5px solid rgba(118,237,219,.28);border-radius:22px;padding:28px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.card.gold{border-color:rgba(255,202,128,.42)}
.ic{font-size:46px;margin-bottom:10px}
.card h2{font-size:25px;margin:0 0 10px;color:#76eddb}
.card.gold h2{color:#ffca80}
.card p{font-size:17px;line-height:1.5;color:#cbd5e1;margin:0}
.pill{margin-top:18px;padding:10px 14px;border-radius:12px;background:rgba(8,25,41,.9);border:1px solid rgba(148,163,184,.2);font-family:Consolas,monospace;font-size:14.5px;color:#ffca80}
.foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(148,163,184,.2);padding-top:18px;font-size:16px;color:#94a3b8}
.foot strong{color:#76eddb}
</style></head><body>
<div>
  <div class="top"><span class="kicker">Modo Docente · Aula y Comunidad Educativa</span><span class="kicker k2">Cartago Viva 360 IA</span></div>
  <h1>Del dato científico al simulacro escolar inclusivo</h1>
  <p class="sub">Ciclo pedagógico para colegios y universidades de Cartago: observar hoy, practicar con seguridad y evaluar con rigor.</p>
</div>
<div class="grid">
  <div class="card gold"><div><div class="ic">🚦</div><h2>1. Semáforo de la jornada</h2><p>Evalúa en segundos calor, radiación UV (OMS), lluvia, índice ONI y sismos recientes para decidir actividades al aire libre e hidratación.</p></div><div class="pill">Calor ≥ 31 °C · UV ≥ 8 · ONI +2,73 °C</div></div>
  <div class="card"><div><div class="ic">⏱️</div><h2>2. Simulacro inclusivo</h2><p>Cronómetro escolar acoplado a rutas de evacuación y alerta visual SeñaSegura (alto contraste, pictogramas y vibración sin destellos).</p></div><div class="pill">Agáchate · Cúbrete · Sujétate · 123</div></div>
  <div class="card"><div><div class="ic">🎓</div><h2>3. Juegos ICFES y diploma</h2><p>Banco de 200 preguntas en 7 temas, Ruleta del saber, Ahorcado, Escalera, Examen calificable 0–5 y comunicados con revisión humana.</p></div><div class="pill">200 ítems · 181 cálculos verificados</div></div>
</div>
<div class="foot"><span><strong>Nuestro territorio es nuestro laboratorio</strong> · Cartago, Valle del Cauca</span><span>Material educativo · No reemplaza al 123 ni a la UNGRD</span></div>
</body></html>"""

tmp_png = DST / "_tmp_docente.png"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_page(viewport={"width": 1536, "height": 864}, device_scale_factor=1)
    pg.set_content(html)
    pg.screenshot(path=str(tmp_png))
    b.close()

im = Image.open(tmp_png).convert("RGB")
out_doc = DST / "docente-aula-simulacro.webp"
im.save(out_doc, "WEBP", quality=88, method=6)
tmp_png.unlink(missing_ok=True)
print(f"OK docente-aula-simulacro.webp        1536x864  q=88  {out_doc.stat().st_size/1024:6.1f} KB")
