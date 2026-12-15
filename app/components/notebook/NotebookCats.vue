<script setup lang="ts">
import { onDeactivated, ref, useId } from 'vue'
import CatFace from './CatFace.vue'
import CatStandoff from './CatStandoff.vue'

const tussling = ref(false)
const id = useId()
const cats = [
  { coat: 'ginger', pose: 'translate(0 0)', colour: '#ffb764', angle: 29, grain: 1 },
  { coat: 'tabby', pose: 'translate(288 0) scale(-1 1)', colour: '#b3aaa3', angle: -32, grain: .55 }
]
const fur = Object.fromEntries(cats.map(cat => [
  `--${cat.coat}`, `url(#${id}${cat.coat}) ${cat.colour}`
]))
function settle() { tussling.value = false }
onDeactivated(settle)
</script>

<template>
  <div class="notebook-cats">
    <!-- Both poses share these textures, even when one scene is hidden. -->
    <svg class="pencils" aria-hidden="true" width="0" height="0">
      <defs>
        <pattern v-for="cat in cats" :id="id + cat.coat" :key="cat.coat" patternUnits="userSpaceOnUse"
          width="46" height="42" :patternTransform="'rotate(' + cat.angle + ')'">
          <rect width="46" height="42" stroke="none" :fill="cat.colour"/>
          <g :opacity="cat.grain" stroke="none">
            <path fill="#6c432e" opacity=".1" d="M4 30Q4 24 8 9L7 20L9 15L6 36L6 22ZM14 17L16 7L15 14L20 1L17 16L17 11L12 26ZM22 32L26 12L25 25L22 41ZM31 22Q29 18 32 9L32 16L35 3L33 23L31 34ZM37 40L40 23L43 13L42 23Z"/>
            <path fill="#fff4d2" opacity=".33" d="M2 15L5 3L4 13L3 12L1 26ZM7 39Q8 24 13 15L11 28L11 23ZM12 11L16 1L13 8L14 8L11 13ZM10 40L18 20L16 32L15 28ZM20 26L20 16L21 18L23 8L22 20L19 33ZM23 38L24 34L25 35L28 18L27 32ZM27 10L30 1L29 9L30 8L27 14ZM33 38L34 29L37 15L36 31L35 30ZM37 13L41 1L39 13L36 20ZM41 39Q45 27 45 15L42 32Z"/>
            <path fill="#fffaf1" opacity=".62" d="M8 5L6 11L7 7ZM11 19L9 27L12 22ZM16 32L17 27L18 28ZM25 9L26 5L26 8L24 13ZM25 39L29 31L28 36ZM34 27L35 22L36 23ZM40 14L42 10L41 13Z"/>
          </g>
        </pattern>
      </defs>
    </svg>
    <button class="day" :class="{ tussling }" type="button" aria-label="点一下试试？逗逗橘猫和狸花猫，看它们打闹"
      @click="tussling = true">
      <span class="banter"><span>老吴~~哦~</span><wbr><span>内个内个内个~~</span></span>
      <svg :style="fur" viewBox="0 0 360 204" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <CatStandoff class="duel" />
        <g v-if="tussling" class="scuffle" @animationend.self="settle" @animationcancel.self="settle">
          <ellipse cx="180" cy="189" rx="136" ry="7" fill="#25463f" opacity=".11" stroke="none"/>
          <g transform="translate(36 42)">
            <g class="whirl">
              <g v-for="cat in cats" :key="cat.coat" :class="cat.coat" :transform="cat.pose">
                <g class="flail">
                  <path d="M91 91Q29 110 18 74Q15 58 28 63Q44 84 86 71" fill="var(--coat)"/>
                  <path stroke="var(--stripes)" stroke-width="5" d="M33 71l-8 10M48 78l-6 12"/>
                  <path fill="var(--coat)" d="M99 75L49 37Q38 16 60 18Q72 21 70 31L108 47Z"/>
                  <path fill="var(--bib)" d="M50 39C36 28 44 15 49 18C51 11 61 12 62 18Q75 15 69 34Z"/>
                  <path stroke="none" fill="#e89586" d="M52 30q4-10 10-2t-10 2M49 23h3v3h-3zm7-4h3v4h-3zm7 3h3v4h-3z"/>
                </g>
              </g>
              <path fill="#f7e3c7" d="M60 84Q38 69 56 52Q46 33 85 32Q90 10 121 20C130 1 162 7 166 19Q196 4 204 29Q238 23 230 53Q256 66 234 83Q243 105 202 100Q182 125 156 109Q132 129 114 107Q82 119 80 97Q54 102 60 84Z"/>
              <path fill="#fff9ea" stroke="none" d="M63 79C51 50 75 39 92 48C99 17 124 25 127 34C132 5 176 21 171 38C187 22 214 32 204 51C235 35 239 75 213 80Q185 105 163 93Q138 110 123 89Q92 105 85 77Z"/>
              <path stroke="#a5765d" stroke-width="3" d="M66 66q4-22 29-16m38-12q28-18 51-3m-77 55q29 12 55 2m37-8q40-10 25-28"/>
              <g class="dust-lines" stroke="#b9845a" stroke-width="3">
                <path d="M81 78C104 96 204 57 210 46M90 69Q116 73 169 51M177 72l20-11"/>
                <path fill="#ffd457" stroke="#a15a40" stroke-width="2.3" d="M137 30L151 52L179 37L164 61L184 78L155 73L148 94L134 73L107 86L123 62L104 45L134 50Z"/>
                <path d="M131 57l16 10m-1-11 9 4" stroke="#fff9da" stroke-width="4"/>
              </g>
            </g>
            <g v-for="cat in cats" :key="cat.coat" :transform="cat.pose" :class="cat.coat">
              <g class="flecks" stroke-width="2">
                <path fill="#ffd263" d="M32 24L39 36L52 32L46 45L57 53L41 54L36 66L31 54L15 52L26 42L20 31L31 35Z"/>
                <circle cx="58" cy="102" r="9" fill="#fff8e8"/>
                <circle cx="40" cy="113" r="4" fill="#fff8e8"/>
              </g>
            </g>
          </g>
        </g>
      </svg>
      <span class="play-hint">点一下试试？😄</span>
    </button>

    <svg class="night" :style="fur" viewBox="0 0 360 162" fill="none" role="img" aria-label="橘猫伸着爪，狸花猫枕在它身边睡觉，吹着呼噜泡"
      stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="182" cy="141" rx="162" ry="10" fill="#080e17" opacity=".35" stroke="none"/>
      <g class="tabby">
        <g class="breathing">
          <path fill="var(--coat)" d="M174 116C176 49 222 35 262 35C307 35 339 64 335 102C332 141 270 144 208 131Z"/>
          <path fill="none" stroke="var(--stripes)" stroke-width="5" d="M255 39q-2 8 2 16m12-16q-2 13 3 22m11-19q0 11 4 15M319 67l-12 4m16 4-10 4"/>
          <path fill="var(--bib)" d="M173 110Q214 69 244 100L256 128Q199 145 166 129Z"/>
        </g>
        <path fill="var(--bib)" d="M180 126Q182 110 201 113Q213 106 222 119C240 103 261 123 245 133Q229 141 190 135Z"/>
        <path stroke-width="2.4" d="M209 123q1-6 6-8m1 12 5-7m6 8 3-6"/>
        <g class="tucked-tail">
          <path fill="var(--coat)" d="M333 81C352 132 290 155 224 140C209 136 214 119 231 120C300 126 282 95 307 86"/>
          <path fill="var(--stripes)" stroke="none" d="M238 122Q233 132 237 141C205 140 213 114 238 122Z"/>
          <path stroke="var(--stripes)" stroke-width="5" d="M253 125q-3 9 0 17M271 124q-1 9 4 16M291 116q4 11 13 15M301 104q7 9 18 11"/>
        </g>
        <g class="breathing">
          <CatFace coat="tabby" asleep transform="translate(216 90) rotate(-10)" />
        </g>
      </g>
      <g class="ginger">
        <g class="breathing">
          <path fill="var(--coat)" d="M26 113C10 69 62 32 126 66C148 78 168 111 156 136C101 148 41 143 26 113Z"/>
          <path d="M58 73l3 6m13-8-2 7m10-2-2 3"/>
          <path fill="var(--bib)" d="M74 128Q103 98 143 110L171 138Q109 152 74 128Z"/>
        </g>
        <path fill="var(--coat)" d="M113 120Q134 136 188 127C206 123 217 139 198 144L113 143Q103 134 113 120Z"/>
        <path fill="var(--bib)" d="M183 127Q189 118 197 124C209 121 217 131 212 138Q210 146 202 144Q193 149 185 143"/>
        <path d="M200 144q-1-6 2-8m6 6 2-6" stroke-width="2"/>
          <path fill="var(--coat)" d="M24 96C1 126 43 149 106 144C131 143 130 123 110 120C72 114 58 122 50 104"/>
        <path stroke="var(--stripes)" stroke-width="5" d="M48 114q-8 3-11 11M65 121q-6 5-7 14M82 123q-5 6-5 15"/>
        <g class="breathing">
          <CatFace coat="ginger" asleep transform="translate(141 103) rotate(-3)" />
        </g>
      </g>
      <g v-for="cat in cats" :key="cat.coat" :class="cat.coat">
        <g class="breathing">
          <g :transform="cat.coat === 'ginger' ? 'translate(141 124) rotate(-53)' : 'translate(210 111) scale(-1 1) rotate(-58)'">
            <g class="bubble" stroke="#c4ecff" stroke-width="1.6">
              <path fill="#95daf2" fill-opacity=".43" d="M0 0C-6-9-26 0-28-17C-30-33-11-38-3-27Q1-22-1-14Q-3-6 0 0Z"/>
              <path stroke="#f7ffff" stroke-width="3" d="M-22-19q1-6 7-7"/>
              <circle cx="-21" cy="-13" r="1.5" fill="white" stroke="none"/>
            </g>
          </g>
        </g>
      </g>
      <path class="twinkle" stroke="#f8d895" stroke-width="2.2" d="M53 25q1 8 8 8-7 1-8 8-1-7-8-8 7 0 8-8Zm24-8v7m-4-3h8M323 26v10m-5-5h10"/>
      <path class="snore" d="M136 37h9l-9 9h9m7-27h13l-13 13h13m9-23h15l-15 15h15" stroke="#f8e8bf" stroke-width="3"/>
    </svg>
  </div>
