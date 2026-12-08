"""
NaHaber AI Stüdyo — GPU sunucusu işçisi (RunPod pod'unda, venv-main içinde).

Akış: siteye (AI_SITE_BASE/api/ai-studio/worker) sorar → iş alır → üretir → çıktıyı imzalı bağlantıyla
Firebase Storage'a yükler → bitti der. İş yokken site "exit" derse ya da süre sınırı dolarsa pod'u kapatır.

Ortam (pod açılırken site verir): AI_SITE_BASE, AI_WORKER_TOKEN, AI_IDLE_SECONDS, AI_MAX_LIFETIME_SECONDS
RunPod'un verdiği: RUNPOD_POD_ID, RUNPOD_API_KEY (pod kapsamlı)
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback

import requests

BASE = os.environ["AI_SITE_BASE"].rstrip("/")
TOKEN = os.environ["AI_WORKER_TOKEN"]
POD = os.environ.get("RUNPOD_POD_ID", "")
MAX_LIFE = int(os.environ.get("AI_MAX_LIFETIME_SECONDS", "14400"))
# yeni iş alma sınırı (uzun film sürerken pod MAX_LIFE'a kadar açık kalabilir)
CLAIM_LIFE = int(os.environ.get("AI_CLAIM_LIFETIME_SECONDS", str(MAX_LIFE)))
STARTED = time.time()
VENV_IT = os.environ.get("VENV_IT", "/workspace/venv-it/bin/python")
AI_DIR = os.path.dirname(os.path.abspath(__file__))

S = requests.Session()
S.headers.update({"Authorization": f"Bearer {TOKEN}", "X-Pod-Id": POD, "User-Agent": "NaHaber-AI-Worker/1.0"})


def log(*a):
    try:
        print(time.strftime("%H:%M:%S"), *a, flush=True)
    except OSError:
        pass  # disk dolu vb. — günlük yazılamasa da iş sürsün


_last_ok = time.time()


def api(action, **kw):
    """Siteye istek; ağ hatasında 3 deneme. 15 dk boyunca hiç ulaşılamazsa pod kendini kapatır."""
    global _last_ok
    for i in range(3):
        try:
            r = S.post(f"{BASE}/api/ai-studio/worker", json={"action": action, **kw}, timeout=45)
            if r.status_code == 401:
                log("site kimliği reddetti (401) → kapanıyorum")
                self_terminate("401")
            if r.ok:
                _last_ok = time.time()
                return r.json()
            log(f"api {action} HTTP {r.status_code}: {r.text[:200]}")
        except requests.RequestException as e:
            log(f"api {action} ağ hatası: {e}")
        time.sleep(3 * (i + 1))
    if time.time() - _last_ok > 900:
        self_terminate("site 15 dk ulaşılamadı")
    return None


def ship_log(reason):
    """Kapanmadan önce günlüğün sonunu siteye gönderir (pod silinince diske erişilemiyor)."""
    text = reason
    try:
        with open(os.environ.get("AI_LOG", ""), "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 7000))
            text += "\n" + f.read().decode("utf-8", "replace")
    except OSError:
        pass
    try:
        S.post(f"{BASE}/api/ai-studio/worker", json={"action": "log", "text": text}, timeout=20)
    except requests.RequestException:
        pass


def self_terminate(reason):
    log(f"KAPANIŞ: {reason}")
    ship_log(f"işçi kendini kapattı: {reason}")
    key = os.environ.get("RUNPOD_API_KEY")
    if POD and key:
        try:
            r = requests.delete(f"https://api.runpod.io/v2/pods/{POD}", headers={"Authorization": f"Bearer {key}"}, timeout=20)
            log(f"pod silme isteği: {r.status_code}")
        except requests.RequestException as e:
            log(f"pod silinemedi: {e}")
        if shutil.which("runpodctl"):
            subprocess.run(["runpodctl", "remove", "pod", POD], timeout=60)
    # start.sh de çıkışta tekrar dener
    os._exit(0)


def gpu_name():
    try:
        import torch

        return torch.cuda.get_device_name(0)
    except Exception:  # noqa: BLE001
        return None


def free_gb():
    import torch

    f, _ = torch.cuda.mem_get_info()
    return f / 1024**3


def wait_ffmpeg(limit=300):
    t = time.time()
    while not shutil.which("ffmpeg") and time.time() - t < limit:
        time.sleep(3)
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg kurulamadı")


# ───────── Motorlar ─────────

_tts = None
_tts_multi = None
_img = None
_wan = None  # (t2v, i2v)
_asr = None
_avatar = None  # subprocess.Popen
_v2v = None
_sr = {}  # scale -> model


def tts_model():
    global _tts
    if _tts is None:
        from voxcpm.core import VoxCPM

        t = time.time()
        _tts = VoxCPM.from_pretrained(hf_model_id="Trendyol/Trendyol-TTS", load_denoiser=False, optimize=False)
        log(f"TTS yüklendi {time.time() - t:.0f} sn")
    return _tts


def tts_for(lang):
    """Türkçe: Trendyol-TTS. Diğer diller: çok dilli VoxCPM2 tabanı (kuruluysa), yoksa Trendyol-TTS."""
    global _tts_multi
    if not lang or lang == "tr":
        return tts_model()
    if _tts_multi is None:
        from voxcpm.core import VoxCPM

        try:
            t = time.time()
            _tts_multi = VoxCPM.from_pretrained(hf_model_id=os.environ.get("AI_TTS_MULTI", "openbmb/VoxCPM2"), load_denoiser=False, optimize=False)
            log(f"çok dilli TTS yüklendi {time.time() - t:.0f} sn")
        except Exception as e:  # noqa: BLE001
            log(f"çok dilli TTS yok ({e}); Trendyol-TTS kullanılıyor")
            _tts_multi = tts_model()
    return _tts_multi


def split_sentences(text):
    parts = re.split(r"(?<=[.!?…])\s+", text.strip())
    out, buf = [], ""
    for p in parts:
        if len(buf) + len(p) < 220:
            buf = f"{buf} {p}".strip()
        else:
            if buf:
                out.append(buf)
            buf = p
    if buf:
        out.append(buf)
    return out or [text]


_voice_cache = {}  # voiceId -> (ref_wav, prompt_text | None)


def voice_ref(voice, tmp_root="/tmp/nh-voices"):
    """Klon ses örneğini indirir → 16 kHz mono WAV (en çok 30 sn). Aynı ses tekrar indirilmez."""
    if not voice:
        return None, None
    vid = voice["id"]
    if vid in _voice_cache and os.path.exists(_voice_cache[vid][0]):
        return _voice_cache[vid]
    wait_ffmpeg()
    os.makedirs(tmp_root, exist_ok=True)
    raw = f"{tmp_root}/{vid}.src"
    r = requests.get(voice["url"], timeout=60, headers={"User-Agent": "NaHaber-AI-Worker/1.0"})
    r.raise_for_status()
    with open(raw, "wb") as f:
        f.write(r.content)
    dur = 0.0
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", raw], capture_output=True, text=True, timeout=30)
        dur = float(out.stdout.strip() or 0)
    except Exception:  # noqa: BLE001
        pass
    ref = f"{tmp_root}/{vid}.wav"
    # Okunan metin yalnız kayıt kırpılmadıysa (≤30 sn) birebir eşleşir → devam kipi (daha benzer ses)
    text = voice.get("text") if voice.get("text") and 0 < dur <= 30.5 else None
    # Uzun kayıt (50 MB'a kadar): uğultu süzülür, sessizlikler atılır, ses düzeyi eşitlenir → 30 sn'lik yoğun konuşma
    af = "highpass=f=70,afftdn=nf=-25,loudnorm=I=-20:TP=-2:LRA=11"
    if not text and dur > 30.5:
        af = "highpass=f=70,afftdn=nf=-25,silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB,loudnorm=I=-20:TP=-2:LRA=11"
    r2 = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", af, "-t", "30", "-ac", "1", "-ar", "16000", ref])
    if r2.returncode != 0 or not os.path.exists(ref) or os.path.getsize(ref) < 32000:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-t", "30", "-ac", "1", "-ar", "16000", ref], check=True)
    _voice_cache[vid] = (ref, text)
    log(f"klon ses hazır {vid} ({dur:.1f} sn örnek, metin={'var' if text else 'yok'})")
    return ref, text


def synth(text, wav_path, voice=None, lang=None, ref_wav=None):
    import numpy as np
    import soundfile as sf

    m = tts_for(lang)
    sr = m.tts_model.sample_rate
    ref, ref_text = (ref_wav, None) if ref_wav else voice_ref(voice)
    kw = {}
    if ref:
        kw["reference_wav_path"] = ref
        if ref_text:
            kw["prompt_wav_path"] = ref
            kw["prompt_text"] = ref_text
    pieces = []
    for s in split_sentences(text):
        a = m.generate(text=s, cfg_value=2.0, inference_timesteps=16, max_len=4096, normalize=True, denoise=False, **kw)
        pieces.append(np.asarray(a, dtype=np.float32))
        pieces.append(np.zeros(int(sr * 0.25), dtype=np.float32))
    audio = np.concatenate(pieces[:-1]) if len(pieces) > 1 else pieces[0]
    sf.write(wav_path, audio, sr)
    return len(audio) / sr


def to_mp3(wav, mp3):
    wait_ffmpeg()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "128k", mp3], check=True)


def unload_image():
    global _img
    if _img is not None:
        import torch

        _img = None
        torch.cuda.empty_cache()
        log("görsel modeli boşaltıldı")


def image_pipe():
    global _img
    if _img is None:
        import torch
        from diffusers import ZImagePipeline

        if _avatar is not None and free_gb() < 26:
            stop_avatar()
        unload_video()
        t = time.time()
        _img = ZImagePipeline.from_pretrained("Tongyi-MAI/Z-Image-Turbo", torch_dtype=torch.bfloat16).to("cuda")
        log(f"Z-Image yüklendi {time.time() - t:.0f} sn")
    return _img


def unload_video():
    global _wan, _v2v
    if _wan is not None:
        import torch

        _wan = None
        _v2v = None
        torch.cuda.empty_cache()
        log("video modeli boşaltıldı")


WAN_ID = os.environ.get("AI_WAN_MODEL", "Wan-AI/Wan2.2-TI2V-5B-Diffusers")


def wan_pipes():
    """Wan2.2 TI2V-5B (diffusers): metinden ve resimden video, aynı ağırlıklar."""
    global _wan
    if _wan is None:
        import torch
        from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline

        stop_avatar()
        unload_image()
        t = time.time()
        vae = AutoencoderKLWan.from_pretrained(WAN_ID, subfolder="vae", torch_dtype=torch.float32)
        t2v = WanPipeline.from_pretrained(WAN_ID, vae=vae, torch_dtype=torch.bfloat16).to("cuda")
        # TI2V-5B: görüntü kodlayıcı yok; resim latent'e karışır (expand_timesteps=True şart)
        keys = WanImageToVideoPipeline._get_signature_keys(WanImageToVideoPipeline)[0]
        comps = {k: t2v.components.get(k) for k in keys}
        comps.update(expand_timesteps=True, boundary_ratio=None)
        i2v = WanImageToVideoPipeline(**comps)
        _wan = (t2v, i2v)
        log(f"Wan2.2 yüklendi {time.time() - t:.0f} sn")
    return _wan


VIDEO_WH = {"dikey": (704, 1280), "yatay": (1280, 704)}
NEG = "blurry, low quality, distorted face, extra limbs, watermark, text, subtitles, static frame, jpeg artifacts"


def fit_image(path, w, h):
    from PIL import Image, ImageOps

    im = Image.open(path).convert("RGB")
    return ImageOps.fit(im, (w, h), method=Image.LANCZOS, centering=(0.5, 0.4))


def save_mp4(frames, out_mp4, fps=24):
    """Kareleri (float 0–1 dizi ya da PIL) ffmpeg'e ham veri olarak verip H.264 yaz (OpenCV gerekmez)."""
    import numpy as np

    arr = np.stack([np.asarray(f) for f in frames])
    if arr.dtype != np.uint8:
        arr = (np.clip(arr, 0, 1) * 255).round().astype(np.uint8)
    n, h, w = arr.shape[:3]
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
           "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out_mp4]
    subprocess.run(cmd, input=arr.tobytes(), check=True, timeout=600)
    return out_mp4


