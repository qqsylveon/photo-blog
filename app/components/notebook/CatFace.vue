<script setup lang="ts">
defineProps<{ coat: 'ginger' | 'tabby'; asleep?: boolean }>()
</script>

<template>
  <!-- Each cat keeps its silhouette, markings and muzzle in both scenes. -->
  <g class="cat-face" :data-coat="coat" fill="none">
    <template v-if="coat === 'ginger'">
      <path class="outline" fill="var(--coat)" d="M-33 10C-55-12-33-24-19-22L-14-41L-8-29Q9-29 24-21L34-27L30-9C49 5 42 15 28 19Q20 29 2 28Q-20 29-33 10Z"/>
      <path fill="var(--bib)" stroke="none" d="M-18-22l4-14 5 11Zm41 4 9-6-4 13ZM-24 18Q-14 22-2 13Q1 11 5 15Q12 21 26 18C20 29-12 31-24 18Z"/>
      <path stroke="var(--stripes)" stroke-width="4" d="M-4-26l-3 8M5-25l-2 6M-37-7l6 1M-37 0l4 1"/>
      <path v-if="asleep" stroke-width="3.1" d="M-29 6Q-21 17-8 10M8 12Q18 21 27 11"/>
      <g v-else class="cat-eyes" fill="#fffdf7">
        <path d="M-30-4Q-18 2-2 10C-6 29-43 28-30-4ZM3 12Q16 10 26 7C37 36 7 32 3 12Z"/>
        <g fill="#302728" stroke="none">
          <circle cx="-12" cy="9" r="4.7"/><circle cx="18" cy="12" r="4.3"/>
        </g>
      </g>
      <path d="M-10 20q1 8 10 1q4 6 11 2"/>
    </template>
    <template v-else>
      <path class="outline" fill="var(--coat)" d="M-33-12Q-36-19-26-26L-17-25Q-4-33 13-26Q27-31 39-30Q36-19 26-13C44 4 32 24 9 26Q-4 34-21 25C-38 19-45 4-33-12Z"/>
      <path fill="var(--bib)" stroke="none" d="M-31-15l6-8 5 1ZM14-20l21-7-11 12ZM-31 16Q-22 19-14 13Q-10 10-6 14Q6 21 18 16C15 29-14 35-31 16Z"/>
      <path stroke="var(--stripes)" stroke-width="4.2" d="M-15-23l5 10 5-7 6 6 4-11M29-3l-7 3M29 5l-6 3"/>
      <g v-if="asleep">
        <path stroke-width="3.1" d="M-31 9Q-24 18-16 10M-3 10Q9 15 15 2"/>
        <path d="M-20 21q4 6 10-1q6 5 10-2"/>
      </g>
      <g v-else>
        <g class="cat-eyes" fill="#fffdf7">
          <path d="M-35 2Q-25 3-14 9C-18 25-39 23-35 2ZM-8 8Q6 0 16-6C27 15-1 24-8 8Z"/>
          <g fill="#302728" stroke="none">
            <circle cx="-29" cy="8" r="4.2"/><circle cx="1" cy="7" r="4.7"/>
          </g>
        </g>
        <path fill="#503632" d="M-13 21Q-7 20-2 17Q0 33-9 30Q-12 29-13 21Z"/>
        <path fill="#ef9381" stroke="none" d="M-11 26Q-9 24-5 25Q-7 32-11 26Z"/>
        <path d="M-19 20q4 5 9-2q5 4 10-2"/>
      </g>
    </template>
  </g>
</template>
