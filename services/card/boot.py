"""
Kiralık kartın önyüklemesi. Yalnız standart kütüphane kullanır; üç ayrı süreç olarak çalışır:
  guard   : süre dolunca kartı siler. Üretim programından bağımsızdır.
  run     : programı siteden alıp çalıştırır, hata olursa son satırları siteye gönderir.
  destroy : kartı siler; silinene kadar yineler.
Kart kendini Vast.ai'nin karta verdiği, yalnız bu kartı yönetebilen CONTAINER_API_KEY ile siler.
"""
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request

DIR = os.path.dirname(os.path.abspath(__file__))


RESOLV = "/etc/resolv.conf"


def explain(e):
    """Hatanın kısa nedeni. Kartın ad sunucusu yanıt vermiyorsa herkese açık olanlar eklenir."""
    why = getattr(e, "reason", None)
    if isinstance(why, socket.gaierror):
        try:
            with open(RESOLV, encoding="utf-8") as f:
                old = f.read()
            if "1.1.1.1" not in old:
                with open(RESOLV, "w", encoding="utf-8") as f:
                    f.write("nameserver 1.1.1.1\nnameserver 8.8.8.8\n" + old)
        except OSError as x:
            print("ad sunucusu değiştirilemedi:", type(x).__name__, flush=True)
    return f"{type(e).__name__} {getattr(e, 'code', '') or type(why).__name__ + ' ' + str(why)[:120]}"


def site(action, timeout=60, **body):
    req = urllib.request.Request(
        os.environ["NH_SITE"] + "/api/ai-studio/card",
        data=json.dumps({"action": action, **body}).encode(),
        headers={
            "Authorization": "Bearer " + os.environ["NH_TOKEN"], "X-Card": os.environ["NH_CARD"], "X-Rent": os.environ["NH_RENT"],
            "Content-Type": "application/json", "User-Agent": "NaHaber-Card/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def destroy():
    while True:
        key = os.environ.get("CONTAINER_API_KEY", "")
        number = re.sub(r"\D", "", os.environ.get("CONTAINER_ID", ""))
        try:
            req = urllib.request.Request(f"https://console.vast.ai/api/v0/instances/{number}/", method="DELETE", headers={"Authorization": "Bearer " + key, "User-Agent": "NaHaber-Card/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                print("silme istendi", r.status, flush=True)
        except Exception as e:  # noqa: BLE001
            print("silme yinelenecek:", explain(e), flush=True)
        time.sleep(30)


def expired(started, clock=time.monotonic, wall=time.time):
    """Kartın saati yanlış olabilir: açılıştan geçen süre ya da saat, hangisi önce dolarsa."""
    return clock() - started >= float(os.environ["NH_LIFE"]) or wall() >= float(os.environ["NH_END"])


def guard():
    started = time.monotonic()
    while not expired(started):
        time.sleep(10)
    print("süre doldu", flush=True)
    destroy()


def run():
    program = None
    for _ in range(40):
        try:
            program = site("code").get("program")
            if program:
                break
        except Exception as e:  # noqa: BLE001
            print("program alınamadı:", explain(e), flush=True)
            if getattr(e, "code", 0) == 401:
                return
        time.sleep(15)
    if not program:
        return
    path = os.path.join(DIR, "nahaber_card.py")
    with open(path, "w", encoding="utf-8") as f:
        f.write(program)
    log = os.path.join(DIR, "card.log")
    with open(log, "wb") as f:
        code = subprocess.run([sys.executable, "-u", path], stdout=f, stderr=subprocess.STDOUT).returncode
    with open(log, "rb") as f:
        text = f.read()[-12000:].decode("utf-8", "replace")
    print(text, flush=True)
    try:
        site("log", text=f"çıkış {code}\n{text}")
    except Exception as e:  # noqa: BLE001
        print("günlük gönderilemedi:", type(e).__name__, flush=True)


if __name__ == "__main__":
    {"guard": guard, "run": run, "destroy": destroy}[sys.argv[1]]()
