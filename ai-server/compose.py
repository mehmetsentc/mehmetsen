"""
NaHaber AI Stüdyo — dikey (1080×1920) video birleştirme: SPİKERLİ SUNUM ve ÇİZGİ SKEÇ.

Bu modül model çalıştırmaz (GPU yok): yalnız PIL + ffmpeg. Worker modelleri (seslendirme, avatar, görsel)
çalıştırıp ses/görsel/video dosyalarını verir, burada sahneler dizilir. Böylece yerelde sahte girdilerle
uçtan uca denenebilir (bkz. compose_selftest.py).

Güvenli alan (TikTok / Reels arayüzü): üst ~130 px, alt ~380 px, sağ ~130 px (y 900–1500 arası) yazı konmaz.
"""
import math
import os
import re
import subprocess
import wave

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1080, 1920, 25
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, "fonts")
LOGO = os.path.join(HERE, "assets", "logo.png")
NAVY = (11, 22, 48)
RED = (227, 27, 35)
SR = 44100

CTA_TEXT = "Daha fazlası için bizi takip etmeyi unutmayın"
AI_NOTE_SUNUM = "Sunucu ve görseller yapay zekâ ile üretilmiştir"
AI_NOTE_SKEC = "Yapay zekâ ile üretilmiştir"


def ffmpeg_bin():
    return os.environ.get("FFMPEG_PATH") or "ffmpeg"