def gen_clip(prompt, out_mp4, size="dikey", steps=25, image=None, seed=None, on_step=None):
    """5 sn (121 kare, 24 fps) klip. image (PIL) verilirse o kareden başlar. Son kareyi PIL olarak döndürür."""
    import torch
    t2v, i2v = wan_pipes()
    w, h = VIDEO_WH.get(size, VIDEO_WH["dikey"])
    g = torch.Generator("cuda").manual_seed(seed if seed is not None else int(time.time() * 1000) % 2**31)
    kw = dict(prompt=prompt, negative_prompt=NEG, height=h, width=w, num_frames=121, guidance_scale=5.0, num_inference_steps=steps, generator=g)
    if on_step:
        kw["callback_on_step_end"] = lambda p, i, ts, kw2: (on_step(i + 1, steps), kw2)[1]
    frames = (i2v(image=image, **kw) if image is not None else t2v(**kw)).frames[0]
    save_mp4(frames, out_mp4, fps=24)
    last = frames[-1]
    from PIL import Image
    import numpy as np

    last = Image.fromarray((np.clip(last, 0, 1) * 255).astype("uint8")) if not isinstance(last, Image.Image) else last
    return last


def download(url, path):
    if url.startswith("/"):
        url = BASE + url
    with requests.get(url, timeout=600, stream=True, headers={"User-Agent": "NaHaber-AI-Worker/1.0"}) as r:
        r.raise_for_status()
        with open(path, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    return path


def media_seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, timeout=60)
    return float(out.stdout.strip() or 0)


