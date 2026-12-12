#!/bin/bash
# NaHaber AI Stüdyo — sonradan eklenen bileşenleri kurar. start.sh her açılışta ARKA PLANDA çalıştırır:
# kuruluysa saniyeler sürer; ilk kez kuruluyorsa (~10–20 dk) işçi o bileşeni isteyen işi bekletir (worker.py → need()).
# Başarılı adım: /workspace/ai/.ok-<ad>   başarısız: /workspace/ai/.fail-<ad> (günlüğün sonu)   günlük: /workspace/logs/ensure-<ad>.log
export PATH=/workspace/bin:$PATH
export HF_HOME=/workspace/hf UV_PYTHON_INSTALL_DIR=/workspace/uv-python UV_LINK_MODE=copy UV_CACHE_DIR=/root/.uv-cache
unset HF_HUB_OFFLINE TRANSFORMERS_OFFLINE
# xet indirme parça önbelleği (hf/xet) ağ diskinde onlarca GB tutabiliyor → klasik HTTP indirme
export HF_HUB_DISABLE_XET=1
A=/workspace/ai
M=/workspace/models
mkdir -p /workspace/logs $M
exec 9>$A/.ensure.lock
flock -n 9 || { echo "ensure zaten çalışıyor"; exit 0; }

# Ağ diskinde df kotayı göstermez (paylaşımlı dosya sistemi) → boş yer = disk boyutu − kullanılan (du)
VOL_GB=${AI_VOLUME_GB:-180}
used_gb() { du -sxBG /workspace 2>/dev/null | cut -f1 | tr -dc '0-9'; }
free_gb() {
  local d q
  d=$(df -BG --output=avail /workspace | tail -1 | tr -dc '0-9')
  q=$((VOL_GB - $(used_gb)))
  [ "$q" -lt "$d" ] && echo "$q" || echo "$d"
}

# Güvenle silinebilen çöp: indirme önbellekleri, yarım dosyalar, eski günlükler, geçici iş klasörleri
cleanup() {
  rm -rf /workspace/hf/xet /workspace/hf/hub/.locks /workspace/.cache/pip /workspace/.cache/uv /workspace/.cache/huggingface/xet 2>/dev/null
  find /workspace/hf -name '*.incomplete' -delete 2>/dev/null
  find /workspace/logs -type f -mtime +3 -delete 2>/dev/null
  find /workspace/logs -type f -size +20M -delete 2>/dev/null
  find /workspace/tmp /workspace/jobs /workspace/ai/tmp -mindepth 1 -maxdepth 1 -mmin +120 -exec rm -rf {} + 2>/dev/null
  true
}

# Müzik modeli tam mı? (önceki indirme disk dolunca yarım kalmış olabilir → işareti kaldır, yeniden indirilsin)
music_complete() {
  /workspace/venv-music/bin/python - <<'PY'
import os, sys
from huggingface_hub import HfApi, hf_hub_download
repo = os.environ.get("AI_MUSIC_MODEL", "ACE-Step/acestep-v15-xl-turbo-diffusers")
missing = []
try:
    files = HfApi().list_repo_files(repo)
except Exception as e:
    # Hub'a ulaşılamadı: model eksik SAYILMAZ (önceden kurulmuş modelin işareti silinip 30 GB boş yer istenmesin)
    print("müzik dosya listesi alınamadı, kurulu kabul edildi:", type(e).__name__)
    sys.exit(0)
for f in files:
    try:
        hf_hub_download(repo, f, local_files_only=True)
    except Exception:
        missing.append(f)
print("eksik müzik dosyası:", len(missing), missing[:5])
sys.exit(1 if missing else 0)
PY
}

# Disk dökümü → siteye (AI Stüdyo → «Son GPU günlüğü»)
report() {
  local txt
  txt=$( {
    echo "DİSK RAPORU ($1) · disk ${VOL_GB} GB · kullanılan $(used_gb) GB · boş $(free_gb) GB"
    du -xhd2 /workspace 2>/dev/null | sort -h | tail -30
    echo "--- müzik ---"; ls -la $A/.ok-* $A/.fail-* 2>/dev/null
  } )
  echo "$txt"
  echo "$txt" > /workspace/logs/disk-report.txt
  [ -n "$AI_SITE_BASE" ] && [ -n "$AI_WORKER_TOKEN" ] && REPORT="$txt" python3 - <<'PY' || true
import json, os, urllib.request
req = urllib.request.Request(os.environ["AI_SITE_BASE"].rstrip("/") + "/api/ai-studio/worker",
    data=json.dumps({"action": "log", "text": os.environ["REPORT"]}).encode(),
    headers={"Authorization": "Bearer " + os.environ["AI_WORKER_TOKEN"], "X-Pod-Id": os.environ.get("RUNPOD_POD_ID", ""), "Content-Type": "application/json", "User-Agent": "NaHaber-AI-Worker/1.0"})
print("disk raporu gönderildi", urllib.request.urlopen(req, timeout=30).status)
PY
}

# Müzik modeli için gereken boş yer: tam model ~30 GB; yarım inmişse yalnız kalan kısım (+3 GB pay)
music_need_gb() {
  local have
  have=$(du -scBG /workspace/hf/hub/models--ACE-Step--* 2>/dev/null | tail -1 | cut -f1 | tr -dc '0-9')
  have=${have:-0}
  local need=$((30 - have + 3))
  [ "$need" -lt 5 ] && need=5
  [ "$need" -gt 30 ] && need=30
  echo "$need"
}

step() {
  local name=$1 min_gb=$2
  shift 2
  [ -f $A/.ok-$name ] && return 0
  rm -f $A/.fail-$name
  if [ "$(free_gb)" -lt "$min_gb" ]; then
    echo "GPU model diskinde yer yok: $(free_gb) GB boş, ${min_gb} GB gerekli. AI Stüdyo → Son GPU günlüğü'ndeki disk raporuna bakın; gerekirse RunPod ağ diski büyütülmeli (ücretli, onayınızla)." > $A/.fail-$name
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

cleanup
if [ -f $A/.ok-music ] && ! music_complete >>/workspace/logs/ensure-music.log 2>&1; then
  rm -f $A/.ok-music   # snapshot_download eksikleri tamamlar
fi
step upscale 3 upscale
step music "$(music_need_gb)" music
report "kurulum sonrası"
echo "ensure bitti ($(date)) · boş: $(free_gb) GB"
