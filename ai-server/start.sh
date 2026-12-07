#!/bin/bash
# NaHaber AI Stüdyo — pod açılış komutu (RunPod "args": bash /workspace/ai/start.sh)
# Ağ diski /workspace: venv'ler, modeller, kod. Konteyner diski her açılışta boştur.
export PATH=/workspace/bin:$PATH
export HF_HOME=/workspace/hf HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
export UV_PYTHON_INSTALL_DIR=/workspace/uv-python
export AI_MODELS=/workspace/models IT_DIR=/workspace/ai/InfiniteTalk IT_BF16_DIR=/workspace/models/Wan2.1-I2V-14B-480P/bf16
mkdir -p /workspace/logs
LOG=/workspace/logs/worker-$(date +%Y%m%d-%H%M%S)-${RUNPOD_POD_ID}.log
export AI_LOG=$LOG
# eski günlükleri temizle (14 gün)
find /workspace/logs -name 'worker-*.log' -mtime +14 -delete 2>/dev/null
# ffmpeg (Ubuntu deposundan) arka planda; worker gerekince bekler
( apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg ) >/dev/null 2>&1 &

# sonradan eklenen bileşenler (kalite artırma, müzik): eksikse arka planda kurulur, işçi gerekince bekler
[ -f /workspace/ai/ensure.sh ] && nohup bash /workspace/ai/ensure.sh >>/workspace/logs/ensure.log 2>&1 &

LIFE=${AI_MAX_LIFETIME_SECONDS:-14400}
timeout $((LIFE + 300)) /workspace/venv-main/bin/python -u /workspace/ai/worker.py >>"$LOG" 2>&1
RC=$?
echo "worker çıktı ($RC) — pod kapatılıyor" >>"$LOG"
# günlüğün sonunu siteye gönder (AI Stüdyo → «Son GPU günlüğü»; pod kapanınca disk günlüğüne erişilemiyor)
python3 - "$LOG" "$RC" <<'PY' >>"$LOG" 2>&1 || true
import json, os, subprocess, sys, urllib.request
def tail(p, n=6000):
    try:
        with open(p, "rb") as f:
            f.seek(0, 2); f.seek(max(0, f.tell() - n)); return f.read().decode("utf-8", "replace")
    except OSError as e:
        return f"({p} okunamadı: {e})"
df = subprocess.run(["df", "-h", "/workspace", "/"], capture_output=True, text=True).stdout
text = f"çıkış kodu {sys.argv[2]}\n{df}\n--- worker ---\n{tail(sys.argv[1], 7000)}\n--- ensure ---\n{tail('/workspace/logs/ensure.log', 1500)}\n--- boot ---\n{tail('/workspace/logs/boot.log', 600)}"
req = urllib.request.Request(os.environ["AI_SITE_BASE"].rstrip("/") + "/api/ai-studio/worker", data=json.dumps({"action": "log", "text": text}).encode(),
    headers={"Authorization": "Bearer " + os.environ["AI_WORKER_TOKEN"], "X-Pod-Id": os.environ.get("RUNPOD_POD_ID", ""), "Content-Type": "application/json", "User-Agent": "NaHaber-AI-Worker/1.0"})
print("günlük gönderildi", urllib.request.urlopen(req, timeout=30).status)
PY

# Worker hangi sebeple çıkarsa çıksın pod kapanır (boşa ücret yazmasın)
for i in 1 2 3 4 5 6; do
  if [ -n "$RUNPOD_API_KEY" ] && [ -n "$RUNPOD_POD_ID" ]; then
    curl -s -o /dev/null -w "%{http_code}\n" -X DELETE -H "Authorization: Bearer $RUNPOD_API_KEY" \
      "https://api.runpod.io/v2/pods/$RUNPOD_POD_ID" >>"$LOG" 2>&1
  fi
  command -v runpodctl >/dev/null && runpodctl remove pod "$RUNPOD_POD_ID" >>"$LOG" 2>&1
  sleep 60
done
# kapatılamadıysa: site bekçisi (sinyal kesildi → 6 dk) kapatır; burada boşta bekle
sleep infinity
