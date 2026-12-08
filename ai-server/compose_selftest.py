"""
compose.py için uçtan uca yerel deneme — GPU/model GEREKMEZ.
Sahte spiker videosu, haber görselleri, konuşma benzeri sesler ve karakter çizimleri üretip
build_sunum ve build_skec'i çalıştırır; çıktıyı ffprobe ile denetler.

Kullanım: python compose_selftest.py <çıktı_klasörü>
"""
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw

import compose as C


def fake_wav(path, seconds, freq):
    # konuşma benzeri: hece hızında genliği dalgalanan ton
    expr = f"0.5*sin(2*PI*{freq}*t)*(0.55+0.45*sin(2*PI*3.3*t))"
    C.run_ff(["-f", "lavfi", "-i", f"aevalsrc='{expr}':s={C.SR}:d={seconds}", "-ac", "1", "-ar", str(C.SR), "-c:a", "pcm_s16le", path])
    return path


def fake_presenter(path, seconds):
    im = Image.new("RGB", (480, 832), (30, 50, 90))
    d = ImageDraw.Draw(im)
    d.ellipse((160, 180, 320, 380), fill=(230, 190, 160))
    d.rectangle((120, 380, 360, 832), fill=(20, 20, 30))
    png = path + ".png"
    im.save(png)
    C.run_ff(["-loop", "1", "-t", str(seconds), "-i", png, "-vf", "fps=25,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", path])
    return path


def fake_photo(path, hue):
    im = Image.new("RGB", (1280, 720), (hue, 90, 160 - hue // 2))
    d = ImageDraw.Draw(im)
    for k in range(8):
        d.ellipse((k * 150, 200 + (k % 3) * 80, k * 150 + 220, 420 + (k % 3) * 80), outline=(255, 255, 255), width=6)
    im.save(path, quality=90)
    return path


def fake_sprite(path, expr, mouth, body):
    im = Image.new("RGB", (768, 1152), (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.ellipse((234, 80, 534, 380), outline=(0, 0, 0), width=10)  # baş
    d.line((384, 380, 384, 800), fill=(0, 0, 0), width=10)
    d.line((384, 800, 264, 1100), fill=(0, 0, 0), width=10)
    d.line((384, 800, 504, 1100), fill=(0, 0, 0), width=10)
    d.line((384, 480, 214 + body, 680), fill=(0, 0, 0), width=10)
    d.line((384, 480, 554 - body, 680), fill=(0, 0, 0), width=10)
    eye = {"saskin": 26, "kizgin": 10}.get(expr, 16)
    d.ellipse((320 - eye, 200 - eye, 320 + eye, 200 + eye), fill=(0, 0, 0))
    d.ellipse((448 - eye, 200 - eye, 448 + eye, 200 + eye), fill=(0, 0, 0))
    if mouth == "open":
        d.ellipse((350, 270, 418, 340), outline=(0, 0, 0), width=8)
    elif expr == "mutlu":
        d.arc((330, 250, 438, 320), 20, 160, fill=(0, 0, 0), width=8)
    elif expr == "uzgun":
        d.arc((330, 290, 438, 360), 200, 340, fill=(0, 0, 0), width=8)
    else:
        d.line((340, 300, 428, 300), fill=(0, 0, 0), width=8)
    im.save(path)
    return path


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", path], capture_output=True, text=True)
    return json.loads(out.stdout)


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    tmp = os.path.join(out_dir, "tmp")
    os.makedirs(tmp, exist_ok=True)

    # ── SUNUM ──
    texts = [
        ("spiker", "İyi akşamlar. Kentte gece saatlerinde etkili olan sağanak, birçok mahallede su baskınlarına yol açtı."),
        ("gorsel", "Ekipler sabaha kadar bodrum katlarda biriken suyu tahliye etti."),
        ("bolunmus", "Meteoroloji, yağışların hafta sonuna kadar aralıklarla süreceğini açıkladı."),
        ("gorsel", "Vatandaşlar, dere yataklarından uzak durmaları konusunda uyarıldı."),
        ("spiker", "Gelişmeleri takip etmeye devam edeceğiz."),
    ]
    beats = []
    for i, (layout, text) in enumerate(texts):
        dur = round(len(text) / 15.0, 2)
        wav = fake_wav(f"{tmp}/b{i}.wav", dur, 180 + 20 * i)
        beats.append({"layout": layout, "text": text, "wav": wav, "dur": C.wav_seconds(wav), "image": None, "presenter": None})
    offs, ptotal = C.plan_presenter(beats)
    pv = fake_presenter(f"{tmp}/spiker.mp4", ptotal + 1)
    for i, b in enumerate(beats):
        if i in offs:
            b["presenter"] = (pv, offs[i])
        if b["layout"] in ("gorsel", "bolunmus"):
            b["image"] = fake_photo(f"{tmp}/foto{i}.jpg", 40 + 40 * i)
    total = C.build_sunum(beats, tmp, f"{out_dir}/sunum.mp4", f"{out_dir}/sunum.srt", headline="Kentte sağanak hayatı felç etti", name="Selin", tag="Gündem", accent="#e31b23")
    p = probe(f"{out_dir}/sunum.mp4")
    print("sunum:", round(total, 2), "sn ·", p)

    # ── SKEÇ ──
    sprites = []
    for ci in range(2):
        s = {}
        for e in ("normal", "mutlu", "saskin", "kizgin"):
            s[e] = {m: fake_sprite(f"{tmp}/k{ci}_{e}_{m}.png", e, m, 40 * ci) for m in ("closed", "open")}
        sprites.append(s)
    lines_src = [
        (0, "Bu sabah otobüs yine on dakika geç geldi!", "kizgin"),
        (1, "Sen de her gün aynı şeyi söylüyorsun ama.", "mutlu"),
        (0, "Çünkü her gün aynı şey oluyor!", "saskin"),
        (1, "O zaman yarın yürüyelim, hem spor olur.", "mutlu"),
    ]
    lines = []
    for i, (spk, text, expr) in enumerate(lines_src):
        raw = fake_wav(f"{tmp}/l{i}_raw.wav", round(len(text) / 14.0, 2), 150 + 90 * spk)
        wav = C.to_pcm(raw, f"{tmp}/l{i}.wav", tone="ince" if spk == 1 else None)
        lines.append({"speaker": spk, "text": text, "expression": expr, "wav": wav})
    total = C.build_skec(lines, sprites, tmp, f"{out_dir}/skec.mp4", f"{out_dir}/skec.srt", title="Sabah otobüsü")
    p = probe(f"{out_dir}/skec.mp4")
    print("skec:", round(total, 2), "sn ·", p)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/compose-test")
