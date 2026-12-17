import { isVideoLibraryEnabled } from '@/video/featureFlag'
import { QueueSwitch } from './QueueSwitch'

export const dynamic = 'force-dynamic'

export default function VideosQueueAdminPage() {
  return <QueueSwitch libraryEnabled={isVideoLibraryEnabled()} />
}