def srt_time(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(items, path):
    with open(path, "w", encoding="utf-8") as f:
        for i, (a, b, text) in enumerate(items, 1):
            f.write(f"{i}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n\n")


def asr_pipe():
    global _asr
    if _asr is None:
        import torch
        from transformers import pipeline

        t = time.time()
        _asr = pipeline("automatic-speech-recognition", model="openai/whisper-large-v3-turbo", torch_dtype=torch.float16, device="cuda")
        log(f"Whisper yüklendi {time.time() - t:.0f} sn")
    return _asr


def run_film(job, tmp, ups):
    """Sahne sahne film: her sahne seslendirilir, süresi kadar klip zinciri üretilir (her klip bir öncekinin
    son karesinden başlar → karakter devamlılığı), sonra birleştirilir."""
    inp, voice = job["input"], job.get("voice")
    scenes = inp.get("scenes") or []
    if not scenes:
        raise RuntimeError("Sahne planı yok")
    char = (inp.get("character") or "").strip()
    size = inp.get("videoSize") or "dikey"
    w, h = VIDEO_WH.get(size, VIDEO_WH["dikey"])
    image = None
    if job.get("imageUrl"):
        image = fit_image(download(job["imageUrl"], f"{tmp}/karakter.img"), w, h)
    seed = int(time.time()) % 2**31
    parts, subs, t_cursor = [], [], 0.0
    n = len(scenes)
    for k, sc in enumerate(scenes):
        api("progress", id=job["id"], progress=0.02 + 0.9 * k / n, message=f"Sahne {k + 1}/{n}: seslendirme")
        narr = (sc.get("narration") or "").strip()
        dur = 0.0
        wav = f"{tmp}/s{k}.wav"
        if narr:
            dur = synth((sc.get("spoken") or "").strip() or narr, wav, voice)
        clips_needed = max(1, -(-int(dur * 10) // 48))  # 4,8 sn'lik kullanılabilir kısım
        prompt = f"{char}. {sc['prompt']}" if char else sc["prompt"]
        clip_files = []
        for c in range(clips_needed):
            out = f"{tmp}/s{k}_{c}.mp4"
            base_p = 0.02 + 0.9 * (k + (c + 0.1) / clips_needed) / n

            def step(i, total, base_p=base_p, k=k, c=c):
                if i % 5 == 0:
                    api("progress", id=job["id"], progress=round(base_p + 0.9 / n / clips_needed * i / total * 0.9, 3), message=f"Sahne {k + 1}/{n}: video {c + 1}/{clips_needed} · adım {i}/{total}")

            image = gen_clip(prompt, out, size=size, steps=25, image=image, seed=seed + k * 7 + c, on_step=step)
            clip_files.append(out)
        # sahne videosu: klipler arka arkaya, ses süresine kırpılır (ses yoksa 5 sn)
        listf = f"{tmp}/s{k}.txt"
        with open(listf, "w") as f:
            f.writelines(f"file '{x}'\n" for x in clip_files)
        scene_len = max(dur + 0.4, 4.0) if narr else 5.0
        scene_mp4 = f"{tmp}/sahne{k}.mp4"
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listf]
        if narr:
            cmd += ["-i", wav, "-filter_complex", f"[1:a]apad,atrim=0:{scene_len:.2f},aresample=44100[a]", "-map", "0:v", "-map", "[a]"]
        else:
            cmd += ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-map", "0:v", "-map", "1:a"]
        cmd += ["-t", f"{scene_len:.2f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "24", "-c:a", "aac", "-ac", "1", "-ar", "44100", scene_mp4]
        subprocess.run(cmd, check=True)
        parts.append(scene_mp4)
        if narr:
            subs.append((t_cursor + 0.1, t_cursor + max(0.8, dur), narr))
        t_cursor += scene_len
    api("progress", id=job["id"], progress=0.95, message="Sahneler birleştiriliyor")
    listf = f"{tmp}/hepsi.txt"
    with open(listf, "w") as f:
        f.writelines(f"file '{x}'\n" for x in parts)
    final = f"{tmp}/film.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listf, "-c", "copy", "-movflags", "+faststart", final], check=True)
    srt = f"{tmp}/altyazi.srt"
    write_srt(subs, srt)
    return [upload(ups["video"], final), upload(ups["text"], srt)]


def run_translate(job, tmp, ups):
    """Video çevirisi: Whisper → (site) çeviri → hedef dilde seslendirme → yeni ses + altyazı."""
    import numpy as np
    import soundfile as sf

    inp, voice = job["input"], job.get("voice")
    lang = inp.get("lang") or "en"
    api("progress", id=job["id"], progress=0.03, message="Video indiriliyor")
    src = download(job["sourceVideoUrl"], f"{tmp}/kaynak.mp4")
    total = media_seconds(src)
    a16 = f"{tmp}/kaynak16.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vn", "-ac", "1", "-ar", "16000", a16], check=True)
    api("progress", id=job["id"], progress=0.08, message="Konuşma yazıya dökülüyor")
    unload_video()
    res = asr_pipe()(a16, return_timestamps=True, chunk_length_s=30, batch_size=8, generate_kwargs={"task": "transcribe"})
    segs = []
    for ch in res.get("chunks", []):
        a, b = ch.get("timestamp") or (None, None)
        text = (ch.get("text") or "").strip()
        if text and a is not None:
            segs.append([float(a), float(b if b is not None else min(total, a + 4)), text])
    if not segs:
        raise RuntimeError("Videoda konuşma bulunamadı")
    api("progress", id=job["id"], progress=0.2, message=f"{len(segs)} cümle çevriliyor")
    tr = api("translate", id=job["id"], lines=[x[2] for x in segs])
    if not tr or not isinstance(tr.get("lines"), list):
        raise RuntimeError("Çeviri alınamadı")
    lines = tr["lines"]
    # konuşmacının kendi sesi (izinli): kaynağın ilk 20 sn'lik konuşma bölümü örnek alınır
    ref = None
    if inp.get("ownVoice"):
        st = segs[0][0]
        ref = f"{tmp}/ornek.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{st:.2f}", "-t", "20", "-i", a16, ref], check=True)
    sr_out = 44100
    track = np.zeros(int((total + 1) * sr_out), dtype=np.float32)
    subs = []
    for i, (a, b, _) in enumerate(segs):
        text = (lines[i] if i < len(lines) else "").strip()
        if not text:
            continue
        if i % 3 == 0:
            api("progress", id=job["id"], progress=round(0.25 + 0.6 * i / len(segs), 3), message=f"Seslendirme {i + 1}/{len(segs)}")
        wav = f"{tmp}/t{i}.wav"
        synth(text, wav, voice, lang=lang, ref_wav=ref)
        slot = max(0.6, (segs[i + 1][0] if i + 1 < len(segs) else total) - a)
        d = media_seconds(wav)
        fit = f"{tmp}/t{i}_fit.wav"
        tempo = min(1.6, max(1.0, d / slot))  # süreye sığmazsa en çok %60 hızlandır
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-filter:a", f"atempo={tempo:.3f}", "-ac", "1", "-ar", str(sr_out), fit], check=True)
        y, _ = sf.read(fit, dtype="float32")
        at = int(a * sr_out)
        end = min(len(track), at + len(y))
        track[at:end] += y[: end - at]
        subs.append((a, a + min(slot, d / tempo), text))
    dub = f"{tmp}/dublaj.wav"
    sf.write(dub, np.clip(track, -1, 1), sr_out)
    api("progress", id=job["id"], progress=0.9, message="Yeni ses videoya ekleniyor")
    final = f"{tmp}/ceviri.mp4"
    # özgün ses %15'e kısılır (ortam sesi kalsın), üstüne dublaj
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", src, "-i", dub,
        "-filter_complex", "[0:a]volume=0.15[o];[o][1:a]amix=inputs=2:duration=first:normalize=0[a]",
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", final,
    ], check=True)
    srt = f"{tmp}/altyazi.srt"
    write_srt(subs, srt)
    return [upload(ups["video"], final), upload(ups["text"], srt)]


# ───────── Sonradan kurulan bileşenler (ensure.sh arka planda kurar) ─────────

AI_MODELS = os.environ.get("AI_MODELS", "/workspace/models")
VENV_MUSIC = os.environ.get("VENV_MUSIC", "/workspace/venv-music/bin/python")


def need(marker, job_id, label, limit=2700):
    """Bileşen ilk kez kuruluyorsa bitmesini bekler (site bekçisine sinyal gider)."""
    ok, fail = f"{AI_DIR}/.ok-{marker}", f"{AI_DIR}/.fail-{marker}"
    if os.path.exists(ok):
        return
    msg = f"{label} modeli hazırlanıyor (ilk kez kuruluyor, ~10–20 dk)"
    api("progress", id=job_id, progress=0.02, message=msg)
    t = time.time()
    with Keepalive(job_id, 0.02, msg):
        while not os.path.exists(ok):
            if os.path.exists(fail):
                with open(fail, errors="replace") as f:
                    raise RuntimeError(f"{label} kurulumu başarısız: {f.read()[-280:]}")
            if time.time() - t > limit:
                raise RuntimeError(f"{label} kurulumu zamanında bitmedi")
            time.sleep(10)


