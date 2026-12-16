#!/usr/bin/env python3
"""compose.py sahneler.json çıktı.mp4 — Chrome pencere kayıtlarından App Review videosu kurar.
sahneler.json: {"page_width","page_height","bar":[y,yükseklik,genişlik],"segments":[[kaynak, başlangıç, bitiş, sayfa_üstü_y, "caption"], ...]}
Yalnız adres satırı ve sayfa görünür (diğer sekmeler ve yer imleri kırpılır), altta İngilizce altyazı, ses yok, 1920x1080.
Tek kullanımlık kod taşıyan adreslerin göründüğü saniyeler segment dışında bırakılmalıdır."""
import json, os, subprocess, sys, tempfile
s = json.load(open(sys.argv[1])); out = sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__)); tmp = tempfile.mkdtemp()
CAP = 96; W, H = s["page_width"], s["page_height"]; by, bh, bw = s["bar"]
parts = []
for i, (src, a, b, top, text) in enumerate(s["segments"]):
    png, part = f"{tmp}/{i}.png", f"{tmp}/{i}.mp4"
    subprocess.run([f"{here}/caption", "1920", str(CAP), text, png], check=True)
    f = (f"[0:v]fps=30,split[x][y];[x]crop={bw}:{bh}:0:{by},pad={W}:{bh}:0:0:color=white[u];[y]crop={W}:{H}:0:{top}[p];"
         f"[u][p]vstack,scale=1920:{1080-CAP}:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:0:color=0x121212[v];[v][1]overlay=0:{1080-CAP},tpad=stop_mode=clone:stop_duration=20,trim=duration={b-a},setpts=PTS-STARTPTS")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-t", str(b - a), "-i", src, "-i", png, "-filter_complex", f, "-an", "-r", "30", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", part], check=True)
    parts.append(part)
open(f"{tmp}/l.txt", "w").write("".join(f"file '{p}'\n" for p in parts))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{tmp}/l.txt", "-c", "copy", "-movflags", "+faststart", out], check=True)
