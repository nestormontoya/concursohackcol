#!/usr/bin/env python3
"""
render_mp4.py — Compilador paralelo de Video Tutorial 1080p (Playwright Edge + FFmpeg)
Cartago Viva 360 IA · Método Maestro Néstor Montoya

Modos:
  python tools/video/render_mp4.py --solo-hojas   -> Hojas de contacto 5x3 con línea roja y=595
  python tools/video/render_mp4.py --corto        -> Prueba corta (Cap 1) + volumedetect
  python tools/video/render_mp4.py                -> MP4 completo 1920x1080 H.264 + AAC + capítulos + .srt + HTML (4 workers en paralelo)
"""
import argparse
import base64
import concurrent.futures
import functools
import http.server
import os
import shutil
import socketserver
import subprocess
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SALIDAS = ROOT / "salidas"
FPS = 12
W_OUT, H_OUT = 1920, 1080


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_local_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def fmt_srt_time(sec: float) -> str:
    ms = int(round(max(0.0, sec) * 1000))
    h = ms // 3600000
    m = (ms % 3600000) // 60000
    s = (ms % 60000) // 1000
    r = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{r:03d}"


def fmt_yt_time(sec: float) -> str:
    s = int(round(max(0.0, sec)))
    m, r = divmod(s, 60)
    return f"{m:02d}:{r:02d}"


def build_chapter_audio(cap_info, out_wav: Path):
    dur = cap_info["dur"]
    spans = cap_info["spans"]
    inputs = ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=44100:cl=mono"]
    filter_parts = []
    mix_labels = ["[0:a]"]
    valid_idx = 1
    for sp in spans:
        arch = sp.get("archivo")
        if not arch:
            continue
        p = ROOT / arch
        if not p.exists():
            continue
        inputs += ["-i", str(p)]
        delay_ms = int(round(sp["inicio"] * 1000))
        lbl = f"[a{valid_idx}]"
        filter_parts.append(f"[{valid_idx}:a]aresample=44100,adelay={delay_ms}|{delay_ms}{lbl}")
        mix_labels.append(lbl)
        valid_idx += 1

    if valid_idx == 1:
        subprocess.check_call(["ffmpeg", "-y", "-v", "error"] + inputs + ["-c:a", "pcm_s16le", str(out_wav)])
        return

    fc = ";".join(filter_parts) + f";{''.join(mix_labels)}amix=inputs={valid_idx}:duration=first:normalize=0,loudnorm=I=-19:TP=-1.5:LRA=9[out]"
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        *inputs,
        "-filter_complex", fc,
        "-map", "[out]",
        "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le",
        str(out_wav)
    ])


def render_single_chapter_worker(args_tuple):
    ci, dur, url, out_video_str = args_tuple
    t0 = time.time()
    n_frames = int(round(dur * FPS))
    ff_cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "image2pipe", "-vcodec", "mjpeg", "-r", str(FPS), "-i", "-",
        "-vf", f"scale={W_OUT}:{H_OUT}:flags=lanczos",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        out_video_str
    ]
    proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
        page.goto(url, wait_until="networkidle")
        page.wait_for_function("() => window.__CV360_GRABAR__ && window.__CV360_GRABAR__.ready === true", timeout=20000)
        for fi in range(n_frames):
            lt = fi / FPS
            b64 = page.evaluate(
                "([ci, lt]) => { window.__CV360_GRABAR__.render(ci, lt, false); return document.getElementById('c').toDataURL('image/jpeg', 0.90).slice(23); }",
                [ci, lt]
            )
            proc.stdin.write(base64.b64decode(b64))
        browser.close()
    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"FFmpeg falló en capítulo {ci+1} (código {ret})")
    return ci, n_frames, time.time() - t0


def generar_hojas_contacto(url, timelines):
    SALIDAS.mkdir(parents=True, exist_ok=True)
    tmp = SALIDAS / "_tmp_hojas"
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
        page.goto(url, wait_until="networkidle")
        page.wait_for_function("() => window.__CV360_GRABAR__ && window.__CV360_GRABAR__.ready === true", timeout=20000)
        idx_f = 1
        for ci, tl in enumerate(timelines):
            dur = tl["dur"]
            for frac in (0.18, 0.52, 0.84):
                lt = dur * frac
                page.evaluate("([ci, lt]) => window.__CV360_GRABAR__.render(ci, lt, true)", [ci, lt])
                page.screenshot(path=str(tmp / f"f_{idx_f:03d}.png"))
                idx_f += 1
        browser.close()

    for half, start_n in ((1, 1), (2, 16)):
        out_img = SALIDAS / f"hoja_contacto_{half}.png"
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error",
            "-start_number", str(start_n),
            "-i", str(tmp / "f_%03d.png"),
            "-vf", "scale=480:270,tile=5x3:padding=6:margin=6:color=#07111a",
            "-frames:v", "1", "-update", "1",
            str(out_img)
        ])
        print(f"Hoja de contacto generada: {out_img}", flush=True)

    shutil.rmtree(tmp, ignore_errors=True)