def run_ff(args):
    r = subprocess.run([ffmpeg_bin(), "-y", "-loglevel", "error", *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg hatası: {r.stderr.strip()[-600:]}")


def tr_upper(s):
    """Türkçe büyük harf (i → İ, ı → I)."""
    return (s or "").replace("i", "İ").replace("ı", "I").upper()


def hex_rgb(h, default=RED):
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", (h or "").strip())
    if not m:
        return default
    v = m.group(1)
    return tuple(int(v[i : i + 2], 16) for i in (0, 2, 4))


_fonts = {}


def font(name, size):
    k = (name, size)
    if k not in _fonts:
        _fonts[k] = ImageFont.truetype(os.path.join(FONT_DIR, f"{name}.ttf"), size)
    return _fonts[k]


def text_w(fnt, s):
    if not s:
        return 0
    b = fnt.getbbox(s)
    return b[2] - b[0]


def wrap(text, fnt, max_w):
    """Kelime kelime satıra böler (tek kelime sığmıyorsa olduğu gibi kalır)."""
    lines, cur = [], ""
    for word in text.split():
        t = f"{cur} {word}".strip()
        if not cur or text_w(fnt, t) <= max_w:
            cur = t
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def fit(text, name, size, max_w, max_lines, min_size=28):
    """Metni en çok max_lines satıra sığacak en büyük punto ile böler."""
    s = size
    while s > min_size:
        f = font(name, s)
        ln = wrap(text, f, max_w)
        if len(ln) <= max_lines and all(text_w(f, x) <= max_w for x in ln):
            return f, ln
        s -= 2
    f = font(name, min_size)
    ln = wrap(text, f, max_w)
    if len(ln) > max_lines:
        ln = ln[:max_lines]
        ln[-1] = ln[-1].rstrip(".,;:") + "…"
    return f, ln


# ───────── altyazı parçaları ─────────


def caption_chunks(text, max_chars=34, max_words=7):
    """Konuşma metnini ekranda okunacak kısa parçalara böler (noktalama yerlerinden tercihen)."""
    words = (text or "").split()
    out, cur = [], []
    for w in words:
        cand = " ".join(cur + [w])
        if cur and (len(cand) > max_chars or len(cur) >= max_words):
            out.append(" ".join(cur))
            cur = [w]
        else:
            cur.append(w)
        if cur and re.search(r"[.!?…;:]$", w) and len(" ".join(cur)) >= max_chars * 0.45:
            out.append(" ".join(cur))
            cur = []
    if cur:
        out.append(" ".join(cur))
    return out


def timed_chunks(text, dur, start=0.0, **kw):
    """Parçalara süreyi uzunluklarına göre paylaştırır → [(başla, bitir, metin)]."""
    parts = caption_chunks(text, **kw)
    if not parts:
        return []
    tot = sum(len(p) for p in parts) or 1
    out, a = [], start
    for p in parts:
        b = a + dur * len(p) / tot
        out.append((round(a, 3), round(b, 3), p))
        a = b
    return out


def srt_time(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(items, path):
    with open(path, "w", encoding="utf-8") as f:
        for i, (a, b, t) in enumerate(items, 1):
            f.write(f"{i}\n{srt_time(a)} --> {srt_time(b)}\n{t}\n\n")


# ───────── katmanlar (saydam PNG) ─────────


def blank():
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def draw_outlined(d, xy, s, fnt, fill=(255, 255, 255), stroke=(0, 0, 0), sw=6, anchor="ma"):
    d.text(xy, s, font=fnt, fill=fill, stroke_width=sw, stroke_fill=stroke, anchor=anchor)


def caption_layer(text, y_center, style="haber"):
    """haber: iki satır kalın beyaz, gölgeli. skec: tek satır, kalın siyah kontur."""
    im = blank()
    if style == "skec":
        f, ln = fit(text, "Baloo2-ExtraBold", 66, W - 180, 1, 40)
        d = ImageDraw.Draw(im)
        draw_outlined(d, (W // 2, y_center), ln[0], f, fill=(255, 255, 255), stroke=(0, 0, 0), sw=5, anchor="mm")
        return im
    f, ln = fit(text, "Inter-ExtraBold", 70, W - 200, 2, 44)
    lh = int(f.size * 1.18)
    top = y_center - lh * len(ln) // 2
    shadow = blank()
    ds = ImageDraw.Draw(shadow)
    for i, s in enumerate(ln):
        ds.text((W // 2 + 3, top + i * lh + 5), s, font=f, fill=(0, 0, 0, 200), anchor="ma")
    im = Image.alpha_composite(im, shadow.filter(ImageFilter.GaussianBlur(6)))
    d = ImageDraw.Draw(im)
    for i, s in enumerate(ln):
        draw_outlined(d, (W // 2, top + i * lh), s, f, sw=4)
    return im


def lower_third_layer(name, role, accent):
    """İsim alt bandı: sol altta, güvenli alan içinde (y ~1380–1520)."""
    im = blank()
    d = ImageDraw.Draw(im)
    fn, fr = font("Inter-ExtraBold", 54), font("Inter-Medium", 34)
    w = max(text_w(fn, name), text_w(fr, role)) + 90
    x0, y0 = 56, 1380
    d.rectangle((x0, y0, x0 + 14, y0 + 140), fill=accent + (255,))
    d.rectangle((x0 + 14, y0, x0 + w, y0 + 82), fill=(255, 255, 255, 245))
    d.text((x0 + 44, y0 + 41), name, font=fn, fill=NAVY + (255,), anchor="lm")
    d.rectangle((x0 + 14, y0 + 82, x0 + w - 40, y0 + 140), fill=NAVY + (235,))
    d.text((x0 + 44, y0 + 111), role, font=fr, fill=(255, 255, 255, 255), anchor="lm")
    return im


def band_layer(headline, accent, y_center=960):
    """Bölünmüş ekranda iki yarının arasındaki renkli manşet bandı."""
    im = blank()
    d = ImageDraw.Draw(im)
    f, ln = fit(tr_upper(headline), "Inter-ExtraBold", 54, W - 140, 2, 34)
    lh = int(f.size * 1.15)
    hh = lh * len(ln) + 44
    y0 = y_center - hh // 2
    d.rectangle((0, y0, W, y0 + hh), fill=accent + (255,))
    d.rectangle((0, y0 + hh, W, y0 + hh + 8), fill=NAVY + (255,))
    for i, s in enumerate(ln):
        d.text((W // 2, y0 + 22 + i * lh), s, font=f, fill=(255, 255, 255, 255), anchor="ma")
    return im


def chrome_layer(tag, note, accent, logo=True):
    """Sabit katman: logo (sağ üst), kategori etiketi (sol üst, «çıkartma»), yapay zekâ notu."""
    im = blank()
    d = ImageDraw.Draw(im)
    if logo and os.path.exists(LOGO):
        lg = Image.open(LOGO).convert("RGBA").resize((116, 116), Image.LANCZOS)
        im.alpha_composite(lg, (W - 116 - 56, 150))
    y = 160
    if tag:
        ft = font("Inter-ExtraBold", 38)
        tw = text_w(ft, tag)
        d.rounded_rectangle((56, y, 56 + tw + 48, y + 64), radius=14, fill=accent + (255,))
        d.text((56 + 24, y + 32), tag, font=ft, fill=(255, 255, 255, 255), anchor="lm")
        y += 80
    if note:
        fn = font("Inter-Medium", 26)
        nw = text_w(fn, note)
        d.rounded_rectangle((56, y, 56 + nw + 32, y + 44), radius=10, fill=(0, 0, 0, 150))
        d.text((56 + 16, y + 22), note, font=fn, fill=(255, 255, 255, 235), anchor="lm")
    return im


def outro_card(cta, accent, sub="nahaber.com"):
    """Kapanış kartı (opak): logo + takip çağrısı."""
    im = Image.new("RGBA", (W, H), NAVY + (255,))
    d = ImageDraw.Draw(im)
    for i in range(0, H, 6):  # hafif dikey geçiş
        a = int(40 * i / H)
        d.line((0, i, W, i), fill=(min(255, NAVY[0] + a), min(255, NAVY[1] + a), min(255, NAVY[2] + a * 2), 255), width=6)
    if os.path.exists(LOGO):
        lg = Image.open(LOGO).convert("RGBA").resize((300, 300), Image.LANCZOS)
        im.alpha_composite(lg, ((W - 300) // 2, 520))
    f, ln = fit(cta, "Inter-ExtraBold", 76, W - 200, 3, 48)
    lh = int(f.size * 1.2)
    y = 900
    for i, s in enumerate(ln):
        d.text((W // 2, y + i * lh), s, font=f, fill=(255, 255, 255, 255), anchor="ma")
    y += lh * len(ln) + 30
    d.rectangle((W // 2 - 90, y, W // 2 + 90, y + 10), fill=accent + (255,))
    d.text((W // 2, y + 50), sub, font=font("Inter-Medium", 40), fill=(220, 226, 240, 255), anchor="ma")
    return im


def save(im, path):
    im.save(path)
    return path


# ───────── görüntü yardımcıları ─────────


def cover_img(im, w, h, focus_y=0.5):
    """Görseli w×h'ı tamamen kaplayacak şekilde ölçekleyip kırpar."""
    s = max(w / im.width, h / im.height)
    nw, nh = max(w, round(im.width * s)), max(h, round(im.height * s))
    im = im.resize((nw, nh), Image.LANCZOS)
    x0 = (nw - w) // 2
    y0 = int((nh - h) * focus_y)
    return im.crop((x0, y0, x0 + w, y0 + h))


def kenburns_clip(img, out, seconds, w, h, zoom_in=True, fps=FPS):
    """Durağan görselden sessiz, titremesiz yavaş yakınlaşma klibi."""
    base = cover_img(Image.open(img).convert("RGB"), w, h)
    n = max(1, int(round(seconds * fps)))
    enc = subprocess.Popen(
        [ffmpeg_bin(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", out],
        stdin=subprocess.PIPE,
    )
    for i in range(n):
        p = i / max(1, n - 1)
        z = 1 + 0.08 * (p if zoom_in else 1 - p)
        cw, ch = w / z, h / z
        x0, y0 = (w - cw) / 2, (h - ch) / 2
        enc.stdin.write(base.resize((w, h), Image.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch)).tobytes())
    enc.stdin.close()
    if enc.wait(timeout=900) != 0:
        raise RuntimeError("Görsel klibi yazılamadı")
    return out


# ───────── ses ─────────


def to_pcm(src, dst, tone=None):
    """Sesi 44.1 kHz mono 16 bit WAV'a çevirir; tone: 'ince' / 'kalin' → perde kaydırma (karakter sesi)."""
    af = []
    if tone in ("ince", "kalin"):
        k = 1.13 if tone == "ince" else 0.88
        af += [f"asetrate={int(SR * k)}", f"aresample={SR}", f"atempo={1 / k:.4f}"]
    args = ["-i", src]
    if af:
        args += ["-af", ",".join(af)]
    run_ff(args + ["-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", dst])
    return dst


def wav_seconds(path):
    with wave.open(path, "rb") as w:
        return w.getnframes() / float(w.getframerate())


def read_pcm(path):
    import numpy as np

    with wave.open(path, "rb") as w:
        raw = w.readframes(w.getnframes())
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def write_pcm(samples, path):
    import numpy as np

    a = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(a.tobytes())
    return path


def concat_wavs(paths, out, gap=0.0):
    """PCM WAV'ları (aralarında gap sn sessizlik) uç uca ekler → her parçanın başlangıç zamanı."""
    import numpy as np

    pieces, starts, t = [], [], 0.0
    sil = np.zeros(int(SR * gap), dtype=np.float32)
    for i, p in enumerate(paths):
        a = read_pcm(p)
        starts.append(t)
        pieces.append(a)
        t += len(a) / SR
        if gap and i < len(paths) - 1:
            pieces.append(sil)
            t += gap
    write_pcm(np.concatenate(pieces) if pieces else np.zeros(1, dtype=np.float32), out)
    return starts


def envelope(samples, fps=FPS):
    """Kare başına ses yüksekliği (0–1) — konuşan karakterin ağız/zıplama hareketi için."""
    import numpy as np

    hop = SR // fps
    n = max(1, len(samples) // hop)
    rms = np.array([float(np.sqrt(np.mean(samples[i * hop : (i + 1) * hop] ** 2) + 1e-9)) for i in range(n)])
    peak = float(np.percentile(rms, 95)) or 1.0
    return np.clip(rms / peak, 0, 1)


# ═════════ SPİKERLİ SUNUM ═════════

LAYOUTS = ("spiker", "bolunmus", "gorsel")


def sunum_segment(beat, out, tmp, idx, accent, chrome_png, show_name, name, role, headline):
    """Bir cümle (beat) → 1080×1920 mp4 parça (ses dahil).

    beat: {layout, wav, dur, presenter?: (video, başlangıç sn), image?: yol, text}
    """
    dur = beat["dur"]
    layout = beat["layout"]
    inputs, chains = [], []
    if layout in ("spiker", "bolunmus"):
        pv, ss = beat["presenter"]
        inputs += ["-ss", f"{ss:.3f}", "-t", f"{dur + 0.5:.3f}", "-i", pv]
    if layout in ("bolunmus", "gorsel"):
        bh = H if layout == "gorsel" else H // 2
        clip = kenburns_clip(beat["image"], f"{tmp}/kb{idx}.mp4", dur + 0.2, W, bh, zoom_in=(idx % 2 == 0))
        inputs += ["-i", clip]
    # katmanlar
    layers = [chrome_png]
    if layout == "bolunmus":
        layers.append(save(band_layer(headline, accent), f"{tmp}/band{idx}.png"))
    if layout == "spiker" and show_name:
        layers.append(save(lower_third_layer(name, role, accent), f"{tmp}/lt{idx}.png"))
    cap_y = {"spiker": 1190, "bolunmus": 1330, "gorsel": 1060}[layout]
    caps = timed_chunks(beat["text"], dur)
    cap_files = [(save(caption_layer(t, cap_y), f"{tmp}/c{idx}_{k}.png"), a, b) for k, (a, b, t) in enumerate(caps)]
    n_base = {"spiker": 1, "bolunmus": 2, "gorsel": 1}[layout]  # video girdisi sayısı
    for p in layers:
        inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", p]
    for p, _, _ in cap_files:
        inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", p]
    inputs += ["-i", beat["wav"]]
    a_idx = n_base + len(layers) + len(cap_files)
    pad = "tpad=stop_mode=clone:stop_duration=2"
    if layout == "spiker":
        chains.append(f"[0:v]setpts=PTS-STARTPTS,fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},{pad},setsar=1[base]")
    elif layout == "bolunmus":
        hh = H // 2
        chains.append(f"[0:v]setpts=PTS-STARTPTS,fps={FPS},scale={W}:{hh}:force_original_aspect_ratio=increase,crop={W}:{hh}:(iw-{W})/2:(ih-{hh})*0.22,{pad},setsar=1[top]")
        chains.append(f"[1:v]setpts=PTS-STARTPTS,fps={FPS},{pad},setsar=1[bot]")
        chains.append("[top][bot]vstack=inputs=2[base]")
    else:
        chains.append(f"[0:v]setpts=PTS-STARTPTS,fps={FPS},{pad},setsar=1[g0]")
        # okunurluk: alt-orta koyu geçiş
        chains.append("[g0]drawbox=x=0:y=ih*0.42:w=iw:h=ih*0.30:color=black@0.28:t=fill[base]")
    cur = "base"
    k = n_base
    for _ in layers:
        chains.append(f"[{cur}][{k}:v]overlay=0:0:format=auto[v{k}]")
        cur, k = f"v{k}", k + 1
    for _, a, b in cap_files:
        chains.append(f"[{cur}][{k}:v]overlay=0:0:format=auto:enable='between(t,{a:.3f},{b:.3f})'[v{k}]")
        cur, k = f"v{k}", k + 1
    chains.append(f"[{cur}]trim=0:{dur:.3f},setpts=PTS-STARTPTS,format=yuv420p[vout]")
    chains.append(f"[{a_idx}:a]aresample={SR},apad,atrim=0:{dur:.3f},asetpts=PTS-STARTPTS[aout]")
    run_ff(inputs + ["-filter_complex", ";".join(chains), "-map", "[vout]", "-map", "[aout]", "-t", f"{dur:.3f}", "-r", str(FPS),
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-ac", "1", "-ar", str(SR), out])
    return out, [(a, b, t) for a, b, t in caps]


def still_segment(png, out, seconds):
    run_ff(["-loop", "1", "-t", f"{seconds:.3f}", "-i", png, "-f", "lavfi", "-t", f"{seconds:.3f}", "-i", f"anullsrc=r={SR}:cl=mono",
            "-vf", f"fps={FPS},format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "160k",
            "-ac", "1", "-ar", str(SR), "-shortest", out])
    return out


def concat_mp4(parts, out, tmp):
    listf = f"{tmp}/liste.txt"
    with open(listf, "w") as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    run_ff(["-f", "concat", "-safe", "0", "-i", listf, "-c", "copy", "-movflags", "+faststart", out])
    return out


def build_sunum(beats, tmp, out_mp4, out_srt, *, headline, name, role="NaHaber", tag=None, accent="#e31b23", cta=CTA_TEXT, note=AI_NOTE_SUNUM, on_progress=None):
    """Spikerli haber sunumu.

    beats: [{layout: spiker|bolunmus|gorsel, text, wav, dur, presenter: (mp4, başlangıç sn) | None, image: yol | None}]
    İlk spiker cümlesinde isim alt bandı; sonunda takip çağrısı kartı.
    """
    acc = hex_rgb(accent)
    chrome = save(chrome_layer(tr_upper(tag)[:24] or None, note, acc), f"{tmp}/chrome.png")
    parts, subs, t = [], [], 0.0
    named = False
    for i, b in enumerate(beats):
        if on_progress:
            on_progress(i, len(beats))
        show_name = b["layout"] == "spiker" and not named
        named = named or show_name
        mp4, caps = sunum_segment(b, f"{tmp}/s{i}.mp4", tmp, i, acc, chrome, show_name, name, role, headline)
        parts.append(mp4)
        subs += [(t + a, t + bb, x) for a, bb, x in caps]
        t += b["dur"]
    parts.append(still_segment(save(outro_card(cta, acc), f"{tmp}/outro.png"), f"{tmp}/outro.mp4", 2.6))
    concat_mp4(parts, out_mp4, tmp)
    write_srt(subs, out_srt)
    return t + 2.6


def plan_presenter(beats):
    """Spiker görünen cümlelerin sesleri tek avatar videosunda: her birinin o videodaki başlangıcı.
    (Avatar bir kez üretilir, sonra parçalara kesilir — her cümle için ayrı model çağrısı yok.)"""
    t, out = 0.0, {}
    for i, b in enumerate(beats):
        if b["layout"] in ("spiker", "bolunmus"):
            out[i] = round(t, 3)
            t += b["dur"]
    return out, t


# ═════════ ÇİZGİ SKEÇ ═════════

EXPRESSIONS = ("normal", "mutlu", "saskin", "kizgin", "uzgun", "dusunceli")


def multiply_paste(canvas, sprite, x, y):
    """Beyaz zeminli çizimi zemine «çarp» kipinde yapıştırır (beyaz saydam olur, çizgiler kalır)."""
    sw, sh = sprite.size
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(canvas.width, x + sw), min(canvas.height, y + sh)
    if x1 <= x0 or y1 <= y0:
        return
    region = canvas.crop((x0, y0, x1, y1))
    part = sprite.crop((x0 - x, y0 - y, x1 - x, y1 - y))
    canvas.paste(ImageChops.multiply(region, part), (x0, y0))


def title_box(title):
    im = blank()
    d = ImageDraw.Draw(im)
    f, ln = fit(title, "Baloo2-ExtraBold", 64, W - 240, 2, 40)
    lh = int(f.size * 1.1)
    bw = max(text_w(f, s) for s in ln) + 80
    bh = lh * len(ln) + 40
    x0, y0 = (W - bw) // 2, 250
    d.rounded_rectangle((x0 + 8, y0 + 10, x0 + bw + 8, y0 + bh + 10), radius=22, fill=(0, 0, 0, 255))
    d.rounded_rectangle((x0, y0, x0 + bw, y0 + bh), radius=22, fill=(255, 255, 255, 255), outline=(0, 0, 0, 255), width=6)
    for i, s in enumerate(ln):
        d.text((W // 2, y0 + 16 + i * lh), s, font=f, fill=(0, 0, 0, 255), anchor="ma")
    return im


def skec_slots(n):
    """Karakterlerin yatay yerleri ve boyu (2 ya da 3 karakter)."""
    if n <= 1:
        return [W // 2], 1000
    if n == 2:
        return [300, 780], 980
    return [200, 540, 880], 820


def build_skec(lines, sprites, tmp, out_mp4, out_srt, *, background=None, title=None, note=AI_NOTE_SKEC, logo=True, on_progress=None):
    """Çizgi skeç: kare kare çizim (PIL) → ffmpeg.

    lines:   [{speaker: i, text, expression, wav (44.1k PCM)}]
    sprites: [{expr: {"closed": yol, "open": yol}}]  (karakter başına; beyaz zeminli çizim)
    Konuşan karakter ses yüksekliğine göre ağız açar/kapar ve hafifçe zıplar; dinleyenler son ifadesinde, hafif nefes alır.
    """
    import numpy as np

    n_chars = len(sprites)
    xs, ch_h = skec_slots(n_chars)
    # sprite'ları bir kez ölçekle
    cache = {}

    def sprite(ci, expr, mouth):
        key = (ci, expr, mouth)
        if key not in cache:
            src = sprites[ci].get(expr) or sprites[ci].get("normal") or next(iter(sprites[ci].values()))
            p = src.get(mouth) or src.get("closed")
            im = Image.open(p).convert("RGB")
            s = ch_h / im.height
            cache[key] = im.resize((max(1, int(im.width * s)), ch_h), Image.LANCZOS)
        return cache[key]

    if background and os.path.exists(background):
        bg = cover_img(Image.open(background).convert("RGB"), W, H)
        # çizimler okunsun: zemini aç
        bg = Image.blend(bg, Image.new("RGB", (W, H), (250, 248, 240)), 0.35)
    else:
        bg = Image.new("RGB", (W, H), (250, 248, 240))
    overlay = blank()
    if title:
        overlay = Image.alpha_composite(overlay, title_box(title))
    overlay = Image.alpha_composite(overlay, chrome_layer(None, note, NAVY, logo=logo))
    starts = concat_wavs([ln["wav"] for ln in lines], f"{tmp}/skec_ses.wav", gap=0.25)
    full = read_pcm(f"{tmp}/skec_ses.wav")
    env = envelope(full)
    total = len(full) / SR
    n_frames = int(math.ceil(total * FPS)) + int(FPS * 0.6)
    # altyazı katmanları
    subs, cap_layers = [], []
    for li, ln in enumerate(lines):
        d = wav_seconds(ln["wav"])
        for a, b, t in timed_chunks(ln["text"], d, start=starts[li], max_chars=28, max_words=5):
            subs.append((a, b, t))
            cap_layers.append((a, b, caption_layer(t, 640, style="skec")))
    # kimin ne zaman konuştuğu
    spans = [(starts[i], starts[i] + wav_seconds(ln["wav"]), ln["speaker"], ln.get("expression") or "normal") for i, ln in enumerate(lines)]
    last_expr = ["normal"] * n_chars
    enc = subprocess.Popen(
        [ffmpeg_bin(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-i", f"{tmp}/skec_ses.wav", "-filter_complex", "[1:a]apad[a]", "-map", "0:v", "-map", "[a]", "-t", f"{n_frames / FPS:.3f}",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out_mp4],
        stdin=subprocess.PIPE,
    )
    base_y = H - 190 - ch_h
    si = 0
    for fi in range(n_frames):
        t = fi / FPS
        if on_progress and fi % (FPS * 5) == 0:
            on_progress(fi, n_frames)
        while si < len(spans) - 1 and t >= spans[si][1] + 0.125:
            si += 1
        a, b, spk, expr = spans[si]
        speaking = a <= t < b
        if speaking:
            last_expr[spk] = expr
        amp = float(env[min(fi, len(env) - 1)]) if fi < len(env) else 0.0
        frame = bg.copy()
        for ci in range(n_chars):
            talking = speaking and ci == spk
            mouth = "open" if talking and amp > 0.35 and (fi // 2) % 2 == 0 else "closed"
            sp = sprite(ci, last_expr[ci], mouth)
            if talking:
                dy = -int(14 * amp)
            else:
                dy = int(4 * math.sin(t * 2.2 + ci * 1.7))
            multiply_paste(frame, sp, xs[ci] - sp.width // 2, base_y + dy)
        rgba = frame.convert("RGBA")
        rgba.alpha_composite(overlay)
        for ca, cb, layer in cap_layers:
            if ca <= t < cb:
                rgba.alpha_composite(layer)
                break
        enc.stdin.write(rgba.convert("RGB").tobytes())
    enc.stdin.close()
    if enc.wait(timeout=1800) != 0:
        raise RuntimeError("Skeç videosu yazılamadı")
    write_srt(subs, out_srt)
    return n_frames / FPS