</template>

<style scoped>
.notebook-cats {
  flex:none; position:relative; width:clamp(13.75rem,21vw,20rem);
  max-width:48%; align-self:center; user-select:none;
}
svg { display:block; width:100%; stroke:#392e2b; stroke-width:2.8; }
.pencils { position:absolute; width:0; height:0; }
.day,.night {
  transform-origin:50% 88%;
  transition:opacity .34s ease, transform .5s cubic-bezier(.2,.78,.26,1), visibility 0s;
}
.day {
  display:block; width:100%; padding:2px 0 0; border:0; border-radius:20px; font:inherit;
  background:none; cursor:pointer; touch-action:manipulation;
}
.day svg { overflow:visible; }
.play-hint {
  display:block; margin-top:.18rem; color:var(--color-muted);
  font-size:clamp(.75rem,1vw,.875rem); line-height:1.5; letter-spacing:.04em;
  text-align:center; white-space:nowrap; transition:color .2s, opacity .2s;
}
.day:is(:hover,:focus-visible) .play-hint { color:var(--color-accent); }
.tussling .play-hint { opacity:0; }
.night { position:absolute; inset:0; height:100%; }
.banter {
  display:block; position:relative; width:fit-content; max-width:100%; margin:0 auto 3px;
  padding:.28em .84em; border:1.5px solid #684334; border-radius:1.3em 1em 1.4em 1em;
  background:#fff6db; color:#5a3028; box-shadow:0 2px #92573029;
  font:700 clamp(.72rem,min(1vw,1.8vh),.92rem)/1.35 ui-rounded,"PingFang SC","Microsoft YaHei",sans-serif;
  transform:rotate(-1deg); transform-origin:30% 100%;
  transition:transform .28s ease, opacity .2s;
}
.banter span { white-space:nowrap; }
.banter::after {
  content:""; position:absolute; bottom:-.4em; left:31%; width:.64em; height:.64em;
  border:solid #684334; border-width:0 1.5px 1.5px 0; background:inherit;
  transform:rotate(51deg) skew(14deg,14deg);
}
.tussling .banter { transform:translateY(5px) scale(.8); opacity:0; }
/* Put the speech bubble beside the cats on desktop. Both themes now reserve
   only the height of the illustration and its tap hint. */
@media(min-width:901px) {
  .notebook-cats { --cat-width:clamp(10rem,min(17vw,23vh),15rem); width:auto; max-width:none; }
  .day {
    display:grid; grid-template-columns:clamp(8rem,11vw,10rem) var(--cat-width);
    column-gap:.65rem; align-items:center;
  }
  .banter { align-self:start; margin:.55rem 0 0 auto; }
  .banter::after { left:auto; right:1.2em; transform:skewX(42deg) rotate(45deg); }
  .play-hint { grid-column:2; }
  .night { left:auto; width:var(--cat-width); }
}
@media(max-width:520px) { .banter { padding-inline:.48em; } }
:root:not([data-theme=dark]) .night,:root[data-theme=dark] .day {
  opacity:0; visibility:hidden; pointer-events:none; transform:scale(.9) translateY(4px);
  transition-delay:0s,0s,.36s;
}
:root:not([data-theme=dark]) .night *,:root[data-theme=dark] .day :deep(*) { animation-play-state:paused; }
:root[data-theme=dark] .day .scuffle { animation:none; }

.notebook-cats :deep(.ginger) {
  --coat:var(--ginger); --stripes:#d8762f; --bib:#fff8e7;
  --delay:0s; --breath:3.8s;
}
.notebook-cats :deep(.tabby) {
  --coat:var(--tabby); --stripes:#6d605e; --bib:#fff8e7;
  --delay:-1.45s; --breath:4.6s;
}
.day:is(:hover,:focus-visible) { --spark:#ff9554; --crackle:.55s; }

/* The pounce, dust and landing share one timeline. */
.day { --play-time:2.2s; }
.duel,.scuffle { transform-origin:180px 117px; }
.tussling .duel { animation:pounce var(--play-time) ease-in-out both; }
.scuffle { animation:dust var(--play-time) ease-out both; }
.whirl { transform-origin:144px 75px; animation:tumble .36s ease-in-out infinite; }
.dust-lines { transform-origin:144px 62px; animation:impact .42s ease-in-out infinite alternate; }
.flail { transform-origin:102px 68px; animation:scramble .28s ease-in-out var(--delay) infinite alternate; }
.flecks { transform-origin:60px 70px; animation:puff .56s ease-out var(--delay) infinite; }
@keyframes pounce {
  0%,100% { transform:none; }
  6% { transform:translateY(8px) scale(1.02,.86); }
  12% { transform:translateY(-7px) scale(.9,1.03); opacity:1; }
  19%,76% { transform:scale(.6,.5); opacity:0; }
  88% { transform:translateY(-4px) scale(1.02); opacity:1; }
  94% { transform:translateY(4px) scale(1,.95); }
}
@keyframes dust {
  0%,10%,96%,100% { transform:scale(.4); opacity:0; }
  19%,75% { transform:scale(1); opacity:1; }
  81% { transform:translateY(-4px) scale(1.04); opacity:.95; }
  92% { transform:translateY(-8px) scale(1.05); opacity:0; }
}
@keyframes tumble {
  0%,100% { transform:translateX(-6px) rotate(-5deg); }
  33% { transform:translate(6px,-4px) rotate(4deg); }
  66% { transform:translate(1px,3px) rotate(-2deg); }
}
@keyframes scramble { from { transform:rotate(-14deg) scale(.75); } to { transform:rotate(7deg); } }
@keyframes impact {
  0% { transform:translate(-12px,2px) rotate(-28deg) scale(.94); }
  43% { transform:scale(.42); opacity:.35; }
  70% { transform:translateX(9px) rotate(20deg) scale(1.04); opacity:1; }
  100% { transform:translateX(15px) rotate(32deg) scale(.86); }
}
@keyframes puff {
  0% { transform:translateX(26px) scale(.25); opacity:0; }
  35% { opacity:1; }
  100% { transform:translateX(-9px) scale(1.12) rotate(18deg); opacity:0; }
}
.breathing { transform-origin:50% 135px; animation:breathe var(--breath) ease-in-out var(--delay) infinite; }
.bubble { animation:inflate var(--breath) ease-in-out var(--delay) infinite; }
.tucked-tail { transform-origin:318px 94px; animation:curl 6s ease-in-out var(--delay) infinite; }
.snore { animation:float 3.8s ease-in-out infinite; }
.twinkle { animation:glow 3s ease-in-out var(--delay) infinite; }
@keyframes breathe { 0%,100% { transform:scaleY(.98); } 46% { transform:scaleY(1.055); } }
@keyframes inflate {
  0%,100% { transform:scale(.38) rotate(-12deg); opacity:.65; }
  46% { transform:translateY(-1px) scale(.95); opacity:1; }
}
@keyframes curl { 0%,73%,100% { transform:none; } 87% { transform:rotate(-4deg); } }
@keyframes float { 0%,100% { opacity:.2; transform:translateY(6px); } 55% { opacity:1; transform:translateY(-4px); } }
@keyframes glow { 0%,100% { opacity:.2; } 50% { opacity:1; } }
@media (prefers-reduced-motion:reduce) {
  .notebook-cats :deep(*) { animation:none !important; transition:none !important; }
  .day.tussling .duel { visibility:hidden; }
  .day.tussling .scuffle { animation:still 1s !important; }
  :root[data-theme=dark] .day.tussling .scuffle { animation:none !important; }
  @keyframes still { from,to { opacity:1; } }
}
</style>
