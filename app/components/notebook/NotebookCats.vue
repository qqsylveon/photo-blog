<script setup lang="ts">
import { onDeactivated, ref } from 'vue'
import CatFace from './CatFace.vue'

const tussling = ref(false)
const cats = [
  { coat: 'ginger', pose: 'translate(0 0)', head: 'translate(141 69) rotate(12)' },
  { coat: 'tabby', pose: 'translate(288 0) scale(-1 1)', head: 'translate(141 63) rotate(7)' }
]
function settle() { tussling.value = false }
onDeactivated(settle)
</script>

<template>
  <div class="notebook-cats">
    <button class="day" :class="{ tussling }" type="button" aria-label="逗逗橘猫和狸花猫，看它们打闹"
      title="点一点，看它俩打闹" @click="tussling = true">
      <span class="banter"><span>老吴~~哦~</span><wbr><span>内个内个内个~~</span></span>
      <svg viewBox="-36 0 360 132" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <ellipse cx="144" cy="120" rx="156" ry="9" fill="#294b43" opacity=".12" stroke="none"/>
        <g class="duel">
          <g v-for="cat in cats" :key="cat.coat" :class="cat.coat" :transform="cat.pose + ' translate(-36 0)'">
            <g v-if="cat.coat === 'ginger'" class="tail">
              <path fill="var(--coat)" d="M51 77Q24 73 17 50L12 53L13 44L8 45Q-1 17 17 10C31 4 36 17 26 22Q20 26 24 34L28 30L29 40L33 36Q36 53 54 58Z"/>
              <path stroke="var(--stripes)" stroke-width="5" d="M8 27l12-2M12 38l10-3M23 54l9-8"/>
              <path stroke="var(--bib)" stroke-width="4" d="M16 17q4-4 9-2"/>
            </g>
            <g v-else class="tail">
              <path fill="var(--coat)" d="M50 74Q36 82 28 72L25 77L22 68L18 72L14 64L10 67C-4 41 12 30 21 43Q30 57 52 51Z"/>
              <path stroke="var(--stripes)" stroke-width="5" d="M9 55l12-6M18 63l9-9M29 69l7-12"/>
            </g>
            <!-- Far legs meet the ground behind the near paws and stay in body shadow. -->
            <g class="far-legs" fill="var(--shade)" stroke-width="2">
              <path v-if="cat.coat === 'ginger'" d="M55 63Q50 73 66 86L57 99Q53 108 59 114Q62 117 74 116C81 116 80 108 71 107L72 102L88 80L79 63Z
                M96 68Q92 82 101 93L103 110Q102 117 115 116Q127 117 123 111Q121 108 116 107L116 93L122 72Z"/>
              <path v-else d="M61 68Q56 81 70 89L62 102Q61 110 67 115H82C88 115 86 108 78 107L76 102Q86 91 87 73Z
                M103 65Q107 80 102 89L94 107Q89 117 104 116C117 117 118 109 108 107L119 85L127 66Z"/>
            </g>
            <g class="hackles">
              <path fill="var(--coat)" :d="cat.coat === 'ginger'
                ? 'M39 79Q31 58 49 40L43 36L55 34L51 27L65 28L62 18L76 23L79 14L88 21L96 15L100 24L109 22Q129 32 142 71L126 92Q98 71 66 84Z'
                : 'M41 83Q27 58 45 33L39 28L53 26L50 16L64 20L64 9L77 15L81 6L90 16L99 12L104 22L113 19L115 30Q140 43 135 72L119 86Q90 66 56 86Z'"/>
              <path fill="var(--stripes)" stroke="none" d="M49 43Q70 62 41 53ZM61 32Q77 65 73 30ZM79 24Q91 64 91 27ZM99 29Q103 59 110 35Z"/>
              <path class="tabby-mark" d="M45 63Q59 69 68 65M91 60l7 10M75 58l6 10" stroke="var(--stripes)" stroke-width="5"/>
            </g>
            <!-- The near hind legs fold back at the hock, with the toes turned forward. -->
            <g v-if="cat.coat === 'ginger'">
              <path fill="var(--coat)" d="M38 59Q32 75 48 86L31 98Q28 102 30 109L33 119Q34 124 46 124H52Q62 120 53 115L46 113L45 105L65 92Q84 78 65 63"/>
              <path fill="var(--coat)" d="M101 73Q105 85 119 92L132 116Q133 124 141 125H154C162 124 159 115 150 114L146 113L137 79"/>
              <path fill="var(--bib)" stroke="none" d="M33 113Q39 111 45 114L52 116Q61 122 50 123H40Q34 123 33 113Z
                M113 85L120 91L133 115Q134 124 142 124H154C161 122 157 116 149 115L145 114L138 97Z"/>
              <path d="M44 124q-1-4 2-6m5 6q0-3 2-5M146 124q-1-4 2-6m5 6q0-3 2-5" stroke-width="1.45"/>
              <path d="M39 72q6 5 11 4m-7 5 6 1" stroke="var(--stripes)" stroke-width="3.5"/>
            </g>
            <g v-else>
              <path fill="var(--coat)" d="M37 61Q35 77 48 89L35 102Q33 106 35 112L38 120Q39 125 55 124C64 124 61 115 52 114L50 107L68 92Q82 78 67 63"/>
              <path fill="var(--coat)" d="M102 71L117 88Q122 96 119 114Q117 123 127 124H139C148 124 146 116 135 114L139 90L145 76"/>
              <path fill="var(--bib)" stroke="none" d="M37 114Q43 111 51 115Q63 117 57 122L45 123Q39 123 37 114Z
                M120 113Q127 109 134 113L134 115Q148 118 140 123H126Q119 122 120 113Z"/>
              <path stroke="var(--stripes)" stroke-width="4" d="M42 79q7 4 15 1M46 85l8 1M42 99l8 3M122 99l8 3M122 105l5 2"/>
              <path d="M49 124q-1-4 2-6m5 6q0-3 2-5M132 124q-1-4 2-6m5 6q0-3 2-5" stroke-width="1.45"/>
            </g>
            <g :transform="cat.head"><g class="nudge"><CatFace :looking-down="cat.coat === 'tabby'"/></g></g>
            <path class="tension" stroke="var(--stripes)" stroke-width="2.8" d="M41 22l-7-4m14-3-5-8m13 4-1-6"/>
          </g>
          <path class="zap" d="M144 4L136 15L143 14L141 24L154 10L147 11L151 4Z" stroke="#a45335" stroke-width="1.8" fill="#ffca4e"/>
        </g>
        <g v-if="tussling" class="scuffle" @animationend.self="settle" @animationcancel.self="settle">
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
      </svg>
    </button>

    <svg class="night" viewBox="0 0 360 150" fill="none" role="img" aria-label="橘猫伸着爪，狸花猫枕在它身边睡觉，吹着呼噜泡"
      stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="180" cy="133" rx="156" ry="9" fill="#080e17" opacity=".35" stroke="none"/>
      <g class="tabby">
        <g class="breathing">
          <path fill="var(--coat)" d="M168 108C170 24 302 15 325 70C352 135 262 137 208 126Z"/>
          <path fill="var(--stripes)" stroke="none" d="M234 44Q251 88 251 40ZM265 39Q284 84 285 42ZM293 45Q313 93 310 54ZM324 72Q303 85 331 82Z"/>
          <path fill="var(--bib)" d="M173 104Q202 63 239 93L255 124Q194 138 166 125Z"/>
          <g transform="translate(214 81) rotate(-17) scale(-1 1)"><CatFace asleep/></g>
        </g>
        <path fill="var(--bib)" d="M177 119C182 103 205 107 221 113Q244 102 258 121L239 130L177 126Z"/>
        <path d="M198 120q2-7 7-8m5 11 3-7m5 8 3-6" stroke-width="1.6"/>
        <g class="tucked-tail">
          <path fill="var(--coat)" d="M330 83C342 133 277 144 220 131Q208 128 215 118Q218 112 240 114C297 119 280 94 301 84"/>
          <path fill="var(--stripes)" stroke="none" d="M236 115Q226 125 233 132L243 133Q239 124 246 116ZM257 116Q250 127 261 134L272 133Q263 125 268 115ZM282 111Q278 121 295 129L304 126Q290 119 292 105ZM296 98Q301 112 322 114L326 106Q304 103 301 90Z"/>
        </g>
      </g>
      <g class="ginger">
        <g class="breathing">
          <path fill="var(--coat)" d="M30 113C11 66 81 35 145 80Q193 113 159 134C96 134 40 141 30 113Z"/>
          <path fill="var(--stripes)" stroke="none" d="M44 72Q67 96 55 66L64 63Q68 97 36 80ZM78 60Q82 92 94 61ZM29 90Q61 86 28 99Z"/>
          <path fill="var(--bib)" d="M76 119Q117 74 153 104L176 129Q149 141 85 132Z"/>
          <g transform="translate(146 98) rotate(10)"><CatFace asleep/></g>
        </g>
        <path fill="var(--bib)" d="M121 118Q131 133 188 122C210 117 216 136 199 139L118 137Q111 127 121 118Z"/>
        <path d="M193 139q-2-5 1-8m6 7q-1-5 1-7" stroke-width="1.8"/>
        <path fill="var(--coat)" d="M41 123C12 126 2 99 23 87Q37 79 48 94Q51 103 40 103Q27 100 31 108C44 120 91 99 115 116Q137 135 110 137Q46 127 41 123Z"/>
        <path fill="var(--stripes)" stroke="none" d="M22 90Q23 98 34 103L39 102Q32 93 34 86ZM55 112Q63 118 60 127L71 129Q74 117 66 112ZM84 111Q92 121 88 132L99 134Q105 123 96 112Z"/>
      </g>
      <g v-for="cat in cats" :key="cat.coat" :class="cat.coat" :transform="cat.coat === 'ginger' ? 'translate(141 113) rotate(-35)' : 'translate(224 96) scale(-1 1) rotate(-52)'">
        <g class="bubble" stroke="#c4ecff" stroke-width="1.5">
          <path fill="#95daf2" fill-opacity=".48" d="M0 0C-6-9-26 0-28-17C-30-33-11-38-3-27Q1-22-1-14Q-3-6 0 0Z"/>
          <path stroke="#f7ffff" stroke-width="3" d="M-22-19q1-6 7-7"/>
          <circle cx="-21" cy="-13" r="1.5" fill="white" stroke="none"/>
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
@media(max-height:760px) and (min-width:901px) { .notebook-cats { width:13rem; } }
svg { display:block; width:100%; stroke:#4a342e; stroke-width:2.45; }
.day,.night {
  transform-origin:50% 88%;
  transition:opacity .34s ease, transform .5s cubic-bezier(.2,.78,.26,1), visibility 0s;
}
.day {
  display:block; width:100%; padding:2px 0 0; border:0; border-radius:20px; font:inherit;
  background:none; cursor:pointer; touch-action:manipulation;
}
.night { position:absolute; inset:0; height:100%; stroke:#392f37; }
.banter {
  display:block; position:relative; width:fit-content; max-width:100%; margin:0 auto 8px;
  padding:.28em .84em; border:1.5px solid #684334; border-radius:1.3em 1em 1.4em 1em;
  background:#fff6db; color:#5a3028; box-shadow:0 2px #92573029;
  font:700 clamp(.72rem,1vw,.92rem)/1.35 ui-rounded,"PingFang SC","Microsoft YaHei",sans-serif;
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
@media(max-width:420px) { .banter { padding-inline:.48em; } }
:root:not([data-theme=dark]) .night,:root[data-theme=dark] .day {
  opacity:0; visibility:hidden; pointer-events:none; transform:scale(.9) translateY(4px);
  transition-delay:0s,0s,.36s;
}
:root:not([data-theme=dark]) .night *,:root[data-theme=dark] .day :deep(*) { animation-play-state:paused; }
:root[data-theme=dark] .day .scuffle { animation:none; }

.ginger {
  --coat:#ffb65f; --stripes:#d67332; --shade:#cb753a; --bib:#fff0d2;
  --delay:0s; --breath:3.8s;
}
.ginger :deep(.tabby-mark) { display:none; }
.tabby {
  --coat:#ab9e92; --stripes:#61545a; --shade:#847575; --bib:#f9e2c9;
  --delay:-1.45s; --breath:4.6s;
}
.tail { transform-origin:44px 65px; animation:flick 3.4s ease-in-out var(--delay) infinite; }
.hackles { transform-origin:83px 81px; animation:bristle 1.85s ease-in-out var(--delay) infinite; }
.nudge { transform-origin:36px -9px; animation:nudge 2.8s ease-in-out var(--delay) infinite; }
.tension { animation:tension 2.6s ease-in-out var(--delay) infinite; }
.zap { transform-origin:144px 14px; animation:crackle 1.4s ease-in-out infinite; }
.day:is(:hover,:focus-visible) .zap { fill:#ff9554; animation-duration:.55s; }

@keyframes flick {
  0%,55%,100% { transform:rotate(0); }
  63%,80% { transform:rotate(12deg); }
  71%,89% { transform:rotate(-2deg); }
}
@keyframes bristle { 0%,100% { transform:scaleY(.97); } 50% { transform:scaleY(1.035); } }
@keyframes nudge {
  0%,35%,100% { transform:rotate(-1deg); }
  42%,54% { transform:rotate(2deg) translateX(1px); }
  48% { transform:rotate(1deg) translateY(-1px); }
}
@keyframes tension { 0%,15%,65%,100% { opacity:.1; } 25%,55% { opacity:1; transform:translateY(-2px); } }
@keyframes crackle {
  0%,100% { transform:scale(.8) rotate(-8deg); }
  45%,58% { transform:scale(1.12) rotate(6deg); }
}

/* The pounce, dust and landing share one timeline. */
.day { --play-time:2.2s; }
.duel,.scuffle,.whirl { transform-origin:144px 75px; }
.tussling .duel { animation:pounce var(--play-time) ease-in-out both; }
.scuffle { animation:dust var(--play-time) ease-out both; }
.whirl { animation:tumble .36s ease-in-out infinite; }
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
.breathing { transform-origin:50% 128px; animation:breathe var(--breath) ease-in-out var(--delay) infinite; }
.bubble { animation:inflate var(--breath) ease-in-out var(--delay) infinite; }
.tucked-tail { transform-origin:318px 94px; animation:curl 6s ease-in-out var(--delay) infinite; }
.snore { animation:float 3.8s ease-in-out infinite; }
.twinkle { animation:glow 3s ease-in-out var(--delay) infinite; }
@keyframes breathe { 0%,100% { transform:scaleY(.98); } 46% { transform:scaleY(1.055); } }
@keyframes inflate {
  0%,100% { transform:scale(.38) rotate(-12deg); opacity:.65; }
  46% { transform:translateY(-1px) scale(1.07); opacity:1; }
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
