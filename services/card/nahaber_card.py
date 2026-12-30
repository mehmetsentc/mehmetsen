"""
Kiralık kartta çalışan üretim programı. Her kart tek tür üretir ve yalnız kendi modelini indirir:
  ses: Trendyol-TTS · gorsel: FLUX.2 klein 4B · muzik: ACE-Step 1.5 · video: Wan 2.2 5B
İşi siteden çeker, sonucu imzalı adrese yükler. Site «çık» derse ya da 10 dakika ulaşılamazsa kapanır; önyükleme kartı siler.
"""
import base64
import io
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.request

from boot import DIR, site

KIND = os.environ.get("NH_CARD", "")
os.environ.setdefault("HF_HOME", os.path.join(DIR, "hf"))
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
now = {"ready": False, "stage": "Kart açıldı", "job": None, "progress": 0.0}


def beat():
    seen = time.monotonic()
    while True:
        try:
            r = site("beat", timeout=30, **now)
            seen = time.monotonic()
            if r.get("exit"):
                print("site kapanmasını istedi", flush=True)
                os._exit(0)
        except Exception as e:  # noqa: BLE001
            print("sinyal gönderilemedi:", type(e).__name__, getattr(e, "code", ""), flush=True)
            if getattr(e, "code", 0) == 401 or time.monotonic() - seen > 600:
                os._exit(3)
        time.sleep(15)


def stage(text):
    now["stage"] = text
    print(text, flush=True)


def pip(*packages):
    # Sistemdeki torch korunur: başka sürüm inerse ekran kartı sürücüsüyle uyuşmayabilir.
    import importlib.metadata as md

    path = os.path.join(DIR, "sabit.txt")
    with open(path, "w") as f:
        for name in ("torch", "torchvision", "torchaudio"):
            try:
                f.write(f"{name}=={md.version(name)}\n")
            except md.PackageNotFoundError:
                pass
        f.write("torchcodec==0.10.*\n")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--no-cache-dir", "--break-system-packages", "--root-user-action=ignore", "-c", path, *packages], check=True)


def apt(*packages):
    subprocess.run("apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends " + " ".join(packages), shell=True, check=True, stdout=subprocess.DEVNULL)


def model_files(name):
    from huggingface_hub import snapshot_download

    # Depo kökündeki tek parça kopya kullanılmaz; yalnız diffusers klasörleri iner.
    return snapshot_download(name, allow_patterns=["*/*", "model_index.json"], ignore_patterns=["assets/*", "examples/*"])


def memory_gb():
    import torch

    return torch.cuda.get_device_properties(0).total_memory / 1024**3


DIFFUSERS = ["diffusers==0.44.0", "transformers", "accelerate", "sentencepiece", "protobuf", "ftfy", "imageio", "imageio-ffmpeg", "pillow", "huggingface_hub"]


class Picture:
    def __init__(self):
        stage("Paketler kuruluyor")
        pip(*DIFFUSERS)
        stage("Görsel modeli indiriliyor")
        path = model_files("black-forest-labs/FLUX.2-klein-4B")
        stage("Model yükleniyor")
        import torch
        from diffusers import Flux2KleinPipeline

        self.pipe = Flux2KleinPipeline.from_pretrained(path, torch_dtype=torch.bfloat16)
        self.pipe.enable_model_cpu_offload()

    def run(self, job):
        for n in range(job["count"]):
            image = self.pipe(prompt=job["prompt"], width=job["width"], height=job["height"], guidance_scale=1.0, num_inference_steps=4).images[0]
            out = io.BytesIO()
            image.save(out, "JPEG", quality=95)
            now["progress"] = (n + 1) / (job["count"] + 1)
            yield out.getvalue()


NEGATIVE = "色调艳丽，过曝，静态，细节模糊不清，字幕，画面静止，最差质量，低质量，JPEG压缩残留，畸形的，杂乱的背景"
FPS = 24


