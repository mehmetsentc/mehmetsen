/**
 * Next.js instrumentation hook (runs once per server process, before requests).
 * FinOps 15 Dec 2026: route DeepSeek chat completions through Claude first
 * (see src/lib/ai/claudeFirst.ts). Without ANTHROPIC_API_KEY this is a no-op.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  // Yayın sırasında açık paylaşım ve videolar yarıda kesilmesin (src/lib/jobs/drain.ts)
  const { installDrain } = await import('./lib/jobs/drain')
  installDrain()
  const { installClaudeFirstFetch } = await import('./lib/ai/claudeFirst')
  installClaudeFirstFetch()
}
