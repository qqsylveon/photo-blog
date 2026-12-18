import { onBeforeUnmount, onMounted } from 'vue'
import type { LikeKind, LikeState } from '#shared/types/like'

// Share confirmed changes with other open feed and workspace tabs. The database
// remains the source of truth on a new visit, including after a cookie expires.
export function useLikeUpdates(kind: LikeKind, apply: (id: string, state: LikeState) => void) {
  let channel: BroadcastChannel | undefined
  onMounted(() => {
    if (!('BroadcastChannel' in window)) return
    try {
      channel = new BroadcastChannel('journal-' + kind + '-likes')
      channel.onmessage = ({ data }) => {
        if (typeof data?.id === 'string' && typeof data.liked === 'boolean' && Number.isSafeInteger(data.likeCount) && data.likeCount >= 0) {
          apply(data.id, { liked: data.liked, likeCount: data.likeCount })
        }
      }
    } catch { /* Browser privacy settings may prevent cross-tab communication. */ }
  })
  onBeforeUnmount(() => { channel?.close(); channel = undefined })
  return (id: string, state: LikeState) => {
    apply(id, state)
    channel?.postMessage({ id, liked: state.liked, likeCount: state.likeCount })
  }
}
