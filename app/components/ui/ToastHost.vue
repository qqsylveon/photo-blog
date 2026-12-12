<script setup lang="ts">
const { notice, close } = useAdminNotice()
const entered = ref(false)
const hovering = ref(false)
const focused = ref(false)
const duration = computed(() => notice.value?.tone === 'error' || (notice.value?.message.length ?? 0) > 32 ? 4500 : 2500)
const counting = computed(() => entered.value && !hovering.value && !focused.value)
let remaining = 0

function start() {
  remaining = duration.value
  entered.value = true
}
function reset() {
  entered.value = hovering.value = focused.value = false
}

// Start once the message is fully visible. Keep the lens ring and the timeout
// on the same clock when a reader pauses it by hovering or focusing Close.
watch(counting, (running, _, cleanup) => {
  if (!running || !notice.value) return
  const id = notice.value.id
  const started = performance.now()
  const timer = setTimeout(() => close(id), remaining)
  cleanup(() => {
    clearTimeout(timer)
    remaining = Math.max(0, remaining - (performance.now() - started))
  })
})
onBeforeUnmount(() => close())
</script>

<template>
  <Teleport to="body">
    <div class="admin-notices" role="status" aria-live="polite" aria-atomic="true">
      <Transition name="notice" mode="out-in" appear @after-enter="start" @before-leave="reset">
        <div v-if="notice" :key="notice.id" class="admin-toast" :data-tone="notice.tone"
          :data-counting="counting" :style="{ '--lifetime': duration + 'ms' }"
          @pointerenter="hovering = $event.pointerType !== 'touch'" @pointerleave="hovering = false"
          @focusin="focused = true" @focusout="focused = false">
          <svg class="notice-lens" aria-hidden="true" viewBox="0 0 40 40" fill="none"
            stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="20" cy="20" r="18" stroke-width="1.6" opacity=".16" />
            <circle class="notice-timer" cx="20" cy="20" r="18" pathLength="1" stroke-width="1.8" transform="rotate(-90 20 20)" />
            <circle cx="20" cy="20" r="14" fill="currentColor" stroke="none" />
            <path v-if="notice.tone === 'success'" class="notice-check" d="m13.8 20 4.3 4.3L26.6 15.5" pathLength="1" />
            <path v-else d="M20 13.5v8M20 26v.1" />
          </svg>
          <span>{{ notice.message }}</span>
          <button type="button" aria-label="关闭提示" @click="close(notice.id)"><UiIcon name="close" /></button>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<style scoped>
.admin-notices {
  position: fixed;
  z-index: 5000;
  inset-inline: .875rem;
  top: max(1.125rem, env(safe-area-inset-top) + .5rem);
  pointer-events: none;
}
.admin-toast {
  --tone: var(--ui-success);
  --edge: color-mix(in srgb, var(--tone) 17%, var(--color-line));
  display: grid;
  grid-template-columns: 2.375rem minmax(0, 1fr) 2.5rem;
  align-items: center;
  gap: .75rem;
  width: fit-content;
  max-width: min(100%, 34rem);
  margin-inline: auto;
  padding: .625rem .625rem .625rem .8125rem;
  border: 1px solid var(--edge);
  border-radius: 1.875rem;
  background:
    radial-gradient(ellipse 8rem 7rem at 1.875rem 50%, color-mix(in srgb, var(--tone) 12%, transparent), transparent),
    color-mix(in srgb, var(--color-elevated) 88%, transparent);
  -webkit-backdrop-filter: blur(22px) saturate(135%);
  backdrop-filter: blur(22px) saturate(135%);
  box-shadow: inset 0 1px 1px var(--glass-edge),
    0 2px 4px color-mix(in srgb, var(--shadow-ink) 6%, transparent),
    0 10px 30px -6px color-mix(in srgb, var(--shadow-ink) 21%, transparent);
  color: var(--color-text);
  font-size: .96875rem;
  line-height: 1.55;
  font-weight: 550;
  letter-spacing: .012em;
  overflow-wrap: anywhere;
  pointer-events: auto;
  transform-origin: center top;
}
.admin-toast[data-tone="error"] { --tone: var(--ui-danger); }
.notice-lens { width: 100%; color: var(--tone); }
.notice-lens path { stroke: var(--color-elevated); stroke-width: 2.6; }
.admin-toast button {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  padding: 0;
  border: none;
  border-radius: 50%;
  color: var(--color-muted);
  background: color-mix(in srgb, var(--color-text) 5%, transparent);
  cursor: pointer;
  transition: color .2s, background-color .2s;
}
.admin-toast button:is(:hover, :focus-visible) {
  color: var(--color-text);
  background: color-mix(in srgb, var(--tone) 14%, transparent);
}
.admin-toast button:focus-visible { outline: 2px solid var(--tone); outline-offset: 2px; }
.notice-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .notice-enter-active {
    transition: transform .46s cubic-bezier(.2, 1.08, .32, 1), opacity .25s ease-out;
  }
  .notice-enter-from { opacity: 0; transform: translateY(-1.3rem) scale(.94); }
  .notice-leave-active { transition: transform .3s cubic-bezier(.4, 0, .65, 1), opacity .25s ease-in; }
  .notice-leave-to { opacity: 0; transform: translateY(-.95rem) scale(.96); }
  .notice-check { stroke-dasharray: 1; animation: draw-check .32s .12s ease-out backwards; }
  .notice-timer {
    stroke-dasharray: 1;
    animation: drain-ring var(--lifetime) linear forwards paused;
  }
  [data-counting="true"] .notice-timer { animation-play-state: running; }
  @keyframes draw-check { from { stroke-dashoffset: 1; } }
  @keyframes drain-ring { to { stroke-dashoffset: 1; } }
}
@media (max-width: 600px) {
  .admin-toast {
    grid-template-columns: 2.125rem minmax(0, 1fr) 2.75rem;
    padding: .5rem .5rem .5rem .75rem;
    gap: .625rem;
    font-size: .9375rem;
  }
  .admin-toast button { width: 2.75rem; height: 2.75rem; }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .admin-toast { background: var(--color-elevated); }
}
</style>
