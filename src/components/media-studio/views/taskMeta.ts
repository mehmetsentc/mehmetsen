import { CheckCheck, Clapperboard, Cpu, PenLine, Send, type LucideIcon } from 'lucide-react'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import type { Tone } from '../ui'

export function taskIcon(t: Pick<GorevTask, 'source' | 'label'>): LucideIcon {
  if (t.source === 'gpu') return Cpu
  if (t.label === 'Paylaşım') return Send
  if (t.label === 'AI haber yazımı') return PenLine
  if (t.label === 'Toplu onay') return CheckCheck
  return Clapperboard
}
export const TASK_STATUS: Record<GorevTask['status'], [label: string, tone: Tone]> = { running: ['Sürüyor', 'info'], done: ['Tamamlandı', 'ok'], failed: ['Hata', 'err'] }
export const PROJECT_STATUS: Record<'ready' | 'draft' | 'error', [label: string, tone: Tone]> = { ready: ['Tamamlandı', 'ok'], draft: ['Taslak', 'warn'], error: ['Hata', 'err'] }
export const dateTr = (t: number) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
