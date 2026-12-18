<script setup lang="ts">
import { ref } from 'vue'
import { onPageActive } from '~/utils/active-page'
import { excludeLocalViews, initializeAdminViewPreference, VIEW_EXCLUSION_KEY } from '~/utils/view-preference'
import Icon from '../ui/Icon.vue'

const excluded = ref(false)
const failed = ref(false)

onPageActive(() => {
  function sync() { excluded.value = excludeLocalViews() }
  initializeAdminViewPreference()
  sync()
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
})

function toggle() {
  try {
    localStorage.setItem(VIEW_EXCLUSION_KEY, excluded.value ? 'off' : 'on')
    const saved = excludeLocalViews()
    failed.value = saved === excluded.value
    excluded.value = saved
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <div class="view-preference">
    <button type="button" role="switch" :aria-checked="excluded" aria-describedby="view-pref-note" @click="toggle">
      <Icon name="eye" />本浏览器不计入浏览量<span aria-hidden="true" />
    </button>
    <small id="view-pref-note">登录后台后默认开启，仅影响当前浏览器的照片和动态。</small>
    <small v-if="failed" role="alert">设置未保存，请检查浏览器是否允许本站存储数据。</small>
  </div>
</template>

<style scoped>
.view-preference { color:var(--color-muted); max-width:100%; font-size:.95rem; }
button {
  display:flex; align-items:center; gap:.55rem; max-width:100%; min-height:44px;
  color:var(--color-text); background:var(--glass-fill); padding:.55rem .8rem .55rem 1rem;
  font:inherit; font-weight:600; cursor:pointer; border-radius:99px; border:1px solid var(--color-line);
  box-shadow:inset 0 1px 0 var(--glass-edge), var(--card-shadow);
}
button:hover { border-color:var(--color-muted); }
svg { color:var(--color-accent); flex:none; }
span {
  width:40px; height:24px; flex:none; padding:3px; background:var(--color-muted);
  border-radius:99px; transition:background .2s;
}
span::before {
  content:""; display:block; width:18px; height:18px; border-radius:50%; background:var(--color-surface);
  box-shadow:0 1px 3px #18261f35; transition:transform .25s ease;
}
[aria-checked=true] span { background:var(--color-accent); }
[aria-checked=true] span::before { transform:translateX(16px); }
small { display:block; margin:.4rem .25rem 0; font-size:.83rem; line-height:1.55; }
[role=alert] { color:var(--color-accent); }
@media(prefers-reduced-motion:reduce) { span,span::before { transition:none; } }
</style>
