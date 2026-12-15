/** next start sürecine NODE_OPTIONS ile yüklenir: sunucunun platform çağrıları taklit edilir, yerel olmayan her adres reddedilir. */
const real = globalThis.fetch
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url)
  const p = u.pathname
  if (['127.0.0.1', 'localhost'].includes(u.hostname)) return real(input, init)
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
