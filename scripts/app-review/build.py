#!/usr/bin/env python3
"""build.py ham.mov sahneler.json çıktı.mp4 — kaydı 1920x1080'e sığdırır, altına İngilizce altyazı şeridi koyar, sesi atar.
sahneler.json: [[başlangıç_sn, bitiş_sn, "caption"], ...]; "cuts": çıkarılacak aralıklar (ör. şifre yazılan bölüm)."""
import json, subprocess, sys, os, tempfile
raw, spec, out = sys.argv[1:4]
s = json.load(open(spec)); caps = s["captions"]; cuts = s.get("cuts", [])
here = os.path.dirname(os.path.abspath(__file__)); tmp = tempfile.mkdtemp()
BAR = 96; inputs = ["-i", raw]
f = f"[0:v]fps=30,scale=1920:{1080-BAR}:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:0:color=0x121212[v0]"
for i, (a, b, text) in enumerate(caps, 1):
    png = f"{tmp}/{i}.png"; subprocess.run([f"{here}/caption", "1920", str(BAR), text, png], check=True)
    inputs += ["-i", png]
    f += f";[v{i-1}][{i}:v]overlay=0:{1080-BAR}:enable='between(t,{a},{b})'[v{i}]"
last = f"[v{len(caps)}]"
if cuts:
    keep = "*".join(f"not(between(t,{a},{b}))" for a, b in cuts)
    f += f";{last}select='{keep}',setpts=N/30/TB[vo]"; last = "[vo]"
subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", f, "-map", last, "-an", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], check=True)
