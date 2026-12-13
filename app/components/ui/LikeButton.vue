<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LikeKind, LikeState } from '#shared/types/like'
import UiIcon from './Icon.vue'

const props = defineProps<{
  kind: LikeKind
  item: Partial<LikeState> & { id: string }
  confirm?: (id: string, state: LikeState) => void
}>()
const intent = ref<boolean | null>(null)
const error = ref('')
const merit = ref(false)
const liked = computed(() => intent.value ?? props.item.liked ?? false)
const count = computed(() => {
  const total = props.item.likeCount ?? 0
  if (intent.value === null || intent.value === Boolean(props.item.liked)) return total
  return intent.value ? total + 1 : Math.max(0, total - 1)
})
const action = computed(() => liked.value ? '取消点赞' : '点赞')

async function toggle() {
  if (intent.value !== null) return
  // Capture the target and the owner's callback before a fast photo change
  // can unmount this button. A late response belongs to the original photo.
  const { item: { id }, kind, confirm } = props
  error.value = ''
  merit.value = false
  intent.value = !props.item.liked
  try {
    const state = await $fetch<LikeState>(`/api/public/${kind}s/${encodeURIComponent(id)}/like`, {
      method: 'PUT', body: { liked: intent.value }, timeout: 10000
    })
    confirm?.(id, state)
    merit.value = state.liked
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    error.value = status === 428 ? '请允许 Cookie 后刷新页面再试。'
      : status === 404 ? (kind === 'photo' ? '这张照片已不可用。' : '这条动态已不可用。')
      : status === 429 ? '操作太快了，请稍后再试。' : '未能保存，请重试。'
  } finally {
    intent.value = null
  }
}
</script>

<template>
  <span class="like-action">
    <button class="like-button" :class="kind === 'photo' ? 'photo-like' : 'moment-like'"
      type="button" :title="action" :aria-label="`${action}，当前 ${count} 个赞`"
      :aria-pressed="liked" :aria-busy="intent !== null" :aria-disabled="intent !== null" @click="toggle">
      <UiIcon name="heart" />
      <span :data-post-likes="kind === 'post' ? '' : undefined" :data-photo-likes="kind === 'photo' ? '' : undefined">{{ count }} 赞</span>
    </button>
    <span v-if="merit" aria-hidden="true" class="like-merit" @animationend.self="merit = false">功德+1</span>
  </span>
  <span v-if="error" class="like-error" role="alert">{{ error }}</span>
</template>

<style scoped>
.like-action { position: relative; display: inline-flex; flex: none; }
.like-button {
  --rose: #a63f5b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .4rem;
  min-height: 2.65rem;
  padding: .42rem 1rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--rose) 25%, var(--color-line));
  color: color-mix(in srgb, var(--rose) 78%, var(--color-text));
  background: linear-gradient(155deg, #ffffff18, transparent 68%), color-mix(in srgb, var(--journal-blossom) 10%, var(--color-surface));
  box-shadow: inset 0 1px var(--glass-edge), 0 3px 9px #6334330b;
  font: inherit;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  transition: color .24s, border-color .24s, background-color .24s;
}
:root[data-theme="dark"] .like-button { --rose: #ffacb7; }
.photo-like { min-height: 2.85rem; min-width: 6.2rem; font-size: 1rem; }
.like-button .ui-icon {
  width: 1.16rem;
  height: 1.16rem;
  fill: transparent;
  transition: fill .22s, transform .42s cubic-bezier(.25, 1.8, .38, 1);
}
@media (hover: hover) {
  .like-button:hover { color: var(--rose); border-color: color-mix(in srgb, var(--rose) 62%, transparent); }
}
.like-button[aria-pressed="true"] {
  color: var(--rose);
  border-color: color-mix(in srgb, var(--rose) 32%, transparent);
  background-color: color-mix(in srgb, var(--journal-blossom) 26%, var(--color-surface));
}
.like-button[aria-pressed="true"] .ui-icon { fill: currentColor; transform: scale(1.1); }
.like-button[aria-busy="true"] { cursor: progress; }
.like-button:active .ui-icon { transform: scale(.75); transition-duration: 70ms; }
.like-error { flex-basis: 100%; color: var(--ui-danger); font-size: .85rem; }
.like-merit {
  position: absolute;
  z-index: 2;
  top: 0;
  right: -.32rem;
  pointer-events: none;
  user-select: none;
  white-space: nowrap;
  font: 900 1.05rem/1.25 ui-rounded, "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", sans-serif;
  letter-spacing: .04em;
  color: #ac4549;
  -webkit-text-stroke: .28em #fff3d5;
  paint-order: stroke fill;
  filter: drop-shadow(0 2px 0 #c7764b) drop-shadow(0 3px 3px #642e2929);
  transform-origin: 35% 95%;
  animation: merit-rise 1.45s cubic-bezier(.22,.68,.32,1) both;
}
.like-merit::before, .like-merit::after {
  content: "";
  position: absolute;
  background: #ffb531;
  width: .72em;
  height: .9em;
  top: -.08em;
  left: -.98em;
  clip-path: polygon(50% 0,64% 35%,100% 50%,64% 64%,50% 100%,36% 64%,0 50%,36% 35%);
}
.like-merit::after { inset: -.3em -.6em auto auto; scale: .7; }
@keyframes merit-rise {
  0% { opacity: 0; transform: translate(-.7rem, .2rem) rotate(4deg) scale(.48); }
  19% { opacity: 1; transform: translateY(-1.55rem) rotate(-10deg) scale(1.1); }
  36% { transform: translateY(-1.6rem) rotate(-6deg); }
  61% { opacity: 1; }
  100% { opacity: 0; transform: translate(.18rem, -2.8rem) rotate(-5deg) scale(.94); }
}
@media (prefers-reduced-motion: reduce) {
  .like-button, .like-button .ui-icon { transition: none; transform: none !important; }
  .like-merit { transform: translateY(-1.55rem); animation: merit-fade 1.1s both; }
}
@keyframes merit-fade { 0%, 70% { opacity: 1; } 100% { opacity: 0; } }
</style>
