"""NaHaber mood beds — haberin hissine göre altyapılar (özgün sentez, örnek/sample yok).

Mevcut set (sakin, modern, akustik, kurumsal, enerjik, sondakika, lofi) yanına:
  gergin    — asayiş, kaza, afet, kriz: düşük ostinato, nabız, timpani, gerilim pedi
  huzunlu   — vefat, taziye, anma, kayıp: yavaş piyano, yaylı ped, davul yok
  umut      — başarı, açılış, eğitim, yardım: majör piyano arpeji, yükselen ped
  neseli    — bayram, festival, kutlama, eğlence: pena gitar, el çırpma, çan melodisi
  gizem     — ilginç, bilim, tarih, keşif: müzik kutusu motifi, derin drone
  teknoloji — teknoloji, yapay zekâ, uzay: elektronik arpej, filtre süpürmesi
Kullanım: python3 mood_audio.py <çıktı_klasörü>   (wav üretir; m4a'ya ffmpeg ile çevrilir)
"""
import sys
import numpy as np
from broadcast_audio import SR, T, hz, env, flt, add, saw, bell, kick, noise, save, rng, clap, hat, pluck
from soft_audio import epiano, guitar, soft_pad, shaker, brush, soft_kick
from more_audio import timp

SEC = 40.0


def piano(m, sec=2.5, vel=1.0):
    """Tremolosuz, daha piyanomsu ton (epiano'nun hüzünlü/umutlu hali)."""
    t = T(sec)
    f = hz(m)
    x = np.zeros_like(t)
    for h, a, d in [(1, 1.0, 1.6), (2, 0.5, 0.9), (3, 0.22, 0.5), (4, 0.12, 0.35), (5, 0.05, 0.2)]:
        x += a * np.sin(2 * np.pi * f * h * (1 + 0.0003 * h * h) * t) * np.exp(-t / d)
    return x * np.minimum(1, t / 0.003) * vel


def strings(notes, sec, cutoff=1400, fade=0.9):
    """Yavaş açılan yaylı ped (hafif vibrato)."""
    t = T(sec)
    x = np.zeros_like(t)
    for m in notes:
        f = hz(m)
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + rng.uniform(0, 6))
        for d in (-0.12, 0.0, 0.13):
            ph = 2 * np.pi * np.cumsum(f * (1 + d / 100) * vib) / SR
            for h in range(1, 9):
                x += np.sin(h * ph) / h
    x = flt(x, 'low', cutoff)
    return x * np.minimum(1, np.minimum(t / fade, (sec - t) / fade)) / (len(notes) * 9)


def sub(m, sec, g=1.0):
    t = T(sec)
    return np.sin(2 * np.pi * hz(m) * t) * np.minimum(1, np.minimum(t / 0.05, (sec - t) / 0.08)) * g


def finish(out):
    x = out[: int(SEC * SR)]
    x *= np.minimum(1, np.arange(len(x)) / (0.25 * SR))           # yumuşak giriş
    x *= np.minimum(1, (len(x) - np.arange(len(x))) / (0.8 * SR))  # yumuşak çıkış (döngü)
    return x


def bed_gergin():
    bpm = 92; beat = 60 / bpm; bar = beat * 4
    ch = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]]  # Dm Bb Gm A
    out = np.zeros(int(SEC * SR) + 3 * SR); t = 0.0; k = 0
    while t < SEC:
        c = ch[k % 4]
        add(out, strings([c[0], c[1] + 12, c[2] + 12], bar + 0.6, 1100, 1.2), t, 0.9)
        # düşük yaylı ostinato: kök-kök-kök-beşli sekizlikler
        for i in range(8):
            m = (c[0] - 12) if i % 4 != 3 else (c[0] - 5)
            n = int(beat / 2 * SR)
            s = flt(saw(hz(m), n / SR, 10), 'low', 700); s = s * env(len(s), 0.004, 0.14)
            add(out, s, t + i * beat / 2, 0.16)
        add(out, sub(c[0] - 24, bar, 1.0), t, 0.10)
        # nabız: her vuruşta yumuşak kick, saat tıkırtısı
        for b in range(4):
            add(out, soft_kick(1.0), t + b * beat, 0.32 if b in (0, 2) else 0.18)
            add(out, noise(0.02, 3000, 9000, 0.0005, 0.006), t + b * beat + beat / 2, 0.06)
        if k % 2 == 0:
            add(out, timp(c[0] - 12, 1.0), t, 0.45)
        if k % 4 == 3:  # gerilim yükselişi
            n = int(bar * SR)
            r = flt(rng.standard_normal(n), 'band', (400, 3000)) * np.linspace(0, 1, n) ** 3
            add(out, r, t, 0.05)
        t += bar; k += 1
    return finish(out)


