import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { overlayArgs, parseSourceInfo, reelFitArgs } from './originalOverlay'
import { ORIGINAL_OVERLAY_ID, defaultIntroText, introSeconds, originalFrame, outputSize, splitIntroText, videoLengthProblem } from './originalOverlayRules'
import { VIDEO_STYLE_CHOICES, defaultTemplateFor, isReelTemplateId, reelTemplate, templateHasVoice } from './reelTemplates'

describe('ORİJİNAL VİDEO + FİLİGRAN', () => {
  it('seçilebilir tarz: sessiz (seslendirmesiz), müziksiz; otomatik seçilmez', () => {
    expect(isReelTemplateId(ORIGINAL_OVERLAY_ID)).toBe(true)
    expect(templateHasVoice(reelTemplate(ORIGINAL_OVERLAY_ID))).toBe(false)
    expect(reelTemplate(ORIGINAL_OVERLAY_ID).music).toBe('none')
    expect(VIDEO_STYLE_CHOICES[1]!.id).toBe(ORIGINAL_OVERLAY_ID)
    expect(defaultTemplateFor({ videos: 1, photos: 2 }).template).not.toBe(ORIGINAL_OVERLAY_ID)
  })
  it('giriş yazısı: başlık + özetin ilk cümlesi; tekrar eden özet atılır', () => {
    expect(defaultIntroText('Feribot seferleri iptal', 'Fırtına nedeniyle yarın hiçbir hatta sefer yapılmayacak. ' + 'Yeni sefer saatleri ayrıca duyurulacak. '.repeat(5))).toBe('Feribot seferleri iptal\nFırtına nedeniyle yarın hiçbir hatta sefer yapılmayacak.')
    expect(defaultIntroText('Feribot seferleri iptal', 'Feribot seferleri iptal.')).toBe('Feribot seferleri iptal')
    expect(defaultIntroText('Başlık', '')).toBe('Başlık')
    expect(splitIntroText('Bir\nİki\nÜç')).toEqual({ title: 'Bir', body: 'İki Üç' })
    expect(splitIntroText('a '.repeat(90)).title).toBe('')
    expect(introSeconds('kısa')).toBe(5)
    expect(introSeconds('x'.repeat(900))).toBe(9)
  })
  it('oran korunur, küçük video büyütülür, 4K küçültülür', () => {
    expect(outputSize(1920, 1080)).toEqual({ W: 1920, H: 1080 })
    expect(outputSize(1080, 1920)).toEqual({ W: 1080, H: 1920 })
    expect(outputSize(640, 360)).toEqual({ W: 1280, H: 720 })
    expect(outputSize(3840, 2160)).toEqual({ W: 1920, H: 1080 })
  })
  it('9:16 video aynen kalır; başka orandaki video 1080×1920 kırpılır', () => {
    for (const [w, h] of [[1080, 1920], [720, 1280], [608, 1080], [576, 1024]] as const) expect(originalFrame(w, h)).toEqual({ ...outputSize(w, h), crop: false })
    for (const [w, h] of [[1920, 1080], [1080, 1080], [1080, 1350], [1080, 1440]] as const) expect(originalFrame(w, h)).toEqual({ W: 1080, H: 1920, crop: true })
  })
  it('kaynak bilgisi: telefon videosunda döndürme, TV görüntüsünde piksel oranı', () => {
    const head = 'Duration: 00:02:03.50, start: 0.0\n'
    expect(parseSourceInfo(`${head}Stream #0:0: Video: h264, yuv420p, 1920x1080, 30 fps\n displaymatrix: rotation of -90.00 degrees\nStream #0:1: Audio: aac`)).toEqual({ duration: 123.5, hasAudio: true, width: 1080, height: 1920, fps: 30 })
    expect(parseSourceInfo(`${head}Stream #0:0: Video: h264, yuv420p, 720x576 [SAR 64:45 DAR 16:9], 25 fps`)).toMatchObject({ width: 1024, height: 576, hasAudio: false })
    expect(parseSourceInfo('bozuk')).toBeNull()
  })
  it('ffmpeg: süre kısaltılmaz, ses kaynaktan gelir, scale2ref / concat yok', () => {
    const base = { input: '/a.mp4', out: '/b.mp4', W: 1920, H: 1080, seconds: 200, fps: 25, watermark: { path: '/w.png', x: 1, y: 2 }, intro: { path: '/i.png', x: 3, y: 4, seconds: 6 } }
    const a = overlayArgs(base)
    const j = a.join(' ')
    expect(a.slice(a.indexOf('-map'), a.indexOf('-map') + 4)).toEqual(['-map', '[v]', '-map', '0:a:0?'])
    expect(a.filter((x) => x === '-t')).toHaveLength(1) // yalnız giriş yazısının süresi
    expect(j).not.toMatch(/scale2ref|concat|fps=30|shortest/)
    expect(overlayArgs({ ...base, cutAt: 190.25 }).join(' ')).toContain('-t 190.25')
    expect(overlayArgs({ ...base, fps: 15 }).join(' ')).toContain('fps=30')
  })
  it('platform süre sınırı paylaşımdan önce söylenir', () => {
    expect(videoLengthProblem('facebook', 'reel', 88)).toBeNull()
    expect(videoLengthProblem('facebook', 'reel', 125)).toContain('1:30')
    expect(videoLengthProblem('instagram', 'reel', 125)).toBeNull()
    expect(videoLengthProblem('instagram', 'video_story', 125)).toContain('hikâye')
    expect(videoLengthProblem('youtube', 'reel', 1000)).toBeNull()
    expect(videoLengthProblem('facebook', 'reel', null)).toBeNull()
  })
})

describe('FİLİGRANSIZ ORİJİNAL VİDEO 9:16 kırpma (26 Ara 2026)', () => {
  const info = { width: 1920, height: 1080, duration: 42, fps: 25, hasAudio: true }
  it('yatay video tam ekran 1080×1920 kırpılır; üstte yazı ve filigran yok, ses olduğu gibi', () => {
    const args = reelFitArgs('/tmp/in.mp4', '/tmp/out.mp4', info, '', null)
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('scale=1080:1920:force_original_aspect_ratio=increase')
    expect(fc).toContain('crop=1080:1920')
    expect(fc).not.toContain('overlay=')
    expect(args.filter((a) => a === '-i')).toHaveLength(1)
    expect(args).toContain('0:a:0?')
    expect(args).not.toContain('-t')
  })
  it('kaynaktaki boş kenarlar önce atılır, kesme süresi uygulanır', () => {
    const args = reelFitArgs('/tmp/in.mp4', '/tmp/out.mp4', info, 'crop=1440:1080:240:0,', 30)
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toMatch(/^\[0:v:0\]crop=1440:1080:240:0,scale=1080:1920/)
    expect(args[args.indexOf('-t') + 1]).toBe('30.00')
  })
})
