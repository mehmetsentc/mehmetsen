"""Kurgu'nun geçiş seslerini sıfırdan üretir (kayıt ya da örnek kullanılmaz, telif yoktur).
Çalıştırma: python3 scripts/dev/make-transition-sfx.py <hedef klasör>"""
import math, random, struct, sys, wave

SR = 48_000


def noise(n, seed):
    r = random.Random(seed)
    return [r.uniform(-1, 1) for _ in range(n)]


def band(x, center, q=0.9):
    """Merkezi zamanla değişen bant geçiren süzgeç (state variable)."""
    low = b = 0.0
    out = []
    for i, v in enumerate(x):
        f = 2 * math.sin(math.pi * min(center(i / SR), SR / 7) / SR)
        low += f * b
        high = v - low - q * b
        b += f * high
        out.append(b)
    return out


def bell(t, peak, rise, fall):
    return math.exp(-(((t - peak) / (rise if t < peak else fall)) ** 2))


def save(path, x, level):
    n = len(x)
    edge = int(0.006 * SR)
    x = [v * min(1, i / edge, (n - 1 - i) / edge) for i, v in enumerate(x)]
    top = max(abs(v) for v in x)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(v / top * level * 32767)) for v in x))
    print(path, round(n / SR * 1000), "ms, tepe", round(max(range(n), key=lambda i: abs(x[i])) / SR * 1000), "ms")


def impact():
    n = int(1.3 * SR)
    hit = band(noise(n, 1), lambda t: 260)
    ph, out = 0.0, []
    for i in range(n):
        t = i / SR
        ph += 2 * math.pi * (42 + 70 * math.exp(-t * 16)) / SR
        out.append(math.sin(ph) * math.exp(-t * 4.2) + 0.3 * math.sin(2 * ph) * math.exp(-t * 7) + 0.5 * hit[i] * math.exp(-t * 24))
    return out


def air():
    n = int(0.9 * SR)
    x = band(noise(n, 2), lambda t: 420 + 900 * bell(t, 0.42, 0.25, 0.3), 1.2)
    return [v * bell(i / SR, 0.4, 0.17, 0.2) for i, v in enumerate(x)]


def riser():
    n = int(1.6 * SR)
    x = band(noise(n, 3), lambda t: 250 * 14 ** (t / 1.6), 0.5)
    ph, out = 0.0, []
    for i, v in enumerate(x):
        t = i / SR
        ph += 2 * math.pi * 110 * 2 ** (t / 1.6) / SR
        out.append((v + 0.25 * math.sin(ph) + 0.12 * math.sin(1.5 * ph)) * (t / 1.5) ** 2.2 * (1 if t < 1.5 else math.exp(-(t - 1.5) * 45)))
    return out


def page():
    n = int(0.42 * SR)
    x = band(noise(n, 4), lambda t: 2600 + 2200 * t / 0.42, 1.1)
    r = random.Random(5)
    grain = [r.uniform(0.35, 1) for _ in range(64)]
    return [v * grain[int(i / n * 63)] * (bell(i / SR, 0.11, 0.05, 0.07) + 0.6 * bell(i / SR, 0.27, 0.05, 0.06)) for i, v in enumerate(x)]


def shutter():
    n = int(0.2 * SR)
    a = band(noise(n, 6), lambda t: 3200, 0.7)
    b = band(noise(n, 7), lambda t: 1500, 0.6)
    return [a[i] * math.exp(-i / SR * 170) + (0.85 * b[i] * math.exp(-(i / SR - 0.075) * 120) if i > 0.075 * SR else 0) for i in range(n)]


def chime():
    n = int(1.2 * SR)
    return [sum(g * math.sin(2 * math.pi * f * i / SR) * math.exp(-i / SR * d) for f, g, d in ((880, 1, 4), (1320, 0.45, 5.5), (2640, 0.16, 9))) for i in range(n)]


for name, make, level in (("impact", impact, 0.8), ("soft-air", air, 0.5), ("riser", riser, 0.6), ("page", page, 0.5), ("shutter", shutter, 0.6), ("chime", chime, 0.5)):
    save(f"{sys.argv[1]}/{name}.wav", make(), level)