def probe(path):
    """(genişlik, yükseklik, fps, süre, ses var mı)"""
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate:format=duration", "-of", "json", path],
                         capture_output=True, text=True, timeout=60)
    j = json.loads(out.stdout or "{}")
    w = h = 0
    fps, audio = 24.0, False
    for st in j.get("streams", []):
        if st.get("codec_type") == "video" and not w:
            w, h = int(st.get("width") or 0), int(st.get("height") or 0)
            a, _, b = (st.get("avg_frame_rate") or "24/1").partition("/")
            try:
                fps = float(a) / float(b or 1) or 24.0
            except ValueError:
                fps = 24.0
        if st.get("codec_type") == "audio":
            audio = True
    return w, h, fps, float(j.get("format", {}).get("duration") or 0), audio


def read_frames(path, w, h, fps=None, limit=None):
    """Video karelerini (uint8 RGB) okur; w×h boyutuna ölçekler."""
    import numpy as np

    vf = f"scale={w}:{h}:flags=lanczos" + (f",fps={fps}" if fps else "")
    cmd = ["ffmpeg", "-v", "error", "-i", path] + (["-t", str(limit)] if limit else []) + ["-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True, timeout=1800).stdout
    n = len(raw) // (w * h * 3)
    return np.frombuffer(raw[: n * w * h * 3], dtype=np.uint8).reshape(n, h, w, 3)


def mux_audio(video, src, out, length=None):
    """Kaynak videonun sesini yeni görüntüye ekler (ses yoksa sessiz)."""
    _, _, _, _, has_audio = probe(src)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", video]
    if has_audio:
        cmd += ["-i", src, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "160k", "-shortest"]
    cmd += ["-c:v", "copy", "-movflags", "+faststart"]
    if length:
        cmd += ["-t", f"{length:.2f}"]
    subprocess.run(cmd + [out], check=True)


# ── Videodan video (Wan2.2, video-to-video) ──

def v2v_pipe():
    global _v2v
    if _v2v is None:
        from diffusers import WanVideoToVideoPipeline

        t2v, _ = wan_pipes()
        keys = WanVideoToVideoPipeline._get_signature_keys(WanVideoToVideoPipeline)[0]
        comps = {k: t2v.components.get(k) for k in keys if k in t2v.components}
        v = WanVideoToVideoPipeline(**comps)
        # Wan2.2 TI2V-5B VAE'si görüntüyü 16× küçültür; video-to-video hattı Wan2.1'e göre 8× varsayar
        # (gürültü 88, kodlanmış video 44 genişlik → boyut uyuşmazlığı). Ölçekler metin→video hattından alınır.
        for a in ("vae_scale_factor_spatial", "vae_scale_factor_temporal"):
            if hasattr(t2v, a):
                setattr(v, a, getattr(t2v, a))
        try:
            from diffusers.video_processor import VideoProcessor

            v.video_processor = VideoProcessor(vae_scale_factor=v.vae_scale_factor_spatial)
        except Exception:  # noqa: BLE001
            pass
        log(f"v2v ölçek: uzamsal {getattr(v, 'vae_scale_factor_spatial', '?')} zamansal {getattr(v, 'vae_scale_factor_temporal', '?')}")
        _v2v = v
    return _v2v


V2V_STRENGTH = {"hafif": 0.45, "orta": 0.65, "guclu": 0.85}


def run_v2v(job, tmp, ups):
    import torch
    from PIL import Image

    inp = job["input"]
    api("progress", id=job["id"], progress=0.03, message="Video indiriliyor")
    src = download(job["sourceVideoUrl"], f"{tmp}/kaynak.mp4")
    sw, sh, _, total, _ = probe(src)
    size = "yatay" if sw > sh else "dikey"
    w, h = VIDEO_WH[size]
    if _wan is None:
        with Keepalive(job["id"], 0.05, "Video modeli hazırlanıyor"):
            wan_pipes()
    pipe = v2v_pipe()
    limit = min(total or 10, 10)
    frames = read_frames(src, w, h, fps=24, limit=limit)
    chunks, i = [], 0
    while len(frames) - i >= 17:
        n = min(121, ((len(frames) - i - 1) // 4) * 4 + 1)
        chunks.append((i, n))
        i += n
    if not chunks:
        raise RuntimeError("Video çok kısa (en az 1 sn)")
    strength = V2V_STRENGTH.get(inp.get("strength") or "orta", 0.65)
    steps = 25
    seed = int(time.time()) % 2**31
    out_frames = []
    for k, (a, n) in enumerate(chunks):
        def step(s_i, s_total, k=k):
            if s_i % 3 == 0:
                api("progress", id=job["id"], progress=round(0.1 + 0.8 * (k + s_i / max(1, s_total)) / len(chunks), 3), message=f"Parça {k + 1}/{len(chunks)} · adım {s_i}")
        g = torch.Generator("cuda").manual_seed(seed)
        vid = [Image.fromarray(f) for f in frames[a:a + n]]
        res = pipe(video=vid, prompt=inp["text"], negative_prompt=NEG, height=h, width=w, guidance_scale=5.0, strength=strength,
                   num_inference_steps=steps, generator=g,
                   callback_on_step_end=lambda p, s_i, ts, kw2: (step(s_i + 1, int(steps * strength)), kw2)[1]).frames[0]
        out_frames.extend(list(res))
    raw = f"{tmp}/ham.mp4"
    save_mp4(out_frames, raw, fps=24)
    final = f"{tmp}/video.mp4"
    mux_audio(raw, src, final, length=len(out_frames) / 24)
    return [upload(ups["video"], final)]


# ── Kalite artırma (Real-ESRGAN, spandrel) ──

def sr_model(scale):
    if scale not in _sr:
        import torch
        from spandrel import ModelLoader

        m = ModelLoader().load_from_file(f"{AI_MODELS}/realesrgan/RealESRGAN_x{scale}.pth")
        _sr[scale] = m.to("cuda").eval().to(torch.float16) if m.supports_half else m.to("cuda").eval()
    return _sr[scale]


def sr_array(arr, scale, tile=512, pad=16):
    """uint8 HxWx3 → büyütülmüş uint8 (karo karo; büyük görüntüde bellek taşmasın)."""
    import numpy as np
    import torch

    m = sr_model(scale)
    dt = torch.float16 if getattr(m, "supports_half", False) else torch.float32
    h, w = arr.shape[:2]
    out = np.zeros((h * scale, w * scale, 3), dtype=np.uint8)
    with torch.inference_mode():
        for y in range(0, h, tile):
            for x in range(0, w, tile):
                y0, x0, y1, x1 = max(0, y - pad), max(0, x - pad), min(h, y + tile + pad), min(w, x + tile + pad)
                t = torch.from_numpy(np.ascontiguousarray(arr[y0:y1, x0:x1])).to("cuda").permute(2, 0, 1)[None].to(dt) / 255.0
                r = m(t).clamp(0, 1)[0].permute(1, 2, 0).float().mul(255).round().byte().cpu().numpy()
                ty, tx = (y - y0) * scale, (x - x0) * scale
                hh, ww = min(tile, h - y) * scale, min(tile, w - x) * scale
                out[y * scale:y * scale + hh, x * scale:x * scale + ww] = r[ty:ty + hh, tx:tx + ww]
    return out


def run_upscale(job, tmp, ups):
    import numpy as np
    from PIL import Image

    inp = job["input"]
    need("upscale", job["id"], "Kalite artırma")
    url = job["sourceVideoUrl"]
    is_video = bool(re.search(r"\.(mp4|mov|webm)$", inp.get("sourcePath") or "", re.I))
    api("progress", id=job["id"], progress=0.05, message="Dosya indiriliyor")
    if not is_video:
        src = download(url, f"{tmp}/kaynak.img")
        im = Image.open(src).convert("RGB")
        scale = 4 if inp.get("scale") == 4 else 2
        # çok büyük görsel: sonuç en çok ~8K uzun kenar
        if max(im.size) * scale > 8192:
            r = 8192 / (max(im.size) * scale)
            im = im.resize((int(im.width * r), int(im.height * r)), Image.LANCZOS)
        api("progress", id=job["id"], progress=0.3, message=f"Görsel {scale}× büyütülüyor")
        big = Image.fromarray(sr_array(np.asarray(im), scale))
        p = f"{tmp}/gorsel.jpg"
        big.save(p, quality=95)
        return [upload(ups["image"], p)]
    src = download(url, f"{tmp}/kaynak.mp4")
    w, h, fps, total, _ = probe(src)
    if not w:
        raise RuntimeError("Video okunamadı")
    if total > 125:
        raise RuntimeError("Kalite artırma en çok 2 dakikalık video için")
    work = src
    if inp.get("smooth"):
        api("progress", id=job["id"], progress=0.08, message="Kareler çoğaltılıyor (akıcılık)")
        work = f"{tmp}/akici.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vf", f"minterpolate=fps={min(60, round(fps * 2))}:mi_mode=mci:mc_mode=aobmc:vsbmc=1",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-an", work], check=True, timeout=3600)
        fps = min(60, round(fps * 2))
    # 2× (uzun kenar en çok 3840)
    scale = 2
    sw, sh = w, h
    if max(w, h) * 2 > 3840:
        r = 1920 / max(w, h)
        sw, sh = int(w * r) // 2 * 2, int(h * r) // 2 * 2
    ow, oh = sw * scale, sh * scale
    reader = subprocess.Popen(["ffmpeg", "-v", "error", "-i", work, "-vf", f"scale={sw}:{sh}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    raw = f"{tmp}/ham.mp4"
    writer = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{ow}x{oh}", "-r", f"{fps:.3f}", "-i", "-",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", raw], stdin=subprocess.PIPE)
    fsize = sw * sh * 3
    n_total = max(1, int(total * fps))
    i = 0
    while True:
        b = reader.stdout.read(fsize)
        if not b or len(b) < fsize:
            break
        writer.stdin.write(sr_array(np.frombuffer(b, dtype=np.uint8).reshape(sh, sw, 3), scale, tile=768).tobytes())
        i += 1
        if i % 48 == 0:
            api("progress", id=job["id"], progress=round(0.1 + 0.85 * min(1, i / n_total), 3), message=f"Kare {i}/{n_total} büyütülüyor")
    writer.stdin.close()
    writer.wait()
    reader.wait()
    if writer.returncode != 0:
        raise RuntimeError("Video yazılamadı")
    final = f"{tmp}/video.mp4"
    mux_audio(raw, src, final)
    return [upload(ups["video"], final)]


# ── Şarkı / müzik (ACE-Step 1.5, venv-music) ──

def run_music(job, tmp, ups):
    inp = job["input"]
    need("music", job["id"], "Müzik")
    stop_avatar()
    unload_video()
    unload_image()
    import torch

    torch.cuda.empty_cache()
    dur = float(inp.get("duration") or 60)
    args = {"prompt": inp["text"], "lyrics": (inp.get("lyrics") or "").strip() or "[instrumental]", "duration": dur,
            "lang": inp.get("musicLang") or "tr", "out": f"{tmp}/sarki.wav", "model": os.environ.get("AI_MUSIC_MODEL", "ACE-Step/acestep-v15-xl-turbo-diffusers")}
    with open(f"{tmp}/muzik.json", "w") as f:
        json.dump(args, f)
    tick = Ticker(job["id"], 90 + dur * 0.6, "Şarkı üretiliyor")
    try:
        r = subprocess.run([VENV_MUSIC, "-u", os.path.join(AI_DIR, "music_engine.py"), f"{tmp}/muzik.json"], capture_output=True, text=True, timeout=3600,
                           # eksik model dosyası varsa indirebilsin (kurulum yarıda kaldıysa); varsa ağ kullanılmaz
                           env=dict(os.environ, HF_HUB_OFFLINE="0", TRANSFORMERS_OFFLINE="0", HF_HUB_DISABLE_XET="1"))
    finally:
        tick.done()
    tail = (r.stdout + r.stderr)[-2000:]
    print("  [muzik]", tail[-800:], flush=True)
    if r.returncode != 0 or not os.path.exists(args["out"]):
        raise RuntimeError(f"Müzik üretilemedi: {tail[-300:]}")
    mp3 = f"{tmp}/sarki.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", args["out"], "-codec:a", "libmp3lame", "-b:a", "320k", mp3], check=True)
    return [upload(ups["audio"], mp3)]


# ── Uzun konulu video (YouTube) ──

LOOK = {
    "gercekci": "photorealistic documentary photograph, natural light, high detail, 16:9",
    "illustrasyon": "detailed digital illustration, rich colors, documentary infographic style, 16:9",
}


def kenburns(img, wav, out, seg_len, zoom_in=True, W=1280, H=720, FPS=25):
    """Durağan görselde yavaş yakınlaşma/uzaklaşma (kayan nokta kırpma → titremesiz), ham kareler ffmpeg'e."""
    from PIL import Image

    im = Image.open(img).convert("RGB").resize((W, H), Image.LANCZOS)
    n = max(1, int(seg_len * FPS))
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-i", wav, "-filter_complex", f"[1:a]apad,atrim=0:{seg_len:.2f},aresample=44100[a]", "-map", "0:v", "-map", "[a]",
                            "-t", f"{seg_len:.2f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "160k", "-ac", "1", "-ar", "44100", out], stdin=subprocess.PIPE)
    for i in range(n):
        p = i / max(1, n - 1)
        z = 1 + 0.10 * (p if zoom_in else 1 - p)
        cw, ch = W / z, H / z
        x0, y0 = (W - cw) / 2, (H - ch) / 2
        enc.stdin.write(im.resize((W, H), Image.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch)).tobytes())
    enc.stdin.close()
    if enc.wait(timeout=600) != 0:
        raise RuntimeError("Parça videosu yazılamadı")


