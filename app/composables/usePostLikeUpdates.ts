import { onBeforeUnmount, onMounted } from 'vue'
import type { PostLike } from '#shared/types/notebook'

// Share confirmed changes with other open feed and workspace tabs. The database
// remains the source of truth on a new visit, including after a cookie expires.
export function usePostLikeUpdates(apply: (id: string, state: PostLike) => void) {
  let channel: BroadcastChannel | undefined
  onMounted(() => {
    if (!('BroadcastChannel' in window)) return
    try {
      channel = new BroadcastChannel('journal-post-likes')
      channel.onmessage = ({ data }) => {
        if (typeof data?.id === 'string' && typeof data.liked === 'boolean' && Number.isSafeInteger(data.likeCount) && data.likeCount >= 0) {
          apply(data.id, { liked: data.liked, likeCount: data.likeCount })
        }
      }
    } catch { /* Browser privacy settings may prevent cross-tab communication. */ }
  })
  onBeforeUnmount(() => { channel?.close(); channel = undefined })
  return (id: string, state: PostLike) => {
    apply(id, state)
    channel?.postMessage({ id, liked: state.liked, likeCount: state.likeCount })
  }
}
