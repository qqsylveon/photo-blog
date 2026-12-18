<script setup lang="ts">
import { onMounted, ref } from 'vue'
import LiquidIndicator from '../ui/LiquidIndicator.vue'

import { themePreferences, useThemePreference, type ThemePreference } from '~/composables/useThemePreference'

const labels: Record<ThemePreference, string> = {
  system: '跟随系统',
  dark: '深色',
  light: '浅色'
}

const { preference, resolvedTheme, setPreference } = useThemePreference()
const interactive = ref(false)
onMounted(() => { interactive.value = true })
</script>

<template>
  <div class="theme-selector" role="group" aria-label="颜色主题">
    <LiquidIndicator class="theme-selector__indicator" :index="themePreferences.indexOf(preference)" />
    <button
      v-for="choice in themePreferences"
      :key="choice"
      class="theme-selector__choice"
      type="button"
      :disabled="!interactive"
      :data-theme-choice="choice"
      :aria-pressed="preference === choice"
      :aria-label="labels[choice]"
      :title="choice==='system'&&preference==='system'?`跟随浏览器提供的配色：${resolvedTheme==='dark'?'深色':'浅色'}`:labels[choice]"
      @click="setPreference(choice)"
    >
      <UiIcon :name="choice==='system'?'monitor':choice==='dark'?'moon':'sun'"/><span class="theme-selector__label">{{ labels[choice] }}</span>
    </button>
  </div>
</template>