def bed_huzunlu():
    bpm = 64; beat = 60 / bpm; bar = beat * 4
    ch = [[45, 52, 57, 60], [41, 48, 53, 57], [38, 45, 50, 53], [40, 47, 52, 56]]  # Am F Dm E
    mel = [[76, 74, 72, 71], [72, 69, None, None], [74, 72, 69, 65], [68, 71, None, None]]
    out = np.zeros(int(SEC * SR) + 4 * SR); t = 0.0; k = 0
    while t < SEC:
        c = ch[k % 4]
        add(out, strings([c[1], c[2], c[3]], bar + 1.0, 1000, 1.6), t, 0.8)
        add(out, piano(c[0] - 12, 4.0, 0.9), t, 0.18)
        for i, m in enumerate([c[1], c[2], c[3], c[2]] * 2):
            add(out, piano(m, 2.2, 0.6), t + i * beat / 2, 0.055)
        if k >= 2:  # melodi ikinci turdan sonra girer
            for i, m in enumerate(mel[k % 4]):
                if m is not None:
                    add(out, piano(m, 2.6, 0.8), t + i * beat, 0.09)
        t += bar; k += 1
    x = finish(out)
    return flt(x, 'low', 6000)


def bed_umut():
    bpm = 96; beat = 60 / bpm; bar = beat * 4
    ch = [[48, 55, 60, 64], [43, 50, 55, 59], [45, 52, 57, 60], [41, 48, 53, 57]]  # C G Am F
    out = np.zeros(int(SEC * SR) + 3 * SR); t = 0.0; k = 0
    while t < SEC:
        c = ch[k % 4]
        lift = min(1.0, 0.45 + 0.08 * k)
        add(out, strings([c[1] + 12, c[2] + 12, c[3] + 12], bar + 0.6, 1600 + 120 * min(k, 8), 0.8), t, 0.55 * lift)
        add(out, piano(c[0] - 12, 2.5, 0.9), t, 0.16)
        add(out, piano(c[0] - 12, 2.0, 0.7), t + 2 * beat, 0.10)
        seq = [c[1], c[2], c[3], c[2] + 12, c[3], c[2], c[1] + 12, c[2]]
        for i, m in enumerate(seq):
            add(out, piano(m + 12, 1.2, 0.55), t + i * beat / 2, 0.06)
        if k >= 4:  # ritim girer
            for b in range(4):
                add(out, soft_kick(1.0), t + b * beat, 0.28 if b in (0, 2) else 0.14)
                add(out, shaker(), t + b * beat + beat / 2, 0.05)
                if b in (1, 3):
                    add(out, brush(), t + b * beat, 0.10)
        if k >= 2 and k % 2 == 0:
            for j, m in enumerate([79, 76, 79, 84]):
                add(out, bell(m, 1.4), t + j * beat, 0.05)
        t += bar; k += 1
    return finish(out)


