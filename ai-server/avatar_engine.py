"""
NaHaber AI Stüdyo — konuşan avatar motoru (InfiniteTalk, Wan2.1-I2V-14B 480p + lightx2v LoRA, 8 adım).

venv-it içinde ayrı süreç olarak çalışır; model BİR KEZ yüklenir, sonra stdin'den iş alır:
  istek  (stdin, tek satır JSON): {"image": "/tmp/x.png", "audio": "/tmp/x.wav", "prompt": "...", "out": "/tmp/out"}
  cevap  (stdout, "@@" ile başlayan satır): {"ok": true, "out": "/tmp/out.mp4", "seconds": 123.4} | {"ok": false, "error": "..."}
Diğer stdout satırları günlüktür.

GPU ≥ 70 GB: model tamamen GPU'da (offload yok, hızlı). Daha küçük kartta bellek boşaltmalı mod (yavaş).
"""
import json
import os
import sys
import time
import traceback

IT_DIR = os.environ.get("IT_DIR", "/workspace/ai/InfiniteTalk")
M = os.environ.get("AI_MODELS", "/workspace/models")
CKPT = f"{M}/Wan2.1-I2V-14B-480P"
sys.path.insert(0, IT_DIR)
os.chdir(IT_DIR)


def say(obj):
    sys.stdout.write("@@" + json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main():
    import torch
    import soundfile as sf

    total_gb = torch.cuda.get_device_properties(0).total_memory / 1024**3
    big = total_gb >= 70
    os.environ["IT_KEEP_ON_GPU"] = "1" if big else "0"
    print(f"[avatar] GPU {torch.cuda.get_device_name(0)} {total_gb:.0f} GB, mod={'tam GPU' if big else 'offload'}", flush=True)

    sys.argv = [
        "generate_infinitetalk.py",
        "--ckpt_dir", CKPT,
        "--wav2vec_dir", f"{M}/chinese-wav2vec2-base",
        "--infinitetalk_dir", f"{M}/InfiniteTalk/single/infinitetalk.safetensors",
        "--lora_dir", f"{M}/lora/Wan21_T2V_14B_lightx2v_cfg_step_distill_lora_rank32.safetensors",
        "--lora_scale", "1.0",
        "--sample_text_guide_scale", "1",
        "--sample_audio_guide_scale", "2",
        "--sample_steps", "8",
        "--sample_shift", "2",
        "--size", "infinitetalk-480",
        "--mode", "streaming",
        "--motion_frame", "9",
        "--input_json", "/dev/null",
    ]
    import generate_infinitetalk as G
    import wan

    args = G._parse_args()
    t0 = time.time()
    cfg = G.WAN_CONFIGS["infinitetalk-14B"]
    pipe = wan.InfiniteTalkPipeline(
        config=cfg,
        checkpoint_dir=CKPT,
        quant_dir=None,
        device_id=0,
        rank=0,
        t5_fsdp=False,
        dit_fsdp=False,
        use_usp=False,
        t5_cpu=False,
        lora_dir=args.lora_dir,
        lora_scales=args.lora_scale,
        quant=None,
        dit_path=None,
        infinitetalk_dir=args.infinitetalk_dir,
    )
    if not big:
        pipe.vram_management = True
        pipe.enable_vram_management(num_persistent_param_in_dit=10_000_000_000)
    fe, enc = G.custom_init("cpu", args.wav2vec_dir)
    print(f"[avatar] model yüklendi {time.time() - t0:.0f} sn", flush=True)
    say({"event": "loaded", "seconds": round(time.time() - t0, 1), "big": big})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        t1 = time.time()
        try:
            req = json.loads(line)
            work = req["out"] + "_work"
            os.makedirs(work, exist_ok=True)
            speech = G.audio_prepare_single(req["audio"])
            dur = len(speech) / 16000
            emb = G.get_embedding(speech, fe, enc)
            emb_path = os.path.join(work, "1.pt")
            sum_wav = os.path.join(work, "sum.wav")
            torch.save(emb, emb_path)
            sf.write(sum_wav, speech, 16000)
            clip = {
                "prompt": req.get("prompt") or "A person is talking.",
                "cond_video": req["image"],
                "cond_audio": {"person1": emb_path},
                "video_audio": sum_wav,
            }
            max_frames = min(2000, int(dur * 25) + 25)
            video = pipe.generate_infinitetalk(
                clip,
                size_buckget=args.size,
                motion_frame=args.motion_frame,
                frame_num=args.frame_num,
                shift=args.sample_shift,
                sampling_steps=args.sample_steps,
                text_guide_scale=args.sample_text_guide_scale,
                audio_guide_scale=args.sample_audio_guide_scale,
                seed=args.base_seed,
                offload_model=not big,
                max_frames_num=max_frames,
                color_correction_strength=args.color_correction_strength,
                extra_args=args,
            )
            G.save_video_ffmpeg(video, req["out"], [sum_wav], high_quality_save=False)
            del video
            torch.cuda.empty_cache()
            say({"ok": True, "out": req["out"] + ".mp4", "seconds": round(time.time() - t1, 1), "audioSeconds": round(dur, 2)})
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            torch.cuda.empty_cache()
            say({"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        say({"event": "fatal", "error": f"{type(e).__name__}: {e}"[:300]})
        sys.exit(1)
