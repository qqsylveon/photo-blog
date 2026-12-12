<script setup lang="ts">
defineProps<{ kind: 'kitten' | 'puppy' | 'paws' | 'bike' | 'camera' | 'film' | 'tulips' | 'daisies' }>()
</script>

<template>
  <svg class="journal-doodle" :data-doodle="kind" viewBox="0 0 80 60" fill="none"
    stroke="#815f50" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <g v-if="kind === 'kitten'">
      <path d="M15 26C13 17 15 4 18 4Q21 3 33 14Q41 12 48 14Q61 3 64 5C66 8 67 19 65 27C74 48 54 50 40 50C19 51 7 44 15 26Z" fill="#fff1d5"/>
      <path d="M16 24Q14 10 18 5Q22 5 32 15Q32 26 16 24Z" fill="#edac6f" stroke="none"/>
      <path d="M50 15Q60 6 64 6Q67 16 64 25Q54 28 50 15Z" fill="#887466" stroke="none"/>
      <path d="M19 18v-7l6 6m31 0 6-6v8" fill="#f6a2a1" stroke="#d88682" stroke-width="1.35"/>
      <path d="M28 31q3-5 6 0m12 0q3-5 6 0M35 36q3 4 5 0 3 4 5 0m-6-2h2l-1 2Z" stroke="#644a43" stroke-width="2.1"/>
      <path d="m18 34-11-2m11 6L7 40m55-6 11-2m-11 6 11 2"/>
      <path d="M23 36h4m26 0h4" stroke="#ef9c95" stroke-width="3.5"/>
      <path d="M18 48c0-10 15-10 15 0 0 7-15 7-15 0Zm29 0c0-10 15-10 15 0 0 7-15 7-15 0Z" fill="#fff4dc"/>
      <path d="M23 49v3m5-3v3m24-3v3m5-3v3" stroke-width="1.3"/>
    </g>
    <g v-else-if="kind === 'puppy'">
      <path d="M20 34C15 12 28 6 40 6S64 15 61 34C67 51 51 54 40 54S13 50 20 34Z" fill="#ffe1b1"/>
      <path d="M28 10C21 6 10 15 6 28S15 49 21 39Q29 21 28 10ZM52 10C62 6 73 16 74 30C75 44 64 49 59 39Q51 23 52 10Z" fill="#ba8061"/>
      <path d="M14 24q2-5 6-7m43 2q5 6 5 12" stroke="#eeb588" stroke-width="3"/>
      <ellipse cx="40" cy="41" rx="13" ry="10" fill="#fff6da" stroke="none"/>
      <path d="M31 27v3m18-3v3" stroke="#644740" stroke-width="4"/>
      <path d="M36 36c0-3 8-3 8 0q-4 7-8 0Z" fill="#624139"/>
      <path d="M36 42c-2 13 10 13 8 0" fill="#f1a196"/>
      <path d="M33 41q4 4 7-2 3 6 7 2"/>
      <path d="M25 35h3m24 0h3" stroke="#ee9a87" stroke-width="3"/>
    </g>
    <g v-else-if="kind === 'paws'" stroke="#a66b65" fill="#efaaa3" stroke-width="1.55">
      <g v-for="(pose,i) in ['translate(22 38) rotate(-23)','translate(55 21) rotate(22)']" :key="i" :transform="pose">
        <path d="M-12 6C-8 3-6-5 0-5S7 3 11 5C17 13 8 16 2 14Q0 13-3 14C-12 17-17 11-12 6Z"/>
        <ellipse cx="-15" cy="-4" rx="3.5" ry="5" transform="rotate(-27 -15 -4)"/>
        <ellipse cx="-6" cy="-12" rx="3.8" ry="5.7" transform="rotate(-8 -6 -12)"/>
        <ellipse cx="5" cy="-12" rx="3.8" ry="5.7" transform="rotate(9 5 -12)"/>
        <ellipse cx="14" cy="-4" rx="3.6" ry="5.1" transform="rotate(27 14 -4)"/>
        <path d="M-8 8l4-5" stroke="#ffded2" stroke-width="2.3"/>
      </g>
    </g>
    <g v-else-if="kind === 'bike'" stroke="var(--doodle-ink)" stroke-width="2.5">
      <g v-for="x in [17,63]" :key="x">
        <circle :cx="x" cy="40" r="14"/>
        <circle :cx="x" cy="40" r="10.5" stroke-width="1" opacity=".5"/>
        <circle :cx="x" cy="40" r="1.3"/>
      </g>
      <path d="M17 40 29 20l23-3 2 7-18 18-19-2M36 42 26 13m28 11 9 16" stroke="#d58770" stroke-width="3.5"/>
      <path d="M20 12q5 2 13 0m19 5-2-6 11-1q8 0 6 6t-7 3M36 42l5 6h5" stroke-width="3"/>
      <circle cx="36" cy="42" r="4" fill="#f5ce84"/>
      <path d="M37 25l3 8" stroke="#6dac9d" stroke-width="4.2"/>
      <path d="M10 8v9m-4-5h8" stroke="#e2a750"/>
    </g>
    <g v-else-if="kind === 'camera'" transform="rotate(-9 40 30)">
      <path d="M11 22q-4-1-4-4v-4h10v5m7 2 6-11h19l7 11" fill="#f6c17d"/>
      <rect x="7" y="17" width="62" height="36" rx="8" fill="#fff1d8"/>
      <path d="M8 29H68V43H8Z" fill="#82b8a6" stroke="none"/>
      <circle cx="39" cy="35" r="16" fill="#f7d29b"/>
      <circle cx="39" cy="35" r="12" fill="#4d827d"/>
      <circle cx="39" cy="35" r="7" fill="#315955" stroke="#2b514a"/>
      <circle cx="35" cy="31" r="3.6" fill="#e1f6e9" stroke="none"/>
      <circle cx="17" cy="24" r="2.8" fill="#ef9d95"/>
      <path d="M62 3Q63 12 71 13Q63 14 62 23Q61 14 53 13Q61 12 62 3Z" fill="#ffdc89" stroke="#bf8350"/>
    </g>
    <g v-else-if="kind === 'film'">
      <path d="M29 21C53 36 58 12 75 20L76 47C59 39 53 63 30 48Z" fill="#624d46" stroke="#94674e"/>
      <path d="M33 27C53 38 59 18 72 23M34 46C54 57 60 37 73 42" stroke="#fff0c9" stroke-width="3" stroke-linecap="butt" stroke-dasharray="3.3 3"/>
      <g stroke="none">
        <path d="M39 33Q46 35 54 32L54.5 44Q47 47 39.5 45Z" fill="#8ebfaf"/>
        <path d="M58 30.5Q66 26 71 27L71.5 39Q66.5 38 58.5 42.5Z" fill="#f5ae83"/>
        <path d="M42 42l5-5m17 0 5-6" stroke="#fff5cf" stroke-width="2.3"/>
      </g>
      <g transform="rotate(-10 21 30)" stroke="#65483c">
        <path d="M6 14V48C6 56 36 56 36 48V14Z" fill="#725549"/>
        <path d="M6 15V43C6 51 36 51 36 43V15Z" fill="#ffd171"/>
        <path d="M7 32Q20 39 35 32V40Q21 47 7 40Z" fill="#e67554" stroke="none"/>
        <path d="M12 22v8m0 6v2" stroke="#fff4bb" stroke-width="3.2"/>
        <path d="M20 27h9m-9 4h6" stroke="#9a5934" stroke-width="2.3"/>
        <ellipse cx="21" cy="14" rx="15.5" ry="5.3" fill="#92756a"/>
        <path d="M15 13V6H27V13Q21 16 15 13Z" fill="#694e41"/>
        <ellipse cx="21" cy="6" rx="6" ry="2.2" fill="#d0ab8b"/>
      </g>
      <path d="M49 3Q50 11 57 12Q50 13 49 21Q48 13 41 12Q48 11 49 3Z" fill="#ffde92" stroke="#ba8049"/>
      <circle cx="64" cy="9" r="2.2" fill="#e59b73" stroke="none"/>
    </g>
    <g v-else-if="kind === 'tulips'">
      <g stroke="#628c70" fill="#9cc6a4">
        <path d="M33 52Q31 35 20 23M36 53Q40 35 54 24M32 51Q17 52 8 37Q21 36 32 51ZM38 52Q49 35 65 40Q56 55 38 52Z"/>
        <path d="M35 47Q29 30 39 22Q44 35 35 47Z"/>
      </g>
      <path d="M10 14 18 18 20 8 26 15 32 9C34 36 11 35 10 14Z" fill="#f3a59d" stroke="#b97472"/>
      <path d="M49 5 55 12 62 6 63 16 71 14C64 39 40 26 49 5Z" fill="#f6ca79" stroke="#bc854d"/>
      <path d="M27 47q12-6 18 3-5 8-18 1Z" fill="#ffd7b2" stroke="#bd8166"/>
    </g>
    <g v-else>
      <path d="M17 52Q39 43 56 22M22 48Q10 46 8 34Q20 37 22 48ZM34 42Q44 40 54 45Q41 53 34 42Z" fill="#92c6a5" stroke="#5e896d"/>
      <g v-for="(pose,i) in ['translate(52 23)','translate(24 24) scale(.67)']" :key="i" :transform="pose" stroke-width="1.4">
        <path d="M0-7C-11-28 11-28 6-6C20-23 27-2 8 0C30 3 17 22 5 6C11 27-11 27-2 7C-15 27-26 6-8 2C-28 5-23-17-6-5C-23-19-3-29 0-7Z" :fill="i ? '#f6bbb5' : '#fff6d7'" stroke="#b4866c"/>
        <circle r="6.8" fill="#efb657" stroke="#b78045"/>
      </g>
    </g>
  </svg>
</template>
<style>
.journal-doodle { --doodle-ink:#4c736d; width:3.5rem; flex:none; height:auto; pointer-events:none; }
:root[data-theme=dark] .journal-doodle { --doodle-ink:#bfdace; }
</style>