class Video:
    def __init__(self):
        stage("Paketler kuruluyor")
        pip(*DIFFUSERS)
        stage("Video modeli indiriliyor")
        path = model_files("Wan-AI/Wan2.2-TI2V-5B-Diffusers")
        stage("Model yükleniyor")
        import torch
        from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline

        self.big = memory_gb() >= 40
        vae = AutoencoderKLWan.from_pretrained(path, subfolder="vae", torch_dtype=torch.float32)
        self.text = WanPipeline.from_pretrained(path, vae=vae, torch_dtype=torch.bfloat16)
        if self.big:
            self.text.to("cuda")
        else:
            vae.enable_tiling()
        # Aynı ağırlıklar; ikinci kez yüklenmez.
        parts = {k: v for k, v in self.text.components.items() if k in ("tokenizer", "text_encoder", "vae", "scheduler", "transformer")}
        self.image = WanImageToVideoPipeline(**parts, image_encoder=None, image_processor=None, expand_timesteps=True)
        self.active = None

    def pick(self, pipe):
        if not self.big and self.active is not pipe:
            if self.active is not None:
                self.active.remove_all_hooks()
            pipe.enable_model_cpu_offload()
            self.active = pipe
        return pipe

    def run(self, job):
        from diffusers.utils import export_to_video
        from PIL import Image

        size = {"width": job["width"], "height": job["height"]}

        def step(_pipe, i, _t, kw):
            now["progress"] = 0.9 * (i + 1) / job["steps"]
            return kw

        args = {**size, "prompt": job["prompt"], "negative_prompt": NEGATIVE, "num_frames": job["seconds"] * FPS // 4 * 4 + 1, "guidance_scale": 5.0, "num_inference_steps": job["steps"], "callback_on_step_end": step}
        if job.get("image"):
            first = Image.open(io.BytesIO(base64.b64decode(job["image"]))).convert("RGB").resize((size["width"], size["height"]))
            frames = self.pick(self.image)(image=first, **args).frames[0]
        else:
            frames = self.pick(self.text)(**args).frames[0]
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "video.mp4")
            export_to_video(frames, path, fps=FPS)
            with open(path, "rb") as f:
                yield f.read()


ACE = os.path.join(DIR, "ace-step")
ACE_URL = "https://github.com/ace-step/ACE-Step-1.5/archive/refs/tags/v0.1.6.tar.gz"


def ace_packages(pyproject):
    """nano-vllm yalnız vLLM motorunda gerekir; burada PyTorch motoru kullanılır. torch sistemde hazırdır."""
    import tomllib

    name = lambda d: re.split(r"[\s<>=!~;\[]", d, maxsplit=1)[0].lower()  # noqa: E731
    return [d for d in tomllib.loads(pyproject)["project"]["dependencies"] if name(d) not in ("torch", "torchvision", "torchaudio", "nano-vllm")]


class Music:
    def __init__(self):
        stage("Paketler kuruluyor")
        apt("ffmpeg")
        with urllib.request.urlopen(ACE_URL, timeout=120) as r:
            with tarfile.open(fileobj=io.BytesIO(r.read()), mode="r:gz") as t:
                t.extractall(DIR, filter="data")
        os.rename(os.path.join(DIR, "ACE-Step-1.5-0.1.6"), ACE)
        with open(os.path.join(ACE, "pyproject.toml"), encoding="utf-8") as f:
            pip("setuptools", *ace_packages(f.read()))
        os.environ["ACESTEP_PROJECT_ROOT"] = ACE
        sys.path.insert(0, ACE)
        stage("Müzik modeli indiriliyor")
        from pathlib import Path

        from acestep.handler import AceStepHandler
        from acestep.llm_inference import LLMHandler
        from acestep.model_downloader import ensure_main_model

        models = os.path.join(ACE, "checkpoints")
        ensure_main_model(checkpoints_dir=Path(models))
        stage("Model yükleniyor")
        self.dit, self.llm = AceStepHandler(), LLMHandler()
        status, ok = self.dit.initialize_service(project_root=ACE, config_path="acestep-v15-turbo", device="cuda")
        if not ok:
            raise RuntimeError(status)
        status, ok = self.llm.initialize(checkpoint_dir=models, lm_model_path="acestep-5Hz-lm-1.7B", backend="pt", device="cuda")
        if not ok:
            raise RuntimeError(status)

    def run(self, job):
        from acestep.inference import GenerationConfig, GenerationParams, generate_music

        lyrics = job["lyrics"].strip()
        params = GenerationParams(
            caption=job["prompt"][:512], lyrics=lyrics[:4096] or "[Instrumental]", instrumental=not lyrics,
            vocal_language=job["language"] if lyrics else "unknown", duration=job["seconds"], inference_steps=8, shift=3.0, thinking=True,
        )
        with tempfile.TemporaryDirectory() as d:
            r = generate_music(self.dit, self.llm, params, GenerationConfig(batch_size=1, audio_format="mp3"), save_dir=d)
            if not r.success:
                raise RuntimeError(r.error)
            with open(r.audios[0]["path"], "rb") as f:
                yield f.read()


def sentences(text, limit=220):
    out, buf = [], ""
    for p in re.split(r"(?<=[.!?…])\s+", text.strip()):
        if buf and len(buf) + len(p) >= limit:
            out.append(buf)
            buf = p
        else:
            buf = f"{buf} {p}".strip()
    return [*out, buf] if buf else out