def write_download_html(caps):
    items_html = []
    offset = 0.0
    for ci, tl in enumerate(caps):
        t_sec = int(round(offset))
        items_html.append(
            f'<li><button type="button" onclick="irA({t_sec})">'
            f'<span>{fmt_yt_time(offset)}</span> <strong>{ci+1}. {tl["ch"]}</strong></button></li>'
        )
        offset += tl["dur"]

    html = f"""<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Video Tutorial 1080p · Cartago Viva 360 IA</title>
  <style>
    body {{ margin:0; font-family:Inter,system-ui,sans-serif; background:#0b1620; color:#e2e8f0; padding:24px; }}
    .wrap {{ max-width:1100px; margin:auto; }}
    h1 {{ margin:0 0 8px; font-size:24px; }}
    p {{ color:#94a3b8; margin:0 0 18px; }}
    video {{ width:100%; border-radius:14px; border:1px solid rgba(45,212,191,.35); background:#000; }}
    .caps {{ list-style:none; padding:0; display:grid; grid-template-columns:repeat(auto-fit,minmax(290px,1fr)); gap:8px; margin-top:18px; }}
    .caps button {{ width:100%; text-align:left; padding:10px 12px; border-radius:10px; border:1px solid rgba(148,163,184,.2); background:#0f1f2e; color:#e2e8f0; cursor:pointer; }}
    .caps button:hover {{ border-color:#2dd4bf; background:#142b3f; }}
    .caps span {{ font-family:monospace; color:#5eead4; margin-right:8px; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>🎬 Video Tutorial · Cartago Viva 360 IA (1080p)</h1>
    <p>TutAIna Hackathon Cartago 2026 · Narrado con voz neuronal colombiana (es-CO-SalomeNeural), subtítulos integrados y 10 capítulos navegables.</p>
    <video id="vid" controls preload="metadata" src="Cartago_Viva_360_IA_Tutorial_1080p.mp4"></video>
    <ul class="caps">{"".join(items_html)}</ul>
  </div>
  <script>
    function irA(seg) {{
      const v = document.getElementById('vid');
      v.currentTime = seg + 0.4;
      v.play();
    }}
  </script>
</body>
</html>"""
    out_html = SALIDAS / "ver_tutorial.html"
    out_html.write_text(html, encoding="utf-8")
    print(f"✅ Página de visualización/descarga: {out_html}", flush=True)


