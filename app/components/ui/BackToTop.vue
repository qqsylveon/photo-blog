<script setup lang="ts">
import { inject, ref } from 'vue'
import { onPageActive } from '~/utils/active-page'
import { pageScrollTopKey } from '~/utils/page-scroll-lock'

const visible = ref(false)
const returnToTop = inject(pageScrollTopKey, () => window.scrollTo({ top: 0, behavior: 'instant' }))

onPageActive(() => {
  const update = () => { visible.value = window.scrollY > Math.min(560, window.innerHeight * .65) }
  update()
  window.addEventListener('scroll', update, { passive: true })
  window.addEventListener('resize', update)
  return () => {
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  }
})
</script>

<template>
  <Transition name="back-top">
    <button v-show="visible" class="back-to-top" type="button" aria-label="返回顶部" title="返回顶部" @click="returnToTop">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 4h14" stroke="var(--color-accent)"/>
        <path d="M6 14l6-6 6 6M12 8v12"/>
      </svg>
    </button>
  </Transition>
</template>

<style scoped>
.back-to-top {
  position: fixed;
  right: max(1rem, env(safe-area-inset-right));
  bottom: calc(1.3rem + env(safe-area-inset-bottom));
  z-index: 40;
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--color-muted) 30%, transparent);
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-elevated) 94%, transparent);
  color: var(--color-text);
  box-shadow: inset 0 1px 1px #ffffff45, 0 4px 18px #0e231e25;
  cursor: pointer;
  touch-action: manipulation;
  transition: opacity .22s, transform .28s cubic-bezier(.2,.7,.2,1), border-color .22s;
}
.back-to-top svg { transition: transform .24s ease; }
@media (hover:hover) {
  .back-to-top:hover { border-color: var(--color-accent); }
  .back-to-top:hover svg { transform: translateY(-2px); }
}
.back-to-top:active { transform: scale(.95); }
.back-top-enter-from, .back-top-leave-to { opacity: 0; transform: translateY(.6rem); pointer-events: none; }
@media (max-width:720px) {
  .gallery-page .back-to-top { bottom: calc(5.5rem + env(safe-area-inset-bottom)); }
}
</style>
