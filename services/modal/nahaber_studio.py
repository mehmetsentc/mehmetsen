"""
NaHaber AI Stüdyo, Modal üretim uygulaması: görsel (FLUX.2 klein 4B), video (Wan 2.2 5B), müzik (ACE-Step 1.5).

Yayına alma: `modal deploy services/modal/nahaber_studio.py`
Modelleri kart açmadan bir kez indirme: `modal run services/modal/nahaber_studio.py::download`
Adres: https://<workspace>--nahaber-studio.modal.run (yalnız Proxy Token ile açılır).

Kart yalnız iş gelince açılır, iş bitince IDLE saniye sonra kapanır. Model başına en çok bir kart çalışır,
süresi TIMEOUT ile sınırlıdır. Her yanıt, işin yaklaşık tutarını (`usd`) bildirir; panel bunu aylık krediden düşer.
"""
import base64
import io
import os
import tempfile
import time
from pathlib import Path

import modal

APP = "nahaber-studio"
MODELS_DIR = "/models"
IDLE = 45
# Kart, IDLE dolduktan sonra da bir süre açık kalıyor: 30 Ara 2026'da 5 iş Modal faturasında 0,48 $, 45 sn payla 0,36 $ çıktı.
IDLE_BILLED = 100
TIMEOUT = 15 * 60
# Saniye başına ücret (modal.com/pricing, 30 Ara 2026). İşlemci ve bellek kartla birlikte yazılır.
GPU_RATE = {"a10": 0.000275, "l40s": 0.000553}
CPU, MEMORY_GIB = 4, 32
SIDE_RATE = CPU * 0.0000131 + MEMORY_GIB * 0.00000222
# Enter'dan önceki konteyner açılışı ölçülemez; pay bırakılır.
BOOT = 15

app = modal.App(APP)
volume = modal.Volume.from_name(f"{APP}-models", create_if_missing=True)
ENV = {"HF_HOME": f"{MODELS_DIR}/hf", "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True", "TOKENIZERS_PARALLELISM": "false"}

diffusers_image = (
    modal.Image.debian_slim(python_version="3.12")
    .uv_pip_install("torch", "torchvision", "diffusers==0.44.0", "transformers", "accelerate", "sentencepiece", "protobuf", "ftfy", "imageio", "imageio-ffmpeg", "pillow")
    .env(ENV)
)
ACE_ROOT = "/opt/ace-step"
CHECKPOINTS = f"{MODELS_DIR}/ace"
music_image = (
    modal.Image.from_registry("nvidia/cuda:13.0.0-cudnn-devel-ubuntu22.04", add_python="3.12")
    .apt_install("git", "ffmpeg")
    .run_commands(f"git clone --branch v0.1.6 --depth 1 https://github.com/ace-step/ACE-Step-1.5.git {ACE_ROOT}")
    .uv_pip_install(ACE_ROOT, "torchcodec==0.10.0", "torch~=2.10.0")
    .entrypoint([])
    .env({**ENV, "ACESTEP_PROJECT_ROOT": ACE_ROOT})
)
web_image = modal.Image.debian_slim(python_version="3.12").uv_pip_install("fastapi[standard]")


def gpu(kind: str, image: modal.Image):
    return app.cls(
        gpu=kind, image=image, volumes={MODELS_DIR: volume}, cpu=CPU, memory=MEMORY_GIB * 1024,
        max_containers=1, scaledown_window=IDLE, timeout=TIMEOUT, startup_timeout=TIMEOUT, retries=0,
    )


class Meter:
    """İşin tutarı: ilk işte açılış ve model yükleme de sayılır, kapanma beklemesi her işe yazılır (eksik değil fazla ölçer)."""

    def __init__(self, kind: str):
        self.rate = GPU_RATE[kind] + SIDE_RATE
        self.since = time.time() - BOOT

    def run(self, work) -> dict:
        start = self.since or time.time()
        self.since = None
        try:
            data, mime = work()
            out = {"file": base64.b64encode(data).decode(), "type": mime}
        except Exception as e:  # noqa: BLE001 — hata da tutarıyla birlikte panele döner
            print("iş başarısız:", repr(e))
            out = {"error": "OUT_OF_MEMORY" if "out of memory" in str(e).lower() else "FAILED"}
        return {**out, "usd": round((time.time() - start + IDLE_BILLED) * self.rate, 5)}


