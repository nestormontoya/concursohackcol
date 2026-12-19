#!/usr/bin/env python3
"""
generar_voz.py — Sintetiza la narración neuronal (edge-tts, es-CO-SalomeNeural)
frase por frase desde js/tutorial-video/guion.js, con caché por SHA-1.

Salidas:
  - assets/tutorial-voz/<sha1_12>.mp3 (mono 24 kHz, 48 kbps — compacto para la app)
  - js/tutorial-video/voz.js (mapa { texto_v: ["assets/tutorial-voz/....mp3", duracion_s] })
"""
import asyncio
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "tutorial-voz"
VOZ_JS = ROOT / "js" / "tutorial-video" / "voz.js"
VOICE = "es-CO-SalomeNeural"
RATE = "+2%"


def load_guion():
    cmd = [
        "node", "-e",
        "const {GUION}=require('./js/tutorial-video/guion.js'); console.log(JSON.stringify(GUION));"
    ]
    raw = subprocess.check_output(cmd, cwd=str(ROOT), encoding="utf-8")
    return json.loads(raw)


def probe_duration(path: Path) -> float:
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(path)
    ]
    out = subprocess.check_output(cmd, encoding="utf-8").strip()
    return round(float(out), 3)


async def synth_one(text: str, out_mp3: Path):
    tmp_mp3 = out_mp3.with_suffix(".raw.mp3")
    comm = edge_tts.Communicate(text, VOICE, rate=RATE)
    await comm.save(str(tmp_mp3))
    # Normalizar a mono 24 kHz 48 kbps y recortar silencios extremos
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-i", str(tmp_mp3),
        "-ac", "1", "-ar", "24000", "-b:a", "48k",
        str(out_mp3)
    ])
    tmp_mp3.unlink(missing_ok=True)


async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    guion = load_guion()

    frases = []
    seen = set()
    for cap in guion:
        for b in cap["beats"]:
            txt = b.get("v") or b["t"]
            if txt not in seen:
                seen.add(txt)
                frases.append(txt)

    mapa = {}
    print(f"Sintetizando {len(frases)} frases con {VOICE}...")
    for idx, txt in enumerate(frases, 1):
        h = hashlib.sha1((VOICE + "|" + RATE + "|" + txt).encode("utf-8")).hexdigest()[:12]
        mp3 = OUT_DIR / f"{h}.mp3"
        if not mp3.exists():
            await synth_one(txt, mp3)
            tag = "NEW"
        else:
            tag = "CACHE"
        dur = probe_duration(mp3)
        rel = f"assets/tutorial-voz/{h}.mp3"
        mapa[txt] = [rel, dur]
        print(f"  [{idx:02d}/{len(frases):02d}] {tag:5s} {dur:5.2f}s -> {rel}")

    js = (
        "/* voz.js — Mapa autogenerado por tools/video/generar_voz.py */\n"
        "(function(root){\n"
        "  const VOZ = " + json.dumps(mapa, ensure_ascii=False, indent=2) + ";\n"
        "  if (typeof module !== 'undefined' && module.exports) module.exports = VOZ;\n"
        "  if (root) root.CV360_TUTORIAL_VOZ = VOZ;\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )
    VOZ_JS.write_text(js, encoding="utf-8")
    total = sum(v[1] for v in mapa.values())
    print(f"Listo: {VOZ_JS} ({len(mapa)} clips, {total:.1f} s de voz pura).")


if __name__ == "__main__":
    asyncio.run(main())
