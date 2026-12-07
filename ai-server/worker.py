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
STARTED = time.time()
VENV_IT = os.environ.get("VENV_IT", "/workspace/venv-it/bin/python")
AI_DIR = os.path.dirname(os.path.abspath(__file__))

S = requests.Session()
S.headers.update({"Authorization": f"Bearer {TOKEN}", "X-Pod-Id": POD, "User-Agent": "NaHaber-AI-Worker/1.0"})


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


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


def self_terminate(reason):
    log(f"KAPANIŞ: {reason}")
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
_img = None
_avatar = None  # subprocess.Popen


def tts_model():
    global _tts
    if _tts is None:
        from voxcpm.core import VoxCPM

        t = time.time()
        _tts = VoxCPM.from_pretrained(hf_model_id="Trendyol/Trendyol-TTS", load_denoiser=False, optimize=False)
        log(f"TTS yüklendi {time.time() - t:.0f} sn")
    return _tts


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
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-t", "30", "-ac", "1", "-ar", "16000", ref], check=True)
    # Okunan metin yalnız kayıt kırpılmadıysa (≤30 sn) birebir eşleşir → devam kipi (daha benzer ses)
    text = voice.get("text") if voice.get("text") and 0 < dur <= 30.5 else None
    _voice_cache[vid] = (ref, text)
    log(f"klon ses hazır {vid} ({dur:.1f} sn örnek, metin={'var' if text else 'yok'})")
    return ref, text


def synth(text, wav_path, voice=None):
    import numpy as np
    import soundfile as sf

    m = tts_model()
    sr = m.tts_model.sample_rate
    ref, ref_text = voice_ref(voice)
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
        t = time.time()
        _img = ZImagePipeline.from_pretrained("Tongyi-MAI/Z-Image-Turbo", torch_dtype=torch.bfloat16).to("cuda")
        log(f"Z-Image yüklendi {time.time() - t:.0f} sn")
    return _img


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


def run_job(job, tmp):
    t0 = time.time()
    typ, inp, ups = job["type"], job["input"], {u["kind"]: u for u in job["uploads"]}
    voice = job.get("voice")
    if inp.get("voiceId") and not voice:
        raise RuntimeError("Seçilen klon ses bulunamadı")
    uploaded = []
    if typ == "tts":
        api("progress", id=job["id"], progress=0.1, message="Klon sesle seslendiriliyor" if voice else "Seslendiriliyor")
        wav, mp3 = f"{tmp}/ses.wav", f"{tmp}/ses.mp3"
        synth(inp["text"], wav, voice)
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
        dur = synth(inp["text"], wav, voice)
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
        api("progress", id=job["id"], progress=0.08, message="Avatar modeli yükleniyor (ilk işte birkaç dakika)" if not loaded else "Video üretiliyor")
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
        if time.time() - STARTED > MAX_LIFE:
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
