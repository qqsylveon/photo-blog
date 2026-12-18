<script setup lang="ts">
import { thumbnailSrc } from '#shared/media'
import type { AdminPhoto } from '#shared/types/admin'

const props = defineProps<{ photos: AdminPhoto[]; busy: boolean; error: string }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const preview = computed(() => props.photos.slice(0, 3))
const caption = computed(() => {
  const names = props.photos.slice(0, 2).map(photo => photo.title || '未命名照片')
  return names.join('、') + (props.photos.length > 2 ? ' 等' : '')
})

function cancel() {
  if (!props.busy) emit('cancel')
}
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="photo-removal" role="alertdialog" aria-modal="true"
    aria-labelledby="removal-title" aria-describedby="removal-subject removal-impact"
    @cancel.prevent="cancel" @click.self="cancel">
    <div class="removal-sheet">
      <button type="button" class="removal-close" aria-label="关闭移除确认" :disabled="busy" @click="cancel">
        <UiIcon name="close" />
      </button>
      <div class="prints" aria-hidden="true">
        <span v-for="photo in preview" :key="photo.id" class="print">
          <UiIcon name="landscape" />
          <img v-if="photo.image" :src="thumbnailSrc(photo.image)" alt="" @error="($event.target as HTMLImageElement).hidden = true">
        </span>
      </div>
      <h2 id="removal-title">{{ photos.length === 1 ? '移除这张照片？' : `移除这 ${photos.length} 张照片？` }}</h2>
      <p id="removal-subject">{{ caption }}</p>
      <p id="removal-impact">
        <span>移除后无法在后台恢复。</span><span>原始文件仍会保留。</span>
        <span v-if="photos.some(photo => photo.likeCount)">照片的点赞记录也将清除。</span>
      </p>
      <p v-if="error" class="removal-error" role="alert">{{ error }}</p>
      <div class="removal-actions">
        <button type="button" class="admin-secondary" autofocus :disabled="busy" @click="cancel">取消</button>
        <button type="button" class="admin-primary" :disabled="busy" :aria-busy="busy" @click="emit('confirm')">
          <UiIcon name="trash" />{{ busy ? '正在移除…' : '确认移除' }}
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
:global(html:has(.photo-removal[open])) { overflow: hidden; }
.photo-removal {
  position: fixed;
  inset: 0;
  width: min(25rem, calc(100% - 2rem));
  max-height: calc(100dvh - 2rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  margin: auto;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: 1.8rem;
  color: var(--color-text);
  background: var(--color-surface);
  box-shadow: 0 24px 72px #07161242, 0 4px 14px #07161214;
  overscroll-behavior: contain;
}
.photo-removal::backdrop {
  background: rgb(7 20 17 / 44%);
  -webkit-backdrop-filter: blur(5px);
  backdrop-filter: blur(5px);
}
.removal-sheet {
  padding: 2rem clamp(1.15rem, 5vw, 1.65rem) 1.5rem;
  text-align: center;
  overflow-wrap: anywhere;
  border-radius: inherit;
  box-shadow: inset 0 1px var(--glass-edge);
  background:
    radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--journal-honey) 16%, transparent), transparent 60%),
    linear-gradient(160deg, var(--color-elevated), transparent 72%);
}
.removal-sheet button { touch-action: manipulation; min-height: 44px; }
.removal-sheet button:focus-visible { outline-offset: 2px; }
.removal-close {
  display: grid;
  place-items: center;
  position: absolute;
  top: .6rem;
  right: .6rem;
  width: 44px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
}
.removal-close .ui-icon {
  width: 2rem;
  height: 2rem;
  padding: .4rem;
  border-radius: 50%;
  background: var(--glass-fill);
  border: 1px solid var(--color-line);
}
.prints { display: flex; justify-content: center; padding: .25rem 0 1.1rem; }
.print {
  position: relative;
  display: grid;
  place-items: center;
  width: 5rem;
  height: 4.35rem;
  border: 4px solid #fffdf6;
  border-bottom-width: 9px;
  border-radius: .55rem;
  color: #718f82;
  background: #dae7df;
  box-shadow: 0 1px 3px #30231624, 0 5px 13px #30231621;
  transform: rotate(-7deg);
}
.print img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: .35rem; }
.print + .print { margin-left: -2rem; transform: rotate(6deg); }
.print:nth-child(2):not(:last-child) { transform: translateY(-.3rem); }
.print:first-child::after {
  content: "";
  position: absolute;
  top: -.6rem;
  width: 2.3rem;
  height: .8rem;
  border-radius: .15rem;
  background: repeating-linear-gradient(115deg, #fff5cd69 0 2px, transparent 2px 6px), #e6ad60d9;
  transform: rotate(12deg);
}
.removal-sheet h2 { margin: 0; font-size: 1.38rem; line-height: 1.45; }
.removal-sheet p { margin: 0; line-height: 1.7; font-size: .92rem; }
#removal-subject {
  color: var(--color-accent);
  margin: .25rem 0 .65rem;
  font-weight: 600;
  text-wrap: balance;
}
#removal-impact { color: var(--color-muted); }
#removal-impact span { display: inline-block; }
.removal-sheet .removal-error { color: var(--ui-danger); margin-top: .65rem; }
.removal-actions { display: grid; grid-template-columns: 1fr 1.3fr; gap: .75rem; margin-top: 1.35rem; }
.removal-actions .admin-primary {
  padding-inline: .6rem;
  background: linear-gradient(155deg, color-mix(in srgb, var(--ui-danger) 88%, white), var(--ui-danger) 85%);
  border-color: transparent;
  color: var(--color-elevated);
  box-shadow: inset 0 1px #fff3, 0 4px 10px color-mix(in srgb, var(--ui-danger) 17%, transparent);
}
@media (hover: hover) {
  .removal-close:hover .ui-icon { background: var(--color-bg); }
  .removal-actions .admin-primary:enabled:hover { filter: saturate(1.2); }
}
@media (prefers-reduced-motion: no-preference) {
  .photo-removal[open] { animation: settle 260ms cubic-bezier(.2,.8,.25,1); }
  .photo-removal[open]::backdrop { animation: veil 180ms ease; }
}
@keyframes settle { from { opacity: 0; transform: translateY(10px) scale(.975); } }
@keyframes veil { from { opacity: 0; } }
</style>