@gpu("a10", diffusers_image)
class Picture:
    @modal.enter()
    def load(self):
        self.meter = Meter("a10")
        import torch
        from diffusers import Flux2KleinPipeline

        self.pipe = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
        self.pipe.enable_model_cpu_offload()
        volume.commit()

    @modal.method()
    def run(self, job: dict) -> dict:
        def work():
            image = self.pipe(prompt=job["prompt"], width=job["width"], height=job["height"], guidance_scale=1.0, num_inference_steps=4).images[0]
            out = io.BytesIO()
            image.save(out, "JPEG", quality=95)
            return out.getvalue(), "image/jpeg"

        return self.meter.run(work)


NEGATIVE = "色调艳丽，过曝，静态，细节模糊不清，字幕，画面静止，最差质量，低质量，JPEG压缩残留，畸形的，杂乱的背景"
FPS = 24


@gpu("l40s", diffusers_image)
class Video:
    @modal.enter()
    def load(self):
        self.meter = Meter("l40s")
        import torch
        from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline

        name = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"
        vae = AutoencoderKLWan.from_pretrained(name, subfolder="vae", torch_dtype=torch.float32)
        self.text = WanPipeline.from_pretrained(name, vae=vae, torch_dtype=torch.bfloat16).to("cuda")
        # Aynı ağırlıklar; ikinci kez yüklenmez.
        parts = {k: v for k, v in self.text.components.items() if k in ("tokenizer", "text_encoder", "vae", "scheduler", "transformer")}
        self.image = WanImageToVideoPipeline(**parts, image_encoder=None, image_processor=None, expand_timesteps=True)
        volume.commit()

    @modal.method()
    def run(self, job: dict) -> dict:
        def work():
            from diffusers.utils import export_to_video
            from PIL import Image

            size = {"width": job["width"], "height": job["height"]}
            args = {**size, "prompt": job["prompt"], "negative_prompt": NEGATIVE, "num_frames": job["seconds"] * FPS // 4 * 4 + 1, "guidance_scale": 5.0, "num_inference_steps": 30}
            if job.get("image"):
                first = Image.open(io.BytesIO(base64.b64decode(job["image"]))).convert("RGB").resize((size["width"], size["height"]))
                frames = self.image(image=first, **args).frames[0]
            else:
                frames = self.text(**args).frames[0]
            with tempfile.TemporaryDirectory() as d:
                path = os.path.join(d, "video.mp4")
                export_to_video(frames, path, fps=FPS)
                with open(path, "rb") as f:
                    return f.read(), "video/mp4"

        return self.meter.run(work)


@gpu("a10", music_image)
class Music:
    @modal.enter()
    def load(self):
        self.meter = Meter("a10")
        from acestep.handler import AceStepHandler
        from acestep.llm_inference import LLMHandler
        from acestep.model_downloader import ensure_main_model

        ensure_main_model(checkpoints_dir=Path(CHECKPOINTS))
        # Handler ağırlıkları proje kökünün altında arar.
        link = f"{ACE_ROOT}/checkpoints"
        if not os.path.exists(link):
            os.symlink(CHECKPOINTS, link)
        self.dit, self.llm = AceStepHandler(), LLMHandler()
        status, ok = self.dit.initialize_service(project_root=ACE_ROOT, config_path="acestep-v15-turbo", device="cuda")
        if not ok:
            raise RuntimeError(status)
        status, ok = self.llm.initialize(checkpoint_dir=CHECKPOINTS, lm_model_path="acestep-5Hz-lm-1.7B", backend="pt", device="cuda")
        if not ok:
            raise RuntimeError(status)
        volume.commit()

    @modal.method()
    def run(self, job: dict) -> dict:
        def work():
            from acestep.inference import GenerationConfig, GenerationParams, generate_music

            lyrics = (job.get("lyrics") or "").strip()
            params = GenerationParams(
                caption=job["prompt"][:512], lyrics=lyrics[:4096] or "[Instrumental]", instrumental=not lyrics,
                vocal_language=job.get("language") or "unknown", duration=job["seconds"], inference_steps=8, shift=3.0, thinking=True,
            )
            with tempfile.TemporaryDirectory() as d:
                r = generate_music(self.dit, self.llm, params, GenerationConfig(batch_size=1, audio_format="mp3"), save_dir=d)
                if not r.success:
                    raise RuntimeError(r.error)
                with open(r.audios[0]["path"], "rb") as f:
                    return f.read(), "audio/mpeg"

        return self.meter.run(work)


@app.function(image=modal.Image.debian_slim(python_version="3.12").uv_pip_install("huggingface_hub"), volumes={MODELS_DIR: volume}, timeout=60 * 60)
def download():
    """Modelleri kartsız makinede indirir; ilk üretim kartı indirme beklemez."""
    from huggingface_hub import snapshot_download

    os.environ["HF_HOME"] = ENV["HF_HOME"]
    cache = f"{ENV['HF_HOME']}/hub"
    for name in ("black-forest-labs/FLUX.2-klein-4B", "Wan-AI/Wan2.2-TI2V-5B-Diffusers"):
        # Depo kökündeki tek parça kopya kullanılmaz; yalnız diffusers klasörleri iner.
        snapshot_download(name, cache_dir=cache, allow_patterns=["*/*", "model_index.json"])
    snapshot_download("ACE-Step/Ace-Step1.5", local_dir=CHECKPOINTS)
    volume.commit()


WORKERS = {"flux2-klein-4b": Picture, "wan22-5b": Video, "ace-step-15": Music}


@app.function(image=web_image, max_containers=2, scaledown_window=60, timeout=60)
@modal.concurrent(max_inputs=20)
@modal.asgi_app(label=APP, requires_proxy_auth=True)
def web():
    from fastapi import FastAPI, HTTPException
    from fastapi.responses import JSONResponse
    from pydantic import BaseModel, Field

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    class Job(BaseModel):
        model: str
        prompt: str = Field(min_length=1, max_length=4000)
        width: int = Field(default=0, ge=0, le=1536)
        height: int = Field(default=0, ge=0, le=1536)
        seconds: int = Field(default=0, ge=0, le=300)
        image: str | None = Field(default=None, max_length=12_000_000)
        lyrics: str | None = Field(default=None, max_length=8000)
        language: str | None = Field(default=None, max_length=8)

    @api.get("/health")
    def health():
        return {"app": APP, "models": list(WORKERS)}

    @api.post("/jobs")
    async def start(job: Job):
        worker = WORKERS.get(job.model)
        if not worker:
            raise HTTPException(400, "model")
        if job.model == "wan22-5b" and not 2 <= job.seconds <= 5:
            raise HTTPException(400, "seconds")
        call = await worker().run.spawn.aio(job.model_dump())
        return {"id": call.object_id}

    @api.get("/jobs/{call_id}")
    async def result(call_id: str):
        if not call_id.startswith("fc-"):
            raise HTTPException(400, "id")
        try:
            return {"state": "done", **await modal.FunctionCall.from_id(call_id).get.aio(timeout=0)}
        except modal.exception.OutputExpiredError:
            return {"state": "done", "error": "EXPIRED"}
        except modal.exception.FunctionTimeoutError:
            # Süre sınırına takılan iş kartı sonuna kadar kullanmıştır.
            return {"state": "done", "error": "TIMEOUT", "usd": round(TIMEOUT * (max(GPU_RATE.values()) + SIDE_RATE), 5)}
        except (TimeoutError, modal.exception.TimeoutError):
            return JSONResponse({"state": "running"}, 202)
        except Exception as e:  # noqa: BLE001
            print("iş okunamadı:", repr(e))
            return {"state": "done", "error": "FAILED"}

    return api
