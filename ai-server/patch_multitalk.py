"""
InfiniteTalk wan/multitalk.py yamaları (kurulumda bir kez çalıştırılır):
  - 14B ağırlıklar önceden bf16'ya çevrilmiş parçalardan (IT_BF16_DIR) doğrudan GPU'ya yüklenir
    → 50 GB RAM'li makinelerde bellek taşması (OOM) olmaz, yükleme hızlıdır.
  - IT_KEEP_ON_GPU=1 ise model GPU'da kalır (80 GB kart); değilse CPU'ya alınır (offload modu).
"""
import sys

path = sys.argv[1]
src = open(path, encoding="utf-8").read()

start = src.index("            if dit_path is None:\n                init_contexts = [no_init_weights()]")
end = src.index("                self.model.load_state_dict(merged_state_dict)\n", start) + len(
    "                self.model.load_state_dict(merged_state_dict)\n"
)

new = '''            if dit_path is None:
                import gc, glob
                wan_config = json.load(open(os.path.join(checkpoint_dir, "config.json")))
                torch.set_default_dtype(self.param_dtype)
                with torch.device(self.device):
                    self.model = WanModel(weight_init=False, **wan_config)
                torch.set_default_dtype(torch.float32)
                bf16_dir = os.environ.get("IT_BF16_DIR") or os.path.join(checkpoint_dir, "bf16")
                weight_files = sorted(glob.glob(os.path.join(bf16_dir, "*.safetensors")))
                if not weight_files:
                    weight_files = sorted(glob.glob(os.path.join(checkpoint_dir, "diffusion_pytorch_model-*.safetensors")))
                weight_files.append(f"{infinitetalk_dir}")
                for weight_file in weight_files:
                    sd = load_file(weight_file, device=str(self.device))
                    sd = {k: v.to(self.param_dtype) for k, v in sd.items()}
                    self.model.load_state_dict(sd, strict=False)
                    del sd
                    gc.collect()
                    torch.cuda.empty_cache()
                if os.environ.get("IT_KEEP_ON_GPU") != "1":
                    self.model.to("cpu")
                    torch.cuda.empty_cache()
'''
src = src[:start] + new + src[end:]
open(path, "w", encoding="utf-8").write(src)
print("multitalk.py yamalandı")
