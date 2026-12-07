#!/bin/bash
# NaHaber AI Stüdyo — sonradan eklenen bileşenleri kurar. start.sh her açılışta ARKA PLANDA çalıştırır:
# kuruluysa saniyeler sürer; ilk kez kuruluyorsa (~10–20 dk) işçi o bileşeni isteyen işi bekletir (worker.py → need()).
# Başarılı adım: /workspace/ai/.ok-<ad>   başarısız: /workspace/ai/.fail-<ad> (günlüğün sonu)   günlük: /workspace/logs/ensure-<ad>.log
export PATH=/workspace/bin:$PATH
export HF_HOME=/workspace/hf UV_PYTHON_INSTALL_DIR=/workspace/uv-python UV_LINK_MODE=copy UV_CACHE_DIR=/root/.uv-cache
unset HF_HUB_OFFLINE TRANSFORMERS_OFFLINE
A=/workspace/ai
M=/workspace/models
mkdir -p /workspace/logs $M
exec 9>$A/.ensure.lock
flock -n 9 || { echo "ensure zaten çalışıyor"; exit 0; }

free_gb() { df -BG --output=avail /workspace | tail -1 | tr -dc '0-9'; }

step() {
  local name=$1 min_gb=$2
  shift 2
  [ -f $A/.ok-$name ] && return 0
  rm -f $A/.fail-$name
  if [ "$(free_gb)" -lt "$min_gb" ]; then
    echo "Model diskinde yer yok: $(free_gb) GB boş, en az ${min_gb} GB gerekli" > $A/.fail-$name
    return 1
  fi
  echo "== $name kuruluyor ($(date))"
  if ( set -euo pipefail; "$@" ) >>/workspace/logs/ensure-$name.log 2>&1; then
    touch $A/.ok-$name
    echo "== $name tamam"
  else
    tail -c 600 /workspace/logs/ensure-$name.log > $A/.fail-$name
    echo "== $name BAŞARISIZ"
  fi
}

upscale() {
  VIRTUAL_ENV=/workspace/venv-main uv pip install -q einops
  VIRTUAL_ENV=/workspace/venv-main uv pip install -q --no-deps "spandrel>=0.4"
  mkdir -p $M/realesrgan
  /workspace/venv-main/bin/python - <<'PY'
from huggingface_hub import hf_hub_download
for f in ("RealESRGAN_x2.pth", "RealESRGAN_x4.pth"):
    hf_hub_download("ai-forever/Real-ESRGAN", f, local_dir="/workspace/models/realesrgan")
import spandrel
for s in (2, 4):
    m = spandrel.ModelLoader().load_from_file(f"/workspace/models/realesrgan/RealESRGAN_x{s}.pth")
    print("UPSCALE_OK", s, m.scale)
PY
}

music() {
  [ -x /workspace/venv-music/bin/python ] || uv venv -q -p 3.11 /workspace/venv-music
  VIRTUAL_ENV=/workspace/venv-music uv pip install -q torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cu128
  VIRTUAL_ENV=/workspace/venv-music uv pip install -q "diffusers>=0.39" transformers accelerate safetensors soundfile numpy huggingface_hub sentencepiece
  VIRTUAL_ENV=/workspace/venv-music uv pip install -q torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cu128
  /workspace/venv-music/bin/python -c "from huggingface_hub import snapshot_download; snapshot_download('${AI_MUSIC_MODEL:-ACE-Step/acestep-v15-xl-turbo-diffusers}', max_workers=16)"
  /workspace/venv-music/bin/python -c "from diffusers import AceStepPipeline; print('MUSIC_OK')"
}

step upscale 3 upscale
step music 30 music
echo "ensure bitti ($(date)) · boş: $(free_gb) GB"