def render_video_parallel(url, timelines, max_caps=None, workers=4, out_name="Cartago_Viva_360_IA_Tutorial_1080p.mp4"):
    SALIDAS.mkdir(parents=True, exist_ok=True)
    caps = timelines[:max_caps] if max_caps else timelines
    tmp_dir = SALIDAS / "_tmp_render"
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir)
    tmp_dir.mkdir(parents=True)

    # 1. Audio por capítulo + SRT + metadatos de capítulos
    wavs = []
    srt_lines = []
    yt_lines = []
    meta_lines = [
        ";FFMETADATA1",
        "title=Cartago Viva 360 IA — Video Tutorial Completo",
        "artist=Cartago Viva 360 IA · TutAIna Hackathon 2026"
    ]
    offset = 0.0
    srt_idx = 1

    for ci, tl in enumerate(caps):
        dur = tl["dur"]
        w_path = tmp_dir / f"cap_{ci:02d}.wav"
        build_chapter_audio(tl, w_path)
        wavs.append(w_path)

        start_ms = int(round(offset * 1000))
        end_ms = int(round((offset + dur) * 1000))
        meta_lines += [
            "[CHAPTER]",
            "TIMEBASE=1/1000",
            f"START={start_ms}",
            f"END={end_ms}",
            f"title={ci+1}. {tl['ch']}"
        ]
        yt_lines.append(f"{fmt_yt_time(offset)} {ci+1}. {tl['ch']}")

        for sp in tl["spans"]:
            srt_lines.append(str(srt_idx))
            srt_lines.append(f"{fmt_srt_time(offset + sp['inicio'])} --> {fmt_srt_time(offset + sp['fin'] - 0.1)}")
            srt_lines.append(sp["t"])
            srt_lines.append("")
            srt_idx += 1

        offset += dur

    concat_a = tmp_dir / "audio_list.txt"
    concat_a.write_text("\n".join(f"file '{w.as_posix()}'" for w in wavs), encoding="utf-8")
    full_wav = tmp_dir / "full_audio.wav"
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-f", "concat", "-safe", "0", "-i", str(concat_a),
        "-c:a", "pcm_s16le", str(full_wav)
    ])

    meta_file = tmp_dir / "chapters.ffmeta"
    meta_file.write_text("\n".join(meta_lines) + "\n", encoding="utf-8")

    if not max_caps:
        (SALIDAS / "Cartago_Viva_360_IA_Tutorial.srt").write_text("\n".join(srt_lines), encoding="utf-8")
        (SALIDAS / "capitulos.txt").write_text("\n".join(yt_lines) + "\n", encoding="utf-8")

    # 2. Render paralelo de video de cada capítulo (H.264 1080p)
    jobs = [(ci, tl["dur"], url, str(tmp_dir / f"cap_{ci:02d}.mp4")) for ci, tl in enumerate(caps)]
    t0 = time.time()
    print(f"Renderizando {len(caps)} capítulos ({offset:.1f} s) en paralelo con {min(workers, len(caps))} workers @ {FPS} fps -> 1080p...", flush=True)

    with concurrent.futures.ProcessPoolExecutor(max_workers=min(workers, len(caps))) as ex:
        futs = [ex.submit(render_single_chapter_worker, j) for j in jobs]
        for fut in concurrent.futures.as_completed(futs):
            ci, nf, dt = fut.result()
            print(f"  ✓ Cap {ci+1:02d}/{len(caps):02d} listo ({nf} frames en {dt:.1f}s)", flush=True)

    # 3. Concatenar videos (stream copy instantáneo) + mux con audio AAC + metadatos de capítulos
    concat_v = tmp_dir / "video_list.txt"
    concat_v.write_text("\n".join(f"file '{(tmp_dir / f'cap_{ci:02d}.mp4').as_posix()}'" for ci in range(len(caps))), encoding="utf-8")

    out_mp4 = SALIDAS / out_name
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-f", "concat", "-safe", "0", "-i", str(concat_v),
        "-i", str(full_wav),
        "-i", str(meta_file),
        "-map", "0:v", "-map", "1:a", "-map_metadata", "2",
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        str(out_mp4)
    ])

    vd = subprocess.run(
        ["ffmpeg", "-i", str(out_mp4), "-af", "volumedetect", "-f", "null", "NUL" if os.name == "nt" else "/dev/null"],
        capture_output=True, text=True
    )
    for line in vd.stderr.splitlines():
        if "mean_volume" in line or "max_volume" in line:
            print("  Audio:", line.strip(), flush=True)

    shutil.rmtree(tmp_dir, ignore_errors=True)
    size_mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"✅ MP4 completo generado en {time.time()-t0:.1f}s: {out_mp4} ({size_mb:.2f} MB)", flush=True)

    if not max_caps:
        write_download_html(caps)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--solo-hojas", action="store_true")
    parser.add_argument("--corto", action="store_true")
    parser.add_argument("--workers", type=int, default=1)
    args = parser.parse_args()

    httpd, port = start_local_server()
    url = f"http://127.0.0.1:{port}/tools/video/grabar.html"
    try:
        # Leer timelines una vez
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge", headless=True)
            page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            page.goto(url, wait_until="networkidle")
            page.wait_for_function("() => window.__CV360_GRABAR__ && window.__CV360_GRABAR__.ready === true", timeout=20000)
            timelines = page.evaluate("() => window.__CV360_GRABAR__.timelines")
            browser.close()

        if args.solo_hojas:
            generar_hojas_contacto(url, timelines)
        elif args.corto:
            render_video_parallel(url, timelines, max_caps=1, workers=1, out_name="prueba_corta_cap01.mp4")
        else:
            render_video_parallel(url, timelines, max_caps=None, workers=args.workers, out_name="Cartago_Viva_360_IA_Tutorial_1080p.mp4")
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