def fmt_ts(t):
    t = int(t)
    return f"{t // 3600}:{t // 60 % 60:02d}:{t % 60:02d}" if t >= 3600 else f"{t // 60:02d}:{t % 60:02d}"


def run_long(job, tmp, ups):
    import torch

    inp, voice = job["input"], job.get("voice")
    plan = inp.get("longPlan") or {}
    chapters = plan.get("chapters") or []
    if not chapters:
        raise RuntimeError("Bölüm planı yok")
    look = LOOK.get(inp.get("look") or "gercekci", LOOK["gercekci"])
    W, H, FPS = 1280, 720, 25
    stop_avatar()
    unload_video()
    total_segs = sum(len(c.get("segments") or []) for c in chapters)
    api("progress", id=job["id"], progress=0.02, message="Görsel modeli hazırlanıyor")
    with Keepalive(job["id"], 0.02, "Görsel modeli hazırlanıyor"):
        pipe = image_pipe()
        tts_model()
    seed = int(time.time()) % 2**31

    def make_image(prompt, path, k):
        g = torch.Generator("cuda").manual_seed(seed + k)
        im = pipe(prompt=f"{prompt}, {look}", height=H, width=W, num_inference_steps=9, guidance_scale=0.0, generator=g).images[0]
        im.convert("RGB").save(path, quality=92)

    parts, subs, marks = [], [], []
    t_cursor, k = 0.0, 0
    for ci, ch in enumerate(chapters):
        marks.append((t_cursor, ch.get("title") or f"Bölüm {ci + 1}"))
        for seg in ch.get("segments") or []:
            api("progress", id=job["id"], progress=round(0.04 + 0.9 * k / max(1, total_segs), 3), message=f"Bölüm {ci + 1}/{len(chapters)} · parça {k + 1}/{total_segs}")
            wav, img, mp4 = f"{tmp}/p{k}.wav", f"{tmp}/p{k}.jpg", f"{tmp}/p{k}.mp4"
            t0 = time.time()
            dur = synth((seg.get("spoken") or "").strip() or seg["narration"], wav, voice)
            t_tts = time.time() - t0
            t0 = time.time()
            make_image(seg["prompt"], img, k)
            t_gen = time.time() - t0
            seg_len = dur + 0.45
            t_img = time.time()
            kenburns(img, wav, mp4, seg_len, zoom_in=(k % 2 == 0), W=W, H=H, FPS=FPS)
            log(f"uzun parça {k + 1}/{total_segs}: ses {t_tts:.1f} sn · görsel {t_gen:.1f} sn · video {time.time() - t_img:.1f} sn ({seg_len:.1f} sn)")
            parts.append(mp4)
            # altyazı: cümlelere böl, süreyi uzunluğa göre paylaştır
            sents = [x for x in re.split(r"(?<=[.!?…])\s+", seg["narration"].strip()) if x]
            tot = sum(len(x) for x in sents) or 1
            a = t_cursor + 0.05
            for snt in sents:
                b = a + dur * len(snt) / tot
                subs.append((a, b, snt))
                a = b
            t_cursor += seg_len
            k += 1
    api("progress", id=job["id"], progress=0.95, message="Bölümler birleştiriliyor")
    listf = f"{tmp}/hepsi.txt"
    with open(listf, "w") as f:
        f.writelines(f"file '{x}'\n" for x in parts)
    final = f"{tmp}/video.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listf, "-c", "copy", "-movflags", "+faststart", final], check=True)
    thumb = f"{tmp}/kapak.jpg"
    make_image(plan.get("thumbnail") or plan.get("title") or inp["text"], thumb, 99991)
    srt = f"{tmp}/altyazi.srt"
    write_srt(subs, srt)
    desc = f"{tmp}/aciklama.txt"
    with open(desc, "w", encoding="utf-8") as f:
        f.write((plan.get("title") or "").strip() + "\n\n")
        f.write((plan.get("description") or "").strip() + "\n\n")
        f.write("Bölümler:\n" + "".join(f"{fmt_ts(t)} {title}\n" for t, title in marks))
        f.write("\nBu videonun görselleri ve seslendirmesi yapay zekâ ile üretilmiştir.\n")
    return [upload(ups["video.mp4"], final), upload(ups["kapak.jpg"], thumb), upload(ups["altyazi.srt"], srt), upload(ups["aciklama.txt"], desc)]


