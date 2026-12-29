import { describe, expect, it } from 'vitest'
import { hdrKindOf, hdrToSdrFilters } from './editFfmpeg'

describe('HDR kaynak', () => {
  it('iPhone HLG, PQ ve SDR ayırt edilir', () => {
    expect(hdrKindOf('  Stream #0:0[0x1](und): Video: hevc (Main 10) (hvc1 / 0x31637668), yuv420p10le(tv, bt2020nc/bt2020/arib-std-b67), 1920x1080, 30 fps')).toBe('hlg')
    expect(hdrKindOf('  Stream #0:0: Video: hevc (Main 10), yuv420p10le(tv, bt2020nc/bt2020/smpte2084), 3840x2160')).toBe('pq')
    expect(hdrKindOf('  Stream #0:0: Video: h264 (High), yuv420p(tv, bt709), 1080x1920')).toBeNull()
    expect(hdrKindOf('')).toBeNull()
  })
  it('HLG doğrudan BT.709\'a çevrilir, PQ ton eşlenir, SDR dokunulmaz', () => {
    // HLG eğrisi SDR gibi okunur; tin=arib-std-b67 ile zimg 1000 nit'e açıp gökyüzünü bembeyaz patlatıyordu (29 Ara, Marmara görüntüsü)
    expect(hdrToSdrFilters('hlg').join(',')).toContain('zscale=tin=bt709:pin=bt2020:min=bt2020nc:t=bt709:p=bt709:m=bt709')
    expect(hdrToSdrFilters('hlg').join(',')).not.toContain('arib-std-b67')
    expect(hdrToSdrFilters('pq').join(',')).toContain('tonemap=tonemap=hable')
    expect(hdrToSdrFilters(null)).toEqual([])
  })
})
