#!/bin/bash
# NaHaber AI Stüdyo — ağ diskini (/workspace) BİR KEZ hazırlar. Kurulum pod'unda elle çalıştırılır:
#   bash /workspace/ai/setup.sh 2>&1 | tee /workspace/logs/setup.log
# Sonuç: /workspace/{venv-main,venv-it,uv-python,hf,models,ai/InfiniteTalk}
set -euo pipefail
export PATH=/workspace/bin:$HOME/.local/bin:$PATH
export HF_HOME=/workspace/hf
export UV_PYTHON_INSTALL_DIR=/workspace/uv-python UV_LINK_MODE=copy UV_CACHE_DIR=/root/.uv-cache
export HF_HUB_ENABLE_HF_TRANSFER=0
mkdir -p /workspace/bin /workspace/logs /workspace/models /workspace/hf
M=/workspace/models
W=$M/Wan2.1-I2V-14B-480P

if ! command -v uv >/dev/null; then
  curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null 2>&1
  cp "$HOME/.local/bin/uv" /workspace/bin/
fi
( apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg git ) >/dev/null 2>&1 || true

# ── venv-main: worker + TTS (VoxCPM2/Trendyol) + görsel (Z-Image) ──
if [ ! -x /workspace/venv-main/bin/python ]; then
  uv venv -q -p 3.11 /workspace/venv-main
  VIRTUAL_ENV=/workspace/venv-main uv pip install -q voxcpm==2.0.3 "diffusers>=0.36" transformers accelerate safetensors requests soundfile numpy huggingface_hub "setuptools<81"
  # voxcpm torchaudio'yu yükseltebiliyor → torch üçlüsünü en son sabitle
  VIRTUAL_ENV=/workspace/venv-main uv pip install -q torch==2.8.0 torchaudio==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cu128
fi
/workspace/venv-main/bin/python -c "import torch, voxcpm, diffusers; from diffusers import ZImagePipeline; print('MAIN_OK', torch.__version__, diffusers.__version__)"

# ── venv-it: InfiniteTalk (torch 2.4.1 + bilinen çalışan sürümler) ──
if [ ! -d /workspace/ai/InfiniteTalk ]; then
  git clone -q --depth 1 https://github.com/MeiGen-AI/InfiniteTalk.git /workspace/ai/InfiniteTalk
  /workspace/venv-main/bin/python /workspace/ai/patch_multitalk.py /workspace/ai/InfiniteTalk/wan/multitalk.py
fi
if [ ! -x /workspace/venv-it/bin/python ]; then
  uv venv -q -p 3.10 /workspace/venv-it
  export VIRTUAL_ENV=/workspace/venv-it
  uv pip install -q torch==2.4.1 torchvision==0.19.1 torchaudio==2.4.1 xformers==0.0.28 --index-url https://download.pytorch.org/whl/cu121
  uv pip install -q -r <(grep -viE "flash_attn|^torch|xformers|diffusers|transformers|peft|accelerate|optimum|xfuser" /workspace/ai/InfiniteTalk/requirements.txt)
  uv pip install -q "diffusers==0.33.1" "transformers==4.49.0" "peft==0.15.2" "accelerate==1.1.1" "optimum-quanto==0.2.6" "xfuser==0.4.1" \
    ninja "misaki[en]" librosa soundfile pyloudnorm \
    "https://github.com/Dao-AILab/flash-attention/releases/download/v2.7.4.post1/flash_attn-2.7.4.post1+cu12torch2.4cxx11abiFALSE-cp310-cp310-linux_x86_64.whl"
  unset VIRTUAL_ENV
fi
( cd /workspace/ai/InfiniteTalk && PATH=/workspace/venv-it/bin:$PATH /workspace/venv-it/bin/python -c "import wan, generate_infinitetalk; print('IT_OK')" )

# ── Modeller ──
/workspace/venv-main/bin/python - <<'PY'
from huggingface_hub import snapshot_download, hf_hub_download
M = "/workspace/models"
# TTS + görsel → HF önbelleği (HF_HOME)
snapshot_download("Trendyol/Trendyol-TTS", max_workers=16)
snapshot_download("Tongyi-MAI/Z-Image-Turbo", max_workers=16)
# Avatar
import glob
done = len(glob.glob(f"{M}/Wan2.1-I2V-14B-480P/bf16/*.safetensors")) >= 7
snapshot_download("Wan-AI/Wan2.1-I2V-14B-480P", local_dir=f"{M}/Wan2.1-I2V-14B-480P", max_workers=16,
                  ignore_patterns=["diffusion_pytorch_model-*"] if done else None)
snapshot_download("TencentGameMate/chinese-wav2vec2-base", local_dir=f"{M}/chinese-wav2vec2-base", max_workers=8)
hf_hub_download("TencentGameMate/chinese-wav2vec2-base", "model.safetensors", revision="refs/pr/1", local_dir=f"{M}/chinese-wav2vec2-base")
hf_hub_download("MeiGen-AI/InfiniteTalk", "single/infinitetalk.safetensors", local_dir=f"{M}/InfiniteTalk")
hf_hub_download("Kijai/WanVideo_comfy", "Wan21_T2V_14B_lightx2v_cfg_step_distill_lora_rank32.safetensors", local_dir=f"{M}/lora")
print("DL_OK")
PY

# ── 14B ağırlıklarını bf16'ya çevir (66 GB fp32 → ~33 GB), fp32 parçaları sil ──
/workspace/venv-main/bin/python - <<'PY'
import glob, os, torch
from safetensors.torch import load_file, save_file
W = "/workspace/models/Wan2.1-I2V-14B-480P"
os.makedirs(f"{W}/bf16", exist_ok=True)
for f in sorted(glob.glob(f"{W}/diffusion_pytorch_model-*.safetensors")):
    out = f"{W}/bf16/{os.path.basename(f)}"
    if not os.path.exists(out):
        sd = load_file(f)
        sd = {k: (v.to(torch.bfloat16) if v.is_floating_point() else v).contiguous() for k, v in sd.items()}
        save_file(sd, out + ".tmp")
        os.rename(out + ".tmp", out)
        del sd
    os.remove(f)
    print("bf16", os.path.basename(f), flush=True)
print("BF16_OK")
PY
# ── AI video (Wan2.2 TI2V-5B, diffusers), yazıya dökme (Whisper), çok dilli TTS (VoxCPM2) ──
VIRTUAL_ENV=/workspace/venv-main uv pip install -q ftfy
/workspace/venv-main/bin/python - <<'PY'
from huggingface_hub import snapshot_download
snapshot_download("Wan-AI/Wan2.2-TI2V-5B-Diffusers", max_workers=16)
snapshot_download("openai/whisper-large-v3-turbo", max_workers=8, allow_patterns=["*.json", "*.safetensors", "*.txt", "*.model"])
try:
    snapshot_download("openbmb/VoxCPM2", max_workers=8)
except Exception as e:
    print("VoxCPM2 tabanı indirilemedi (çeviri Trendyol-TTS ile çalışır):", e)
print("VIDEO_DL_OK")
PY
/workspace/venv-main/bin/python -c "import ftfy; from diffusers import WanPipeline, WanImageToVideoPipeline, AutoencoderKLWan; print('WAN_IMPORT_OK')"
du -sh /workspace/* 2>/dev/null
echo SETUP_DONE
