import type { JobSteps } from './jobSteps'

/** Görev Merkezi'nde bir satır (istemci + sunucu). */
export type GorevTask = {
  id: string
  /** is = arka plan işi (reelJobs) · gpu = AI Stüdyo GPU işi */
  source: 'is' | 'gpu'
  label: string
  /** haber başlığı ya da AI Stüdyo metni */
  title: string | null
  newsId: string | null
  href: string
  status: 'running' | 'done' | 'failed'
  startedAt: number
  finishedAt: number | null
  error: string | null
  outputUrl: string | null
  steps: JobSteps
}
