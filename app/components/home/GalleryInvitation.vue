<script setup lang="ts">
import { defaultSiteCopy } from '#shared/notebook'
import { computed, inject } from 'vue'
const galleryLink = inject('galleryLink', '/gallery')
const props = withDefaults(defineProps<{ quote?: string; quoteSize?: number; linkLabel?: string }>(), {
  quote: defaultSiteCopy.homeQuote,
  quoteSize: defaultSiteCopy.homeQuoteSize,
  linkLabel: defaultSiteCopy.homeLinkLabel,
})
const lines = computed(() => props.quote.split(/\r?\n/).map(line => Array.from(line)))
</script>
<template>
  <section id="home-intro" class="gallery-invitation" aria-labelledby="gallery-invitation-title" data-home-motion="gallery-invitation">
    <h1 id="gallery-invitation-title" :aria-label="quote" :style="{ '--home-quote-scale': quoteSize / 100 }">
      <span v-for="(line, row) in lines" :key="row" class="home-quote-line" aria-hidden="true"><span v-for="(character, index) in line" :key="index" class="home-glyph-mask"><span class="home-glyph" data-home-motion="gallery-character">{{ character }}</span></span><br v-if="!line.length"></span>
    </h1>
    <div class="gallery-invitation__line" aria-hidden="true" data-home-motion="gallery-copy" />
    <NuxtLink class="text-link text-link--large" :to="galleryLink" data-home-motion="gallery-copy">{{ linkLabel }} ↗</NuxtLink>
  </section>
</template>
