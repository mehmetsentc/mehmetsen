/** next start sürecine NODE_OPTIONS ile yüklenir: sunucunun platform çağrıları taklit edilir, yerel olmayan her adres reddedilir. */
const real = globalThis.fetch
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
/**
 * Yayın uçlarının TAKLİDİ (Facebook, Instagram, Threads). Gönderiler yalnız bu süreçte durur.
 * Metindeki işaret sonucu belirler: [reddet] kesin ret · [belirsiz] platform alır, yanıt kaybolur.
 */
const posts = []
const containers = new Map()
const TEXT = { 'graph.facebook.com': ['message', 'permalink_url', 'created_time'], 'graph.instagram.com': ['caption', 'permalink', 'timestamp'], 'graph.threads.net': ['text', 'permalink', 'timestamp'] }
const LINK = { 'graph.facebook.com': 'https://www.facebook.com/', 'graph.instagram.com': 'https://www.instagram.com/p/', 'graph.threads.net': 'https://www.threads.com/@e2e/post/' }
async function publishing(u, init) {
  const seg = u.pathname.split('/').filter(Boolean).slice(1)
  const [text, link, time] = TEXT[u.host]
  const view = (x) => ({ id: x.id, [text]: x.text, [link]: LINK[u.host] + x.id, [time]: new Date(x.at).toISOString() })
  if ((init?.method ?? 'GET') === 'GET') {
    if (containers.has(seg[0])) return json({ id: seg[0], status: containers.get(seg[0]).status, status_code: containers.get(seg[0]).status })
    const hit = posts.find((x) => x.id === seg[0])
    if (hit) return json(view(hit))
    if (/^\d+_\d+$/.test(seg[0])) return json({ error: { message: 'SAHTE_HAM_PLATFORM_METNI', code: 100, error_subcode: 33 } }, 400)
    if (['published_posts', 'media', 'threads'].includes(seg[1])) return json({ data: posts.filter((x) => x.owner === seg[0]).map(view) })
    return null
  }
  const b = new URLSearchParams(String(init.body ?? ''))
  // Yayınlanmış Facebook gönderisini düzenleme / silme.
  if (u.host === 'graph.facebook.com' && /^\d+_\d+$/.test(seg[0]) && !seg[1]) {
    const i = posts.findIndex((x) => x.id === seg[0])
    console.error(`[e2e-platform] ${init.method} ${seg[0]}`)
    if (i < 0) return json({ error: { message: 'SAHTE_HAM_PLATFORM_METNI', code: 100, error_subcode: 33 } }, 400)
    if (init.method === 'DELETE') posts.splice(i, 1)
    else posts[i].text = b.get('message') ?? ''
    return json({ success: true })
  }
  if (!['feed', 'photos', 'media', 'media_publish', 'threads', 'threads_publish'].includes(seg[1])) return null
  console.error(`[e2e-platform] POST ${seg.join('/')}`)
  if (seg[1] === 'media' || seg[1] === 'threads') {
    const id = `${80000 + containers.size}`
    containers.set(id, { status: 'FINISHED', text: b.get('caption') ?? b.get('text') ?? '' })
    return json({ id })
  }
  const c = containers.get(b.get('creation_id'))
  const body = c?.text ?? b.get('message') ?? b.get('caption') ?? ''
  if (body.includes('[reddet]')) return json({ error: { message: 'SAHTE_HAM_PLATFORM_METNI', code: 100 } }, 400)
  if (c) c.status = 'PUBLISHED'
  const id = seg[1] === 'feed' || seg[1] === 'photos' ? `${seg[0]}_${60000 + posts.length}` : `${178000 + posts.length}`
  posts.push({ id, owner: seg[0], text: body, at: Date.now() })
  if (body.includes('[belirsiz]')) throw new TypeError('fetch failed')
  return seg[1] === 'photos' ? json({ id: '70001', post_id: id }) : json({ id })
}
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url)
  const p = u.pathname
  if (['127.0.0.1', 'localhost'].includes(u.hostname)) return real(input, init)
  if (TEXT[u.host]) {
    const r = await publishing(u, init)
    if (r) return r
  }
  if (u.host === 'api.instagram.com') return json({ data: [{ access_token: 'SAHTE_IG_KISA', user_id: '999', permissions: 'instagram_business_basic,instagram_business_content_publish' }] })
  if (u.host === 'graph.instagram.com') {
    if (p === '/access_token') return json({ access_token: 'SAHTE_IG_UZUN', token_type: 'bearer', expires_in: 5183944 })
    if (p.endsWith('/me')) return json({ user_id: '6001', username: 'e2e.instagram', name: 'E2E Instagram Hesabı', account_type: 'BUSINESS' })
  }
  if (u.host === 'graph.threads.com') return json({ access_token: 'SAHTE_KISA', user_id: '4440001' })
  if (u.host === 'graph.threads.net') {
    if (p === '/access_token') return json({ access_token: 'SAHTE_UZUN', token_type: 'bearer', expires_in: 5183944 })
    if (p.endsWith('/debug_token')) return json({ data: { is_valid: true, scopes: ['threads_basic', 'threads_content_publish'], user_id: '4440001' } })
    return json({ id: '4440001', username: 'e2e.threads', name: 'E2E Threads Hesabı' })
  }
  if (u.host === 'graph.facebook.com') {
    if (p.endsWith('/oauth/access_token')) return json({ access_token: 'SAHTE_KULLANICI', expires_in: 5184000 })
    if (p.endsWith('/me/permissions')) return json({ data: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'].map((permission) => ({ permission, status: 'granted' })) })
    if (p.endsWith('/me/accounts')) return json({ data: [{ id: '5001', name: 'E2E Sayfası', tasks: ['CREATE_CONTENT'], access_token: 'SAHTE_SAYFA' }] })
    if (p.endsWith('/debug_token')) return json({ data: { is_valid: true, type: 'PAGE', profile_id: '5001', expires_at: 0, app_id: '1111111' } })
    return json({ id: '5001', name: 'E2E Sayfası', access_token: 'SAHTE_SAYFA' })
  }
  console.error(`[e2e] engellendi: ${u.host}`)
  throw new Error('e2e: dış ağ kapalı')
}
