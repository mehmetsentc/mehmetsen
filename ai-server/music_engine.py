"""
NaHaber AI Stüdyo — şarkı / müzik motoru (venv-music içinde, işçi her şarkı için ayrı süreç olarak çağırır).
ACE-Step 1.5 (diffusers AceStepPipeline, Apache 2.0). Girdi: JSON dosyası
  {prompt, lyrics, duration, lang, out, model}
Çıktı: 48 kHz stereo WAV (out). Son satır: @@{"ok": true, ...}
"""
import json
import sys
import time

import soundfile as sf
import torch
from diffusers import AceStepPipeline

a = json.load(open(sys.argv[1]))
t = time.time()
pipe = AceStepPipeline.from_pretrained(a["model"], torch_dtype=torch.bfloat16).to("cuda")
print(f"model yüklendi {time.time() - t:.0f} sn", flush=True)
kw = dict(prompt=a["prompt"], lyrics=a["lyrics"], audio_duration=float(a["duration"]))
lang_used = a.get("lang") or "en"
try:
    out = pipe(vocal_language=lang_used, **kw).audios
except (ValueError, KeyError) as e:
    # dil kodu desteklenmiyorsa (ör. Türkçe listede yoksa) dil belirtmeden dene
    print(f"dil '{lang_used}' kabul edilmedi ({e}); dil belirtilmeden üretiliyor", flush=True)
    lang_used = None
    out = pipe(**kw).audios
audio = out[0]
arr = audio.T.cpu().float().numpy() if audio.dim() == 2 else audio.cpu().float().numpy()
sf.write(a["out"], arr, getattr(pipe, "sample_rate", 48000))
print("@@" + json.dumps({"ok": True, "seconds": round(time.time() - t, 1), "lang": lang_used}), flush=True)