def bed_neseli():
    bpm = 118; beat = 60 / bpm; bar = beat * 4
    ch = [[53, 57, 60], [46, 50, 53], [48, 52, 55], [53, 57, 60]]  # F Bb C F
    mel = [77, 81, 84, 81, 79, 77, 79, 81]
    out = np.zeros(int(SEC * SR) + 3 * SR); t = 0.0; k = 0
    while t < SEC:
        c = ch[k % 4]
        # pena gitar: aşağı-yukarı vuruşlar
        for i in range(8):
            for j, m in enumerate(c + [c[0] + 12]):
                add(out, guitar(m, 0.6, 1.4), t + i * beat / 2 + j * 0.008, 0.05 if i % 2 else 0.07)
        add(out, guitar(c[0] - 12, 1.2, 0.8), t, 0.16)
        add(out, guitar(c[0] - 5, 1.0, 0.8), t + 2 * beat, 0.12)
        for b in range(4):
            add(out, soft_kick(1.0), t + b * beat, 0.30)
            if b in (1, 3):
                add(out, clap(), t + b * beat, 0.16)
            add(out, shaker(), t + b * beat + beat / 2, 0.06)
        if k % 2 == 1:
            for i, m in enumerate(mel):
                add(out, bell(m, 0.9), t + i * beat / 2, 0.045)
        t += bar; k += 1
    return finish(out)


def bed_gizem():
    bpm = 80; beat = 60 / bpm; bar = beat * 4
    ch = [[40, 47, 52, 55], [40, 47, 52, 56], [36, 43, 48, 52], [38, 45, 50, 54]]  # Em Emaj7-ish C D
    motif = [76, 79, 83, 82, 79, 76, 75, 76]
    out = np.zeros(int(SEC * SR) + 4 * SR); t = 0.0; k = 0
    while t < SEC:
        c = ch[k % 4]
        add(out, strings([c[1], c[2], c[3]], bar + 1.0, 800, 1.5), t, 0.7)
        add(out, sub(c[0] - 12, bar, 1.0), t, 0.12)
        for i, m in enumerate(motif):
            add(out, bell(m, 1.6), t + i * beat / 2, 0.05 if i % 2 else 0.07)
        for b in range(4):
            add(out, noise(0.015, 4000, 12000, 0.0005, 0.005), t + b * beat + beat * 0.75, 0.05)
        if k % 2 == 0:
            add(out, timp(c[0] - 12, 0.8), t, 0.25)
        t += bar; k += 1
    return finish(out)


def bed_teknoloji():
    bpm = 110; beat = 60 / bpm; bar = beat * 4
    ch = [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]]  # Am F G E
    out = np.zeros(int(SEC * SR) + 3 * SR); t = 0.0; k = 0
    total = int(SEC / bar) + 1
    while t < SEC:
        c = ch[k % 4]
        cut = 900 + 3200 * (0.5 - 0.5 * np.cos(2 * np.pi * k / 8))  # filtre süpürmesi
        add(out, soft_pad([c[0] + 12, c[1] + 12, c[2] + 12], bar + 0.4, 1300, 0.4), t, 0.6)
        seq = (c + [c[0] + 12]) * 4
        for i in range(16):
            n = int(beat / 4 * SR)
            s = flt(saw(hz(seq[i] + 12), n / SR, 14), 'low', cut); s = s * env(len(s), 0.002, 0.07)
            add(out, s, t + i * beat / 4, 0.07 if i % 4 else 0.10)
        for i in range(8):
            n = int(beat / 2 * SR)
            b = flt(saw(hz(c[0] - 12), n / SR, 10), 'low', 400); b = b * env(len(b), 0.003, 0.12)
            add(out, b, t + i * beat / 2, 0.18)
        if k >= 2:
            for b in range(4):
                add(out, kick(0.35), t + b * beat, 0.34)
                add(out, hat(False), t + b * beat + beat / 2, 0.08)
                if b in (1, 3):
                    add(out, clap(), t + b * beat, 0.10)
        t += bar; k += 1
    return finish(out)


BEDS = {
    'gergin': bed_gergin,
    'huzunlu': bed_huzunlu,
    'umut': bed_umut,
    'neseli': bed_neseli,
    'gizem': bed_gizem,
    'teknoloji': bed_teknoloji,
}

if __name__ == '__main__':
    d = sys.argv[1]
    only = sys.argv[2:] or list(BEDS)
    for name in only:
        save(f'{d}/bed-{name}.wav', BEDS[name](), 0.7)
        print('ok', name)
