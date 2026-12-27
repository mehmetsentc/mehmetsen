/**
 * ÇOKLU VİDEO yerel denemesi (27 Ara 2026): iki video + iki fotoğraf, «fotoğrafları da kullan» açık ve kapalı.
 * Ücretsiz ve yerel: ağ, TTS, Firestore yok. Yalnız koordinatörün verdiği slotta çalıştırılır (CPU).
 *   OUT=/Volumes/AJANGECICI/medya-studyo/coklu-video npx vitest run --config scripts/reels-onizleme/vitest.config.ts scripts/reels-onizleme/cokluVideo.local.test.ts
 * Çıktı: OUT/karisik.mp4 (V I V I) ve OUT/yalniz-video.mp4 (V V) + süre/sahne bilgisi.
 */
import { expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { promises as fs } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { renderScenes, type SceneMedia } from '@/lib/reels/renderScenes'
import { mixScenes } from '@/lib/reels/sceneMix'

const FF = ffmpegPath as unknown as string
const ORNEK = path.resolve('scripts/reels-onizleme/ornek')
const OUT = process.env.OUT ?? path.join(os.tmpdir(), 'nahaber-coklu-video')
const probe = (f: string) => { const r = spawnSync(FF, ['-i', f], { encoding: 'utf8' }); const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr ?? ''); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0 } // ffprobe paketi yok; süre ffmpeg -i çıktısından

it('iki video + fotoğraflar tek reelde birleşir', async () => {
  await fs.mkdir(OUT, { recursive: true })
  const v1 = path.join(ORNEK, 'sel.mp4')
  // ikinci video: aynı klibin 5 sn'lik, yatay (16:9) kesiti — 9:16 olmayan video kırpma yolunu da dener
  const v2 = path.join(OUT, 'ikinci-16x9.mp4')
  execFileSync(FF, ['-y', '-ss', '4', '-t', '5', '-i', v1, '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', v2])
  const videos: SceneMedia[] = [
    { kind: 'video', path: v1, duration: 14, hasAudio: true, width: 720, height: 1280 },
    { kind: 'video', path: v2, duration: 5, hasAudio: false, width: 1280, height: 720 },
  ]
  const photos: SceneMedia[] = [{ kind: 'image', data: await fs.readFile(path.join(ORNEK, 'haber1.jpg')) }, { kind: 'image', data: await fs.readFile(path.join(ORNEK, 'sokak.jpg')) }]
  const base = {
    headline: 'Sağanak yağış caddeleri göle çevirdi', summary: 'Şehir merkezinde su baskınları yaşandı, ekipler bölgede çalışıyor.', category: 'Gündem', place: 'Gaziantep', dateLabel: '27 Aralık 2026',
    voiceWav: null, style: 'haber', intro: 'none', outro: 'mini', music: 'none', layout: 'dinamik', accent: '#e31b23', audioMode: 'music_only', textStyle: 'scenes', design: 'gundem', effect: null,
    captions: "Gaziantep'te bu sabah başlayan yağmur şehir merkezinde su baskınlarına neden oldu. Ekipler bölgede çalışıyor. Sürücülerin dikkatli olması istendi. Yetkililer yağışın akşam saatlerine kadar süreceğini açıkladı.",
    media: { kind: 'video', path: v1 },
  }
  const mixed = mixScenes(videos, photos)
  expect(mixed.map((m) => m.kind)).toEqual(['video', 'image', 'video', 'image'])
  const a = await renderScenes({ ...base, sceneMedia: mixed } as never)
  await fs.writeFile(path.join(OUT, 'karisik.mp4'), a.mp4)
  const b = await renderScenes({ ...base, sceneMedia: videos } as never)
  await fs.writeFile(path.join(OUT, 'yalniz-video.mp4'), b.mp4)
  const da = probe(path.join(OUT, 'karisik.mp4'))
  const db = probe(path.join(OUT, 'yalniz-video.mp4'))
  console.log(JSON.stringify({ OUT, karisik: { seconds: a.seconds, probe: da }, yalnizVideo: { seconds: b.seconds, probe: db } }))
  expect(da).toBeGreaterThan(5)
  expect(db).toBeGreaterThan(5)
}, 600_000)
