<script setup lang="ts">
import type { PostLike } from '#shared/types/notebook'
import UiIcon from '../ui/Icon.vue'

const props = defineProps<{ post: PostLike & { id: string } }>()
const emit = defineEmits<{ change: [state: PostLike] }>()
const intent = ref<boolean | null>(null)
const error = ref('')
const liked = computed(() => intent.value ?? props.post.liked ?? false)
const count = computed(() => {
  const total = props.post.likeCount ?? 0
  if (intent.value === null || intent.value === props.post.liked) return total
  return intent.value ? total + 1 : Math.max(0, total - 1)
})
const action = computed(() => liked.value ? '取消点赞' : '点赞')

async function toggle() {
  if (intent.value !== null) return
  error.value = ''
  intent.value = !props.post.liked
  try {
    const state = await $fetch<PostLike>(`/api/public/posts/${props.post.id}/like`, {
      method: 'PUT', body: { liked: intent.value }, timeout: 10000
    })
    emit('change', state)
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    error.value = status === 428 ? '请允许 Cookie 后刷新页面再试。'
      : status === 404 ? '这条动态已不可用。'
      : status === 429 ? '操作太快了，请稍后再试。' : '未能保存，请重试。'
  } finally {
    intent.value = null
  }
}
</script>

<template>
  <button class="moment-like" type="button" :title="action" :aria-label="`${action}，当前 ${count} 个赞`"
    :aria-pressed="liked" :aria-busy="intent !== null" :aria-disabled="intent !== null" @click="toggle">
    <UiIcon name="heart" />
    <span data-post-likes>{{ count }} 赞</span>
  </button>
  <span v-if="error" class="moment-like-error" role="alert">{{ error }}</span>
</template>

<style scoped>
.moment-like {
  --rose: #a63f5b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .4rem;
  min-height: 2.5rem;
  padding: .38rem .88rem;
  border-radius: 999px;
  border: 1px solid var(--color-line);
  color: var(--color-muted);
  background: color-mix(in srgb, var(--color-elevated) 60%, transparent);
  box-shadow: inset 0 1px var(--glass-edge);
  font: inherit;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  transition: color .24s, border-color .24s, background-color .24s;
}
:root[data-theme="dark"] .moment-like { --rose: #ffacb7; }
.moment-like .ui-icon {
  width: 1.16rem;
  height: 1.16rem;
  fill: transparent;
  transition: fill .22s, transform .42s cubic-bezier(.25, 1.8, .38, 1);
}
@media (hover: hover) {
  .moment-like:hover { color: var(--rose); border-color: color-mix(in srgb, var(--rose) 45%, transparent); }
}
.moment-like[aria-pressed="true"] {
  color: var(--rose);
  border-color: color-mix(in srgb, var(--rose) 32%, transparent);
  background: color-mix(in srgb, var(--journal-blossom) 18%, var(--color-surface));
}
.moment-like[aria-pressed="true"] .ui-icon { fill: currentColor; transform: scale(1.1); }
.moment-like[aria-busy="true"] { cursor: progress; }
.moment-like:active .ui-icon { transform: scale(.75); transition-duration: 70ms; }
.moment-like-error { flex-basis: 100%; color: var(--ui-danger); font-size: .85rem; }
@media (prefers-reduced-motion: reduce) {
  .moment-like, .moment-like .ui-icon { transition: none; transform: none !important; }
}
</style>
