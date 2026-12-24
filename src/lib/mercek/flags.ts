/**
 * NaHaber MERCEK bayrakları. Hepsi varsayılan KAPALI; yalnız tam olarak 'true' açar.
 * Crawler, AI dispatcher ve API Merkezi bayraklarından bağımsızdır; onları okumaz ve değiştirmez.
 */
const on = (name: string) => process.env[name] === 'true'

export const isMercekEnabled = () => on('MERCEK_ENABLED')
/** Ücretli Claude çağrıları. Bayrak tek başına yetmez: panelden anahtar, bütçe ve etkinleştirme de gerekir. */
export const isMercekAiEnabled = () => isMercekEnabled() && on('MERCEK_AI_ENABLED')
/** Takip edilen sayfaların zamanlanmış denetimi (AI çağrısı yapmaz). */
export const isMercekAutoWatchEnabled = () => isMercekEnabled() && on('MERCEK_AUTO_RESEARCH_ENABLED')
export const isMercekTtsEnabled = () => isMercekEnabled() && on('MERCEK_TTS_ENABLED')
/** Onaylı içeriğin Haber Masası'na «onay bekleyen» olarak aktarılması. Doğrudan yayın yolu yoktur. */
export const isMercekPublishEnabled = () => isMercekEnabled() && on('MERCEK_PUBLISH_ENABLED')

export const mercekFlags = () => ({
  MERCEK_ENABLED: isMercekEnabled(),
  MERCEK_AI_ENABLED: on('MERCEK_AI_ENABLED'),
  MERCEK_AUTO_RESEARCH_ENABLED: on('MERCEK_AUTO_RESEARCH_ENABLED'),
  MERCEK_TTS_ENABLED: on('MERCEK_TTS_ENABLED'),
  MERCEK_PUBLISH_ENABLED: on('MERCEK_PUBLISH_ENABLED'),
})
