/**
 * Client-side workspace scope (Faz 02 §16). Browser-safe, no server imports.
 *
 *  - The selected workspace is kept PER TAB (sessionStorage), so switching in
 *    one tab never changes what another tab shows.
 *  - Every cached response is keyed by workspace; switching workspace drops the
 *    whole cache and bumps a generation counter — a response that was in flight
 *    for the previous workspace is discarded when it arrives (no stale data from
 *    workspace A rendered in workspace B).
 *  - The server never trusts this value: it is only a hint for which workspace
 *    route to call; the guard re-checks membership on every request.
 */
export const WORKSPACE_TAB_KEY = 'nh.socialStudio.workspace'

export class WorkspaceScopedCache<T = unknown> {
  private entries = new Map<string, T>()
  private gen = 0
  private current: string | null = null

  get workspaceId(): string | null {
    return this.current
  }

  get generation(): number {
    return this.gen
  }

  /** Switch workspace: clears everything cached for the previous one. */
  switchTo(workspaceId: string | null): void {
    if (workspaceId === this.current) return
    this.current = workspaceId
    this.entries.clear()
    this.gen += 1
  }

  key(resource: string): string {
    return `${this.current ?? '-'}::${resource}`
  }

  get(resource: string): T | undefined {
    return this.entries.get(this.key(resource))
  }

  /**
   * Store a response only if it belongs to the CURRENT workspace and was
   * requested in the current generation. Returns false when discarded.
   */
  put(resource: string, value: T, requested: { workspaceId: string | null; generation: number }): boolean {
    if (requested.workspaceId !== this.current || requested.generation !== this.gen) return false
    this.entries.set(this.key(resource), value)
    return true
  }

  size(): number {
    return this.entries.size
  }
}

export function readTabWorkspace(storage: Pick<Storage, 'getItem'> | null): string | null {
  try {
    const v = storage?.getItem(WORKSPACE_TAB_KEY) ?? null
    return v && /^ws_[A-Za-z0-9_-]{3,80}$/.test(v) ? v : null
  } catch {
    return null
  }
}

export function writeTabWorkspace(storage: Pick<Storage, 'setItem'> | null, workspaceId: string): void {
  try {
    storage?.setItem(WORKSPACE_TAB_KEY, workspaceId)
  } catch {
    /* private mode */
  }
}
