/* NaHaber mobil ölçüm yer imi — okunur kaynak.
 * Hiçbir yere veri göndermez (yalnız /api/health'ten sürüm okur).
 * Kutu position:fixed + pointer-events:none; form alanı içermez, yakınlaşma tetiklemez.
 * Yer imi sürümü: olcum-yer-imi.txt (tek satır). Kaynağı değiştirirsen tek satırı yeniden üret.
 */
(() => {
  if (window.__nhM2) return;
  window.__nhM2 = 1;
  const L = [];
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:4px;right:4px;top:calc(env(safe-area-inset-top,0px) + 4px);z-index:2147483647;max-height:34vh;overflow:auto;background:rgba(0,0,0,.85);color:#0f0;font:10px/1.3 monospace;padding:6px;border-radius:6px;white-space:pre-wrap;pointer-events:none';
  const btn = document.createElement('button');
  btn.textContent = 'Kopyala';
  btn.style.cssText = 'float:right;font:12px sans-serif;pointer-events:auto;padding:4px 8px';
  btn.onclick = () => {
    const t = L.join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => { btn.textContent = 'Kopyalandı'; });
  };
  box.appendChild(btn);
  const pre = document.createElement('div');
  box.appendChild(pre);
  document.body.appendChild(box);
  const R = (n) => Math.round(n);
  const rect = (el) => { if (!el) return '-'; const r = el.getBoundingClientRect(); return [R(r.left), R(r.top), R(r.right), R(r.bottom)].join(','); };
  const overflow = () => {
    const cw = document.documentElement.clientWidth;
    const out = [];
    document.querySelectorAll('body *').forEach((el) => {
      if (el === box || box.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > cw + 1) out.push([R(r.right), (el.tagName.toLowerCase() + '.' + ((el.getAttribute('class') || '').split(/\s+/)[0] || '')).slice(0, 30)]);
    });
    out.sort((a, b) => b[0] - a[0]);
    return out.slice(0, 3).map((x) => x[1] + '@' + x[0]).join(';') || '-';
  };
  const s = (tag) => {
    const vv = window.visualViewport;
    const a = document.activeElement;
    const d = document.documentElement;
    const b = document.body;
    const isField = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    const hdr = document.querySelector('header');
    const pill = document.querySelector('.mobile-bottom-nav-pill');
    const main = document.querySelector('main');
    const first = main && main.firstElementChild;
    const hs = getComputedStyle(d);
    const bs = getComputedStyle(b);
    let pref = '-';
    try { pref = localStorage.getItem('nahaber-theme') || 'yok'; } catch (e) { pref = 'err'; }
    const line = [
      new Date().toISOString().slice(11, 19),
      tag,
      'path=' + location.pathname,
      'el=' + (a ? (a.name || a.type || a.tagName) : '-'),
      'font=' + (isField ? getComputedStyle(a).fontSize : '-'),
      'vv=' + (vv ? [vv.scale.toFixed(3), R(vv.width), R(vv.height), R(vv.offsetTop), R(vv.offsetLeft)].join('/') : '-'),
      'inner=' + innerWidth + 'x' + innerHeight,
      'cw/sw=' + d.clientWidth + '/' + d.scrollWidth,
      'scrollX=' + R(scrollX),
      'vp=' + [...document.querySelectorAll('meta[name=viewport]')].map((m) => m.content).join(' || '),
      'html=' + [hs.overflowX, hs.position, d.style.cssText || '-'].join('|'),
      'body=' + [bs.overflowX, bs.position, b.style.cssText || '-'].join('|'),
      'hdr=' + rect(hdr),
      'first=' + rect(first),
      'nav=' + rect(pill),
      'navbg=' + (pill ? getComputedStyle(pill).backgroundColor : '-'),
      'tema=' + pref + '/' + (d.classList.contains('dark') ? 'dark' : 'light') + '/os:' + (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
      'bodybg=' + bs.backgroundColor,
      'taşan=' + (d.scrollWidth > d.clientWidth ? overflow() : '-'),
      'pwa=' + (navigator.standalone ? 1 : 0),
      'ua=' + ((navigator.userAgent.match(/(iPhone OS [\d_]+|Android [\d.]+|CriOS\/[\d.]+|Chrome\/[\d.]+|Version\/[\d.]+)/g) || []).join(',')),
      'sha=' + (window.__nhSha || '?'),
    ].join(' ');
    L.push(line);
    pre.textContent = L.slice(-8).join('\n');
  };
  fetch('/api/health').then((r) => r.json()).then((j) => { window.__nhSha = j.version; s('start'); }).catch(() => s('start'));
  document.addEventListener('focusin', () => setTimeout(() => s('focus+700'), 700), true);
  document.addEventListener('focusout', () => setTimeout(() => s('blur+900'), 900), true);
  let t = 0;
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => s('vv-resize'), 250); });
  let p = location.pathname;
  setInterval(() => { if (location.pathname !== p) { p = location.pathname; setTimeout(() => s('route'), 800); } }, 500);
})();
