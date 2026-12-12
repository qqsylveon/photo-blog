<script setup lang="ts">
defineProps<{ asleep?: boolean; lookingDown?: boolean }>()
</script>

<template>
  <g>
    <path fill="var(--coat)" d="M-35-12Q-42-43-36-43Q-31-44-13-30Q0-34 12-30Q22-45 26-45Q31-45 34-15Q39-6 38 1L42 5L37 6L41 12L35 12C32 24 15 32 0 32C-19 32-32 24-36 14L-41 15L-38 9L-43 8L-38 3Q-39-5-35-12Z"/>
    <path fill="#ffb3a4" stroke-width="1.3" d="M-32-19Q-36-36-34-37Q-31-38-21-28ZM18-28Q23-37 25-38Q27-37 29-21Z"/>
    <g fill="var(--stripes)" stroke="none">
      <path d="M-14-29Q-7-16-6-29L-9-30ZM-4-31Q1-9 5-31ZM9-30Q9-15 15-29ZM-37-6Q-18-1-37 0ZM-36 4Q-19 6-35 9ZM37-6Q23-1 37 0ZM35 4Q21 5 34 9Z"/>
      <path class="tabby-mark" d="M-23-25Q-13-27-3-18L1-15L6-20Q14-27 23-25Q14-23 11-18Q6-12 2-11Q-3-11-10-19Z"/>
    </g>
    <path fill="var(--bib)" stroke="none" d="M-30 15Q-28 6-13 11C-3 14-4 3 1 3C6 3 6 13 15 11Q29 7 31 15Q21 31 0 31Q-20 31-30 15Z"/>
    <g v-if="asleep" stroke-width="3.2">
      <path d="M-26 0Q-19 9-10 2M10 2Q18 9 26 0"/>
      <path d="M-25-6l5-2M20-8l5 2" stroke="var(--stripes)" stroke-width="2.5"/>
    </g>
    <!-- The whole cat is mirrored, so both gazes stay locked on the other face. -->
    <g v-else class="cat-eyes">
      <g v-for="x in [-14,14]" :key="x" :transform="'translate('+x+' -1) rotate('+(x<0?-13:13)+')'">
        <ellipse rx="10.3" ry="12.4" fill="#fffef9" stroke-width="2"/>
        <g :transform="lookingDown ? 'translate(4.6 1.3)' : 'translate(4.6 -1.8)'" stroke="none">
          <ellipse rx="4.9" ry="6.4" fill="#312833"/>
          <circle cx="1.1" cy="-2.2" r="1.6" fill="#fff"/>
        </g>
      </g>
      <path d="M-10-17l3 3M8-14l3-3" stroke-width="2.2"/>
    </g>
    <path d="M-29 11l5 1M24 12l5-1" stroke="#ef9486" stroke-width="4"/>
    <path fill="#e98785" stroke-width="1.7" d="M-3 11Q0 9 4 11Q5 12 1 15Q-4 13-3 11Z"/>
    <path stroke-width="1.8" d="M1 15v2Q-4 23-8 17M1 17Q5 23 10 17"/>
    <g stroke-width="1.4">
      <path d="M-22 13Q-34 12-46 15M-21 17Q-32 18-40 24M22 13Q33 12 39 16M21 17Q30 18 36 23"/>
      <path d="M-15 13h.3m3 2h.3M12 14h.3m3-2h.3"/>
    </g>
  </g>
</template>
