<script setup lang="ts" generic="T extends string">
import LiquidIndicator from '../ui/LiquidIndicator.vue'
defineProps<{
  modelValue: T
  options: readonly { value: T; label: string; count?: number }[]
  disabled?: boolean
}>()
defineEmits<{ 'update:modelValue': [value: T] }>()
</script>

<template>
  <div class="admin-status-filter" role="group">
    <LiquidIndicator :index="options.findIndex(option => option.value === modelValue)" />
    <button
      v-for="option in options" :key="option.value" type="button"
      :disabled="disabled" :aria-label="option.label" :aria-pressed="modelValue === option.value"
      :aria-description="option.count !== undefined ? option.count + ' 条' : undefined"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
      <span v-if="option.count !== undefined" aria-hidden="true">{{ option.count }}</span>
    </button>
  </div>
</template>

<style scoped>
.admin-status-filter {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  overflow: auto hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  gap: .25rem;
  padding: .3rem;
  border: 1px solid var(--color-line);
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--color-text) 4%, var(--color-surface));
}
.admin-status-filter::-webkit-scrollbar { display: none; }
button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: none;
  white-space: nowrap;
  justify-content: center;
  align-items: center;
  gap: .45rem;
  min-height: 2.5rem;
  padding: .35rem 1.05rem;
  border: 1px solid transparent;
  border-radius: 1.25rem;
  color: var(--color-muted);
  background: transparent;
  font: inherit;
  font-size: .91rem;
  cursor: pointer;
}
button:hover:not(:disabled) { color: var(--color-text); background: var(--glass-fill); }
button:focus-visible { outline-offset: -2px; }
button[aria-pressed=true], button[aria-pressed=true]:hover:not(:disabled) {
  color: var(--color-text);
  background: transparent;
  font-weight: 650;
}
button span {
  font-size: .8rem;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}
button[aria-pressed=true] span { color: var(--color-accent); }
@media (max-width: 600px) {
  .admin-status-filter { display: flex; width: 100%; gap: .1rem; }
  button { flex: 1 0 auto; min-height: 2.75rem; padding-inline: .35rem; gap: .25rem; }
}
</style>
