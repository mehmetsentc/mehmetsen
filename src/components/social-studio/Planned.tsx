'use client'

import { Hourglass } from 'lucide-react'
import { Empty, PageHead } from './ui'

export function Planned({ title, text }: { title: string; text: string }) {
  return (
    <>
      <PageHead title={title} />
      <Empty icon={Hourglass} title="Bu bölüm henüz açılmadı">{text}</Empty>
    </>
  )
}
