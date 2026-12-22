/**
 * «data:audio/wav;base64,…» sesini çalınabilir Blob adresine çevirir (22 Ara 2026: «Girişi dinle» susuyordu).
 * Sitenin CSP kuralı (media-src 'self' blob: https:) data: adresini engeller; Blob adresine izin verir.
 */
export function audioFromData(data: string): { audio: HTMLAudioElement; release: () => void } {
  const type = /^data:([^;,]+)/.exec(data)?.[1] ?? 'audio/wav'
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  return { audio: new Audio(url), release: () => URL.revokeObjectURL(url) }
}
