'use client'

/** Yeni stüdyo kabuğu açıkken V2 kuyruk, kapalıyken eski ekran. İkisi de aynı Firestore kuyruğunu okur. */
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { VideoQueueAdminClient } from '@/components/admin/videos/VideoQueueAdminClient'
import { FirestoreVideoQueueClient } from '../FirestoreVideoQueueClient'

export function QueueSwitch({ libraryEnabled }: { libraryEnabled: boolean }) {
  const { active } = useStudioShell()
  return active ? <FirestoreVideoQueueClient /> : <VideoQueueAdminClient libraryEnabled={libraryEnabled} />
}
