/** Kapatılan okur API'lerinin tek yanıtı: veritabanı okumaz (bkz. CLOSED_API_PREFIXES, src/lib/siteMode.ts). */
const gone = () => Response.json({ error: 'Bu hizmet kapatıldı' }, { status: 410, headers: { 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' } })

export { gone as GET, gone as POST, gone as PUT, gone as PATCH, gone as DELETE }
