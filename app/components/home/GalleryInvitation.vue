<script setup lang="ts">
import JournalSky from '~/components/ui/JournalSky.vue'
import { defaultSiteCopy } from '#shared/notebook'
import { computed, inject } from 'vue'
const galleryLink = inject('galleryLink', '/gallery')
const props = withDefaults(defineProps<{ quote?: string; quoteSize?: number; linkLabel?: string }>(), {
  quote: defaultSiteCopy.homeQuote,
  quoteSize: defaultSiteCopy.homeQuoteSize,
  linkLabel: defaultSiteCopy.homeLinkLabel,
})
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN', { granularity: 'grapheme' }) : null
const lines = computed(() => props.quote.split(/\r?\n/).map(line =>
  graphemes ? Array.from(graphemes.segment(line), item => item.segment) : Array.from(line)
))
</script>
<template>
  <section id="home-intro" class="gallery-invitation" aria-labelledby="gallery-invitation-title" data-home-motion="gallery-invitation">
    <h1 id="gallery-invitation-title" :aria-label="quote" :style="{ '--home-quote-scale': quoteSize / 100 }">
      <span class="home-finder home-finder--start" data-home-motion="gallery-finder" aria-hidden="true"></span>
      <span v-for="(line, row) in lines" :key="row" class="home-quote-line" aria-hidden="true">
        <span
          v-for="(character, index) in line" :key="index" class="home-glyph-mask"
          :class="{ 'is-terminal': index === line.length - 1 && /^[，。！？、；：]$/.test(character) }"
        ><span class="home-glyph" data-home-motion="gallery-character">{{ character }}</span></span>
        <br v-if="!line.length">
      </span>
      <span class="home-finder home-finder--end" data-home-motion="gallery-finder" aria-hidden="true"></span>
    </h1>
    <div class="gallery-invitation__line" aria-hidden="true" data-home-motion="gallery-copy">
      <JournalSky />
    </div>
    <NuxtLink class="text-link text-link--large" :to="galleryLink" data-home-motion="gallery-copy">
      <span>{{ linkLabel }}</span>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 19 19 4M6 4h13v13"/>
      </svg>
    </NuxtLink>
  </section>
</template>