# ───────── SPİKERLİ SUNUM ve ÇİZGİ SKEÇ (birleştirme: compose.py) ─────────

SKEC_EXPR = {
    "normal": "calm neutral expression",
    "mutlu": "big happy smile",
    "saskin": "surprised face, wide open eyes, raised eyebrows",
    "kizgin": "angry face, frowning eyebrows",
    "uzgun": "sad face, droopy eyes",
    "dusunceli": "thoughtful face, one hand on chin",
}


def _composer():
    if AI_DIR not in sys.path:
        sys.path.insert(0, AI_DIR)
    import compose

    return compose


def z_image(prompt, path, w, h, seed):
    import torch

    g = torch.Generator("cuda").manual_seed(int(seed) % 2**31)
    im = image_pipe()(prompt=prompt, height=h, width=w, num_inference_steps=9, guidance_scale=0.0, generator=g).images[0]
    im.convert("RGB").save(path, quality=92)
    return path


def fetch_image(url, path):
    """Haber görselini indirir; resim değilse None."""
    try:
        download(url, path)
        from PIL import Image

        with Image.open(path) as im:
            im.verify()
        return path
    except Exception as e:  # noqa: BLE001
        log(f"haber görseli alınamadı: {str(e)[:120]}")
        return None


def avatar_video(job, wav, prompt, tmp, p0, p1):
    """Tek ses dosyası için konuşan spiker videosu (InfiniteTalk). Döner: mp4 yolu."""
    src = job["imageUrl"]
    img = download(src, f"{tmp}/portre.img")
    loaded = _avatar is not None and _avatar.poll() is None
    msg = "Avatar modeli yükleniyor (ilk işte birkaç dakika)" if not loaded else "Spiker videosu üretiliyor"
    api("progress", id=job["id"], progress=p0, message=msg)
    with Keepalive(job["id"], p0, msg):
        avatar_proc()
    C = _composer()
    dur = C.wav_seconds(wav)
    chunks = max(1, -(-int(dur * 25) // 72))
    tick = Ticker(job["id"], chunks * 75, f"Spiker videosu üretiliyor (~{dur:.0f} sn konuşma)")
    try:
        _avatar.stdin.write(json.dumps({"image": img, "audio": wav, "prompt": prompt, "out": f"{tmp}/spiker"}) + "\n")
        _avatar.stdin.flush()
        res = read_avatar(timeout=3 * 3600)
    finally:
        tick.done()
    if not res or not res.get("ok"):
        if res and res.get("event") == "died":
            stop_avatar()
        raise RuntimeError((res or {}).get("error") or f"Avatar motoru yanıt vermedi: {res}")
    log(f"spiker videosu {res.get('seconds')} sn ({res.get('audioSeconds')} sn konuşma)")
    api("progress", id=job["id"], progress=p1, message="Spiker videosu hazır")
    return res["out"]


def run_sunum(job, tmp, ups):
    C = _composer()
    inp, voice = job["input"], job.get("voice")
    plan = inp.get("sunumPlan") or {}
    beats_in = plan.get("beats") or []
    if not beats_in:
        raise RuntimeError("Sunum planı yok")
    media = job.get("mediaUrls") or []
    stop_avatar()
    unload_video()
    api("progress", id=job["id"], progress=0.02, message="Seslendiriliyor")
    with Keepalive(job["id"], 0.02, "Ses modeli hazırlanıyor"):
        tts_model()
    beats = []
    for i, b in enumerate(beats_in):
        api("progress", id=job["id"], progress=round(0.03 + 0.12 * i / len(beats_in), 3), message=f"Seslendirme {i + 1}/{len(beats_in)}")
        raw = f"{tmp}/b{i}_raw.wav"
        synth((b.get("spoken") or "").strip() or b["text"], raw, voice)
        wav = C.to_pcm(raw, f"{tmp}/b{i}.wav")
        beats.append({"layout": b.get("layout") or "spiker", "text": b["text"], "wav": wav, "dur": C.wav_seconds(wav) + 0.3, "image": None, "presenter": None})
    # görseller: önce haberin kendi fotoğrafı, yoksa AI görsel (temsili)
    need = [i for i, b in enumerate(beats) if b["layout"] in ("gorsel", "bolunmus")]
    seed = int(time.time()) % 2**31
    for n, i in enumerate(need):
        api("progress", id=job["id"], progress=round(0.15 + 0.1 * n / max(1, len(need)), 3), message=f"Görsel {n + 1}/{len(need)}")
        src = beats_in[i]
        idx = src.get("image")
        path = None
        if isinstance(idx, int) and 0 <= idx < len(media):
            path = fetch_image(media[idx], f"{tmp}/foto{i}.jpg")
        if not path:
            prompt = (src.get("prompt") or plan.get("headline") or "city news scene").strip()
            w, h = (720, 1280) if beats[i]["layout"] == "gorsel" else (1024, 1024)
            path = z_image(f"{prompt}, photorealistic documentary photograph, natural light, no text, no logos", f"{tmp}/ai{i}.jpg", w, h, seed + i)
        beats[i]["image"] = path
    unload_image()
    offs, ptotal = C.plan_presenter(beats)
    if offs:
        pres_wav = f"{tmp}/spiker.wav"
        order = sorted(offs)
        # cümleler arasında 0,3 sn sessizlik (parça süresiyle aynı) → kesim noktaları sesle örtüşür
        starts = C.concat_wavs([beats[i]["wav"] for i in order], pres_wav, gap=0.3)
        offs = dict(zip(order, starts))
        pv = avatar_video(job, pres_wav, inp.get("prompt"), tmp, 0.27, 0.85)
        for i, o in offs.items():
            beats[i]["presenter"] = (pv, o)
    stop_avatar()
    api("progress", id=job["id"], progress=0.86, message="Sahneler birleştiriliyor")
    final, srt = f"{tmp}/video.mp4", f"{tmp}/altyazi.srt"
    C.build_sunum(
        beats, tmp, final, srt,
        headline=plan.get("headline") or inp["text"], name=plan.get("name") or "NaHaber", role=plan.get("role") or "NaHaber",
        tag=plan.get("tag"), accent=plan.get("accent") or "#e31b23",
        on_progress=lambda k, n: api("progress", id=job["id"], progress=round(0.86 + 0.12 * k / max(1, n), 3), message=f"Sahne {k + 1}/{n}"),
    )
    return [upload(ups["video.mp4"], final), upload(ups["altyazi.srt"], srt)]


def run_skec(job, tmp, ups):
    C = _composer()
    inp = job["input"]
    plan = inp.get("skecPlan") or {}
    cast = inp.get("cast") or []
    lines_in = plan.get("lines") or []
    voices = job.get("castVoices") or []
    if not lines_in or not cast:
        raise RuntimeError("Skeç planı yok")
    stop_avatar()
    unload_video()
    api("progress", id=job["id"], progress=0.02, message="Çizim modeli hazırlanıyor")
    with Keepalive(job["id"], 0.02, "Çizim modeli hazırlanıyor"):
        image_pipe()
    bg = None
    if plan.get("scene"):
        bg = z_image(f"{plan['scene']}, simple hand-drawn pencil sketch background, minimal clean lines, white paper, soft pastel, no people, no text",
                     f"{tmp}/zemin.jpg", 720, 1280, int(time.time()))
    # karakter çizimleri: aynı tohum + aynı tarif → her skeçte aynı karakter
    sprites = []
    used = [{"normal"} | {ln.get("expression") or "normal" for ln in lines_in if ln.get("speaker") == ci} for ci in range(len(cast))]
    total = sum(len(u) * 2 for u in used)
    k = 0
    for ci, c in enumerate(cast):
        s = {}
        for e in sorted(used[ci]):
            s[e] = {}
            for mouth, mtxt in (("closed", "mouth closed"), ("open", "mouth wide open while talking")):
                api("progress", id=job["id"], progress=round(0.05 + 0.3 * k / max(1, total), 3), message=f"Karakter çizimi {k + 1}/{total}")
                prompt = (f"{c['look']}, {SKEC_EXPR.get(e, SKEC_EXPR['normal'])}, {mtxt}, simple black ink line-art cartoon character, "
                          "minimal doodle comic style, thick clean outlines, flat light colors, full body standing, facing viewer, centered, pure white background, no text")
                s[e][mouth] = z_image(prompt, f"{tmp}/k{ci}_{e}_{mouth}.png", 768, 1152, c.get("seed") or 1234 + ci)
                k += 1
        sprites.append(s)
    unload_image()
    api("progress", id=job["id"], progress=0.36, message="Ses modeli hazırlanıyor")
    with Keepalive(job["id"], 0.36, "Ses modeli hazırlanıyor"):
        tts_model()
    lines = []
    for i, ln in enumerate(lines_in):
        spk = int(ln.get("speaker") or 0)
        spk = spk if 0 <= spk < len(cast) else 0
        api("progress", id=job["id"], progress=round(0.37 + 0.3 * i / len(lines_in), 3), message=f"Replik {i + 1}/{len(lines_in)}")
        v = voices[spk] if spk < len(voices) else None
        raw = f"{tmp}/l{i}_raw.wav"
        synth((ln.get("spoken") or "").strip() or ln["text"], raw, v)
        # klon ses yoksa karakterler ses tonuyla ayrılır
        wav = C.to_pcm(raw, f"{tmp}/l{i}.wav", tone=None if v else cast[spk].get("tone"))
        lines.append({"speaker": spk, "text": ln["text"], "expression": ln.get("expression") or "normal", "wav": wav})
    api("progress", id=job["id"], progress=0.7, message="Skeç çiziliyor")
    final, srt = f"{tmp}/video.mp4", f"{tmp}/altyazi.srt"
    C.build_skec(lines, sprites, tmp, final, srt, background=bg, title=plan.get("title") if inp.get("showTitle", True) else None,
                 on_progress=lambda f, n: api("progress", id=job["id"], progress=round(0.7 + 0.28 * f / max(1, n), 3), message="Skeç çiziliyor"))
    return [upload(ups["video.mp4"], final), upload(ups["altyazi.srt"], srt)]


def stop_avatar():
    global _avatar
    if _avatar is not None:
        _avatar.kill()
        _avatar = None
        log("avatar motoru durduruldu")


def avatar_proc():
    """Avatar motorunu (venv-it) başlatır, model yüklenene kadar bekler."""
    global _avatar
    if _avatar is not None and _avatar.poll() is None:
        return _avatar
    unload_image()
    unload_video()
    env = dict(os.environ, PATH=f"{os.path.dirname(VENV_IT)}:{os.environ.get('PATH', '')}", PYTORCH_CUDA_ALLOC_CONF="expandable_segments:True")
    _avatar = subprocess.Popen(
        [VENV_IT, "-u", os.path.join(AI_DIR, "avatar_engine.py")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        env=env,
    )
    msg = read_avatar(timeout=1800)
    if not msg or msg.get("event") != "loaded":
        stop_avatar()
        raise RuntimeError(f"Avatar modeli yüklenemedi: {msg}")
    log(f"avatar motoru hazır ({msg.get('seconds')} sn, büyük kart={msg.get('big')})")
    return _avatar


def read_avatar(timeout):
    """Motorun '@@' satırını bekler; diğer satırları günlüğe yazar."""
    t = time.time()
    while time.time() - t < timeout:
        line = _avatar.stdout.readline()
        if not line:
            if _avatar.poll() is not None:
                return {"event": "died", "code": _avatar.returncode}
            continue
        line = line.rstrip()
        if line.startswith("@@"):
            return json.loads(line[2:])
        if line and not line.startswith("  0%") and "it/s]" not in line[-8:]:
            print("  [it]", line[:300], flush=True)
    return None


# ───────── İş yürütme ─────────


def upload(u, path):
    with open(path, "rb") as f:
        r = requests.put(u["url"], data=f, headers={"Content-Type": u["contentType"]}, timeout=600)
    if not r.ok:
        raise RuntimeError(f"Yükleme başarısız ({r.status_code})")
    return u["path"]


class Ticker:
    """Uzun işlerde tahmini ilerlemeyi siteye bildirir (sinyal yerine de geçer)."""

    def __init__(self, job_id, est_seconds, message):
        self.id, self.est, self.msg, self.t0 = job_id, max(30, est_seconds), message, time.time()
        self.stop = threading.Event()
        self.th = threading.Thread(target=self.run, daemon=True)
        self.th.start()

    def run(self):
        while not self.stop.wait(45):
            p = min(0.95, (time.time() - self.t0) / self.est)
            api("progress", id=self.id, progress=round(p, 3), message=self.msg)

    def done(self):
        self.stop.set()


class Keepalive:
    """Model yüklenirken (ilerleme verilemeyen uzun bekleme) siteye 60 sn'de bir sinyal gönderir;
    yoksa site 6 dk sinyalsizlikte GPU'yu çökmüş sayıp kapatır."""

    def __init__(self, job_id, progress, message):
        self.args = dict(id=job_id, progress=progress, message=message)
        self.stop = threading.Event()
        threading.Thread(target=self.run, daemon=True).start()

    def run(self):
        while not self.stop.wait(60):
            api("progress", **self.args)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.stop.set()


def run_job(job, tmp):
    t0 = time.time()
    typ, inp = job["type"], job["input"]
    # çıktı yükleme bağlantıları: türüne (audio/video/…) ve dosya adına göre
    ups = {**{u["kind"]: u for u in job["uploads"]}, **{os.path.basename(u["path"]): u for u in job["uploads"]}}
    voice = job.get("voice")
    if inp.get("voiceId") and not voice:
        raise RuntimeError("Seçilen klon ses bulunamadı")
    uploaded = []
    if typ == "tts":
        api("progress", id=job["id"], progress=0.1, message="Klon sesle seslendiriliyor" if voice else "Seslendiriliyor")
        wav, mp3 = f"{tmp}/ses.wav", f"{tmp}/ses.mp3"
        synth((inp.get("spoken") or "").strip() or inp["text"], wav, voice)
        to_mp3(wav, mp3)
        uploaded.append(upload(ups["audio"], mp3))
    elif typ == "image":
        import torch

        from_size = {"dikey": (720, 1280), "yatay": (1280, 720), "kare": (1024, 1024)}
        w, h = from_size.get(inp.get("size") or "dikey", (720, 1280))
        api("progress", id=job["id"], progress=0.1, message="Görsel modeli hazırlanıyor")
        pipe = image_pipe()
        img_ups = [u for u in job["uploads"] if u["kind"] == "image"]
        for i, u in enumerate(img_ups):
            api("progress", id=job["id"], progress=0.2 + 0.7 * i / len(img_ups), message=f"Görsel {i + 1}/{len(img_ups)}")
            g = torch.Generator("cuda").manual_seed(int(time.time() * 1000) % 2**31 + i)
            im = pipe(prompt=inp["text"], height=h, width=w, num_inference_steps=9, guidance_scale=0.0, generator=g).images[0]
            p = f"{tmp}/g{i}.jpg"
            im.convert("RGB").save(p, quality=90)
            uploaded.append(upload(u, p))
    elif typ == "avatar":
        api("progress", id=job["id"], progress=0.03, message="Ses hazırlanıyor")
        wav, mp3 = f"{tmp}/ses.wav", f"{tmp}/ses.mp3"
        dur = synth((inp.get("spoken") or "").strip() or inp["text"], wav, voice)
        to_mp3(wav, mp3)
        img = f"{tmp}/portre"
        src = job["imageUrl"]
        if src.startswith("/"):
            src = BASE + src
        r = requests.get(src, timeout=60, headers={"User-Agent": "NaHaber-AI-Worker/1.0"})
        r.raise_for_status()
        ext = ".png" if r.content[:4] == b"\x89PNG" else ".jpg"
        img += ext
        with open(img, "wb") as f:
            f.write(r.content)
        loaded = _avatar is not None and _avatar.poll() is None
        msg = "Avatar modeli yükleniyor (ilk işte birkaç dakika)" if not loaded else "Video üretiliyor"
        api("progress", id=job["id"], progress=0.08, message=msg)
        with Keepalive(job["id"], 0.08, msg):
            avatar_proc()
        chunks = max(1, -(-int(dur * 25) // 72))
        tick = Ticker(job["id"], chunks * 75, f"Video üretiliyor (~{dur:.0f} sn konuşma)")
        try:
            _avatar.stdin.write(json.dumps({"image": img, "audio": wav, "prompt": inp.get("prompt"), "out": f"{tmp}/video"}) + "\n")
            _avatar.stdin.flush()
            res = read_avatar(timeout=3 * 3600)
        finally:
            tick.done()
        if not res or not res.get("ok"):
            if res and res.get("event") == "died":
                stop_avatar()
            raise RuntimeError((res or {}).get("error") or f"Avatar motoru yanıt vermedi: {res}")
        log(f"avatar videosu {res.get('seconds')} sn ({res.get('audioSeconds')} sn konuşma)")
        uploaded.append(upload(ups["video"], res["out"]))
        uploaded.append(upload(ups["audio"], mp3))
    elif typ == "video":
        wait_ffmpeg()
        size = inp.get("videoSize") or "dikey"
        steps = 40 if inp.get("videoQuality") == "iyi" else 25
        api("progress", id=job["id"], progress=0.03, message="Video modeli hazırlanıyor" if _wan is None else "Video üretiliyor")
        if _wan is None:
            with Keepalive(job["id"], 0.03, "Video modeli hazırlanıyor"):
                wan_pipes()
        image = None
        if job.get("imageUrl"):
            w, h = VIDEO_WH.get(size, VIDEO_WH["dikey"])
            image = fit_image(download(job["imageUrl"], f"{tmp}/baslangic.img"), w, h)

        def step(i, total):
            if i % 3 == 0:
                api("progress", id=job["id"], progress=round(0.1 + 0.85 * i / total, 3), message=f"Video üretiliyor · adım {i}/{total}")

        raw = f"{tmp}/ham.mp4"
        gen_clip(inp["text"], raw, size=size, steps=steps, image=image, on_step=step)
        final = f"{tmp}/video.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", final], check=True)
        uploaded.append(upload(ups["video"], final))
    elif typ == "film":
        wait_ffmpeg()
        uploaded += run_film(job, tmp, ups)
    elif typ == "ceviri":
        wait_ffmpeg()
        uploaded += run_translate(job, tmp, ups)
    elif typ == "v2v":
        wait_ffmpeg()
        uploaded += run_v2v(job, tmp, ups)
    elif typ == "kalite":
        wait_ffmpeg()
        uploaded += run_upscale(job, tmp, ups)
    elif typ == "muzik":
        wait_ffmpeg()
        uploaded += run_music(job, tmp, ups)
    elif typ == "uzun":
        wait_ffmpeg()
        uploaded += run_long(job, tmp, ups)
    elif typ == "sunum":
        wait_ffmpeg()
        uploaded += run_sunum(job, tmp, ups)
    elif typ == "skec":
        wait_ffmpeg()
        uploaded += run_skec(job, tmp, ups)
    else:
        raise RuntimeError(f"Bilinmeyen iş türü: {typ}")
    return uploaded, time.time() - t0


def main():
    log(f"worker başladı pod={POD} site={BASE}")
    api("heartbeat", gpuName=gpu_name())
    # Hızlı işler için TTS'i baştan yükle
    try:
        tts_model()
    except Exception:  # noqa: BLE001
        traceback.print_exc()
    api("heartbeat", ready=True, gpuName=gpu_name())
    idle_since = time.time()
    while True:
        if time.time() - STARTED > CLAIM_LIFE:
            self_terminate("azami ömür")
        res = api("claim")
        if res is None:
            time.sleep(10)
            continue
        if res.get("exit"):
            self_terminate("site kapat dedi (boşta)")
        job = res.get("job")
        if not job:
            # yerel emniyet: site yanıt verse de 30 dk iş gelmezse kapan
            if time.time() - idle_since > 1800:
                self_terminate("30 dk iş yok")
            time.sleep(6)
            continue
        log(f"iş {job['id']} ({job['type']})")
        tmp = tempfile.mkdtemp(prefix=f"{job['id']}_", dir="/tmp")
        try:
            uploaded, secs = run_job(job, tmp)
            api("complete", id=job["id"], gpuSeconds=round(secs, 1), uploaded=uploaded)
            log(f"iş {job['id']} bitti {secs:.0f} sn")
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            api("fail", id=job["id"], error=f"{type(e).__name__}: {e}"[:380])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            idle_since = time.time()


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        sys.exit(1)