class Speech:
    def __init__(self):
        stage("Paketler kuruluyor")
        apt("ffmpeg", "libsndfile1")
        pip("voxcpm==2.0.3", "soundfile", "numpy", "setuptools<81")
        stage("Ses modeli indiriliyor")
        from voxcpm.core import VoxCPM

        self.model = VoxCPM.from_pretrained(hf_model_id="Trendyol/Trendyol-TTS", load_denoiser=False, optimize=False)

    def reference(self, voice, d):
        """Örnek kayıt: en çok 30 sn, tek kanal. Okunan metin yalnız kayıt kırpılmadıysa kullanılır."""
        if not voice:
            return {}
        raw, wav = os.path.join(d, "ornek"), os.path.join(d, "ornek.wav")
        with urllib.request.urlopen(voice["url"], timeout=60) as r, open(raw, "wb") as f:
            f.write(r.read())
        length = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", raw], capture_output=True, text=True, check=True).stdout.strip() or 0)
        text = voice.get("text") if 0 < length <= 30.5 else None
        cut = "" if text else ",silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", f"highpass=f=70,afftdn=nf=-25{cut},loudnorm=I=-20:TP=-2:LRA=11", "-t", "30", "-ac", "1", "-ar", "16000", wav], check=True)
        return {"reference_wav_path": wav, **({"prompt_wav_path": wav, "prompt_text": text} if text else {})}

    def run(self, job):
        import numpy as np
        import soundfile as sf

        rate = self.model.tts_model.sample_rate
        with tempfile.TemporaryDirectory() as d:
            ref = self.reference(job.get("voice"), d)
            parts, pieces = sentences(job["prompt"]), []
            for n, s in enumerate(parts):
                if pieces:
                    pieces.append(np.zeros(int(rate * 0.25), dtype=np.float32))
                audio = np.asarray(self.model.generate(text=s, cfg_value=2.0, inference_timesteps=16, max_len=4096, normalize=True, denoise=False, **ref), dtype=np.float32)
                pieces.append(audio)
                if not ref:
                    # Örnek yoksa model her parçada başka ses seçebilir: ilk parçanın sesi öbürlerinde sürdürülür.
                    first = os.path.join(d, "ilk.wav")
                    sf.write(first, audio, rate)
                    ref = {"reference_wav_path": first}
                now["progress"] = 0.95 * (n + 1) / len(parts)
            wav, mp3 = os.path.join(d, "ses.wav"), os.path.join(d, "ses.mp3")
            sf.write(wav, np.concatenate(pieces), rate)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "128k", mp3], check=True)
            with open(mp3, "rb") as f:
                yield f.read()


ENGINES = {"ses": Speech, "gorsel": Picture, "muzik": Music, "video": Video}


def upload(target, data):
    for n in range(4):
        try:
            req = urllib.request.Request(target["url"], data=data, method="PUT", headers={"Content-Type": target["contentType"]})
            with urllib.request.urlopen(req, timeout=300):
                return
        except Exception:  # noqa: BLE001
            if n == 3:
                raise
            time.sleep(5 * (n + 1))


def report(action, **body):
    """Sonuç bildirimi kaybolursa iş takılı görünür; birkaç kez denenir."""
    for n in range(5):
        try:
            return site(action, timeout=120, **body)
        except Exception as e:  # noqa: BLE001
            print("bildirilemedi:", action, type(e).__name__, flush=True)
            time.sleep(5 * (n + 1))
    return None


def work(engine, job):
    started = time.time()
    now.update(job=job["id"], progress=0.01)
    try:
        for target, data in zip(job["uploads"], engine.run(job)):
            upload(target, data)
        report("done", id=job["id"], seconds=round(time.time() - started))
    except Exception as e:  # noqa: BLE001 — iş hatası kartı kapatmaz
        print("iş başarısız:", repr(e)[:2000], flush=True)
        report("fail", id=job["id"], error="OUT_OF_MEMORY" if "out of memory" in str(e).lower() else "FAILED")
        import torch

        torch.cuda.empty_cache()
    finally:
        now.update(job=None, progress=0.0)


def main():
    threading.Thread(target=beat, daemon=True).start()
    engine = ENGINES[KIND]()
    now.update(ready=True, stage="")
    site("beat", **now)
    while True:
        try:
            r = site("claim", timeout=120)
        except Exception as e:  # noqa: BLE001 — bağlantı kesintisini sinyal süreci sınırlar
            print("iş sorulamadı:", type(e).__name__, flush=True)
            r = {}
        if r.get("exit"):
            return
        if r.get("job"):
            work(engine, r["job"])
        else:
            time.sleep(10)


if __name__ == "__main__":
    main()
