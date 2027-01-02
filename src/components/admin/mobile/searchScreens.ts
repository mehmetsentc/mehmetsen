export type ScreenHit = { label: string; href: string; area: string }
type Tree = ReadonlyArray<{ workspace: { label: string }; tabs: ReadonlyArray<{ label: string; href: string }> }>

/** Kullanıcının görebildiği yönetim ekranlarında ada göre arama (en çok 6 sonuç). */
export function searchScreens(tree: Tree, query: string): ScreenHit[] {
  const q = query.trim().toLocaleLowerCase('tr')
  if (q.length < 2) return []
  const hits = tree.flatMap((e) => e.tabs.map((t) => ({ label: t.label, href: t.href, area: e.workspace.label })))
  return hits.filter((h, i) => h.label.toLocaleLowerCase('tr').includes(q) && hits.findIndex((x) => x.href === h.href) === i).slice(0, 6)
}
