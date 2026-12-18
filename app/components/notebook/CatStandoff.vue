<script setup lang="ts">
import CatFace from './CatFace.vue'
</script>

<template>
  <g>
    <ellipse cx="180" cy="189" rx="149" ry="7" fill="#25463f" opacity=".11" stroke="none"/>

    <!-- The orange cat stands on tiptoe, its thick tail hanging behind the hock. -->
    <g class="ginger" fill="var(--coat)">
      <g fill="#d88a48" stroke-width="2.5">
        <path d="M61 95Q69 131 69 168L78 169Q77 150 84 97Z"/>
        <path d="M129 124Q139 149 144 181L155 181C146 155 159 151 165 116Z"/>
        <path fill="#f1d3ae" d="M67 166q5-3 10 0c7-6 13 4 6 8q-4 4-9 1l-6-3Zm76 13q7-2 12 0c6-9 14 0 6 6q0 8-9 5c-7 6-17 1-9-11Z"/>
      </g>
      <g class="tail">
        <path d="M36 64C17 70 4 88 5 110C5 135 27 148 62 150C82 152 85 135 65 129L53 122"/>
        <path fill="none" stroke="var(--stripes)" stroke-width="4.5" d="M16 87q7 2 10 7M11 102q8 0 12 4M11 116l11 1"/>
        <path fill="none" d="M26 69l-8-7m1 13-4-2m-2 10L5 79m5 10-4-1"/>
      </g>
      <path d="M31 68C24 32 63 13 96 20C129 25 147 44 157 81L142 124Q126 152 132 182L120 182C110 154 94 100 77 99C56 98 66 151 71 173L62 175Q51 146 42 99"/>
      <path class="bristles" fill="none" d="M30 52l-6-1m10-7-7-5m13-2-9-12m18 5-4-5m21-3-4-7m20 4L76 9m24 11 1-12m12 16 4-12m6 18 3-5m6 11 3-3m2 9 12-5m-6 14 6-2m-1 10 7-1"/>
      <path fill="none" d="M81 36l3 6m13-5-2 7m10-3-2 3"/>
      <path fill="#fff8e7" stroke="none" d="M118 108L163 115Q148 135 138 144Z"/>
      <path fill="#fff9e9" d="M61 172c-7 6-1 12 5 9c3 6 14 4 13-1q0-3-4-5q1-6-5-4m49 11-6-2c-5 1-4 10 1 10c1 6 8 6 10 2c5 6 14 1 12-5q-1-4-5-5"/>
      <g class="arch-head">
        <CatFace coat="ginger" transform="translate(138 98)" />
      </g>
    </g>

    <!-- The tabby bears its weight on the far forepaw. The near wrist curls forward. -->
    <g class="tabby" fill="var(--coat)">
      <g fill="#887976" stroke-width="2.5">
        <path d="M198 114Q201 130 209 141Q206 163 195 181L208 185Q222 153 226 139L227 109Z"/>
        <path d="M305 96L313 142Q313 158 300 174L312 175Q326 132 328 97Z"/>
        <path fill="#ebd8c3" d="M196 179C192 178 184 181 185 188Q185 194 192 193Q200 197 206 192L209 181M300 173C293 172 289 185 301 185Q309 186 313 175"/>
      </g>
      <g class="plume">
        <path d="M307 56C332 40 351 58 352 80Q356 98 348 124Q344 145 342 163C329 158 320 131 318 111L304 76Z"/>
        <path fill="var(--stripes)" stroke="none" d="M324 137Q333 141 344 134L341 161Q331 157 324 137Z"/>
        <path fill="none" stroke="var(--stripes)" stroke-width="5" d="M326 91q12 4 22-2m-22 14q9 5 20 0m-21 14q9 6 17 1"/>
        <path fill="none" d="M331 51l4-5m6 10 8-7m-2 14 7-4m-3 15 6-2m-5 19 5 1m-9 31 4 3"/>
      </g>
      <path d="M218 79C222 44 243 28 268 27C288 26 303 34 317 53C336 78 324 124 311 151Q305 169 298 181L284 181Q301 155 281 115Q277 106 269 111Q261 116 248 119L228 134Q207 126 202 116Z"/>
      <path class="raised-fur" fill="none" d="M222 63l-5-5m9-4-6-8m13-1-4-9m14 0-2-7m12 3 1-11m11 7 4-10m8 10 4-7m7 10 6-8m3 12 7-5m0 11 5-3m3 10 6-3"/>
      <path fill="none" stroke="var(--stripes)" stroke-width="5" d="M260 32q2 10 0 16m12-17q4 13 0 22m13-19q3 8 0 15M319 93l-12 4m11 7-10 4M308 143l-10 3m7 6-6 2"/>
      <path fill="var(--bib)" stroke="none" d="M207 117L238 100L229 132Q216 127 207 117Z"/>
      <path fill="var(--bib)" d="M285 179c-11-1-13 11-7 12q3 5 8 2q9 4 12-6l2-10"/>
      <g class="lifted-paw">
        <path d="M222 117Q222 125 235 133Q240 136 237 143L227 167L239 173C257 149 269 131 253 110"/>
        <path stroke="var(--stripes)" stroke-width="4.3" fill="none" d="M242 138l9 4m-12 4 8 4"/>
        <path fill="var(--bib)" d="M228 166C219 166 218 176 222 178Q225 183 230 180Q233 183 240 172"/>
      </g>
      <g class="tabby-head">
        <CatFace coat="tabby" transform="translate(218 96)" />
      </g>
    </g>
    <path class="zap" d="M181 46l-9 13h7l-4 12 15-17h-8l6-9Z" stroke="#a45335" stroke-width="2" fill="var(--spark, #ffca4e)"/>
  </g>
</template>

<style scoped>
.ginger { transform-origin:95px 189px; animation:arch 2.4s ease-in-out infinite; }
.bristles { transform-origin:84px 55px; animation:prickle 2.4s ease-in-out infinite; }
.tail { transform-origin:34px 68px; animation:flick 3s ease-in-out infinite; }
.arch-head,.tabby-head { transform-origin:180px 106px; }
.arch-head { animation:push 3.8s ease-in-out infinite; }
.tabby-head { animation:resist 3.8s ease-in-out infinite; }
.plume { transform-origin:317px 63px; animation:swish 3.6s ease-in-out infinite; }
.raised-fur { transform-origin:267px 72px; animation:prickle 2.9s ease-in-out -.9s infinite; }
.lifted-paw { transform-origin:244px 122px; animation:poise 3.8s ease-in-out infinite; }
.tabby { transform-origin:280px 187px; animation:breathe 2.9s ease-in-out -.9s infinite; }
.zap { transform-origin:180px 58px; animation:crackle var(--crackle, 1.4s) ease-in-out infinite; }

@keyframes arch { 0%,100% { transform:scaleY(.99); } 42%,55% { transform:scaleY(1.013); } }
@keyframes prickle {
  0%,28%,56%,100% { transform:none; }
  33%,44% { transform:scale(1.04,1.07); }
  38%,50% { transform:scale(1.02,1.03); }
}
@keyframes flick {
  0%,46%,84%,100% { transform:none; }
  55%,72% { transform:rotate(4deg); }
  62% { transform:rotate(-2deg); }
}
@keyframes push {
  0%,25%,63%,100% { transform:none; }
  32%,47% { transform:translateX(2px) rotate(3deg); }
  77%,87% { transform:translateX(-1px) rotate(-1.5deg); }
}
@keyframes resist {
  0%,25%,63%,100% { transform:none; }
  33%,48% { transform:translateX(2px) rotate(2deg); }
  76%,86% { transform:translateX(-1px) rotate(-3deg); }
}
@keyframes swish {
  0%,37%,80%,100% { transform:none; }
  46%,64% { transform:rotate(-3deg); }
  54%,71% { transform:rotate(2deg); }
}
@keyframes poise {
  0%,20%,63%,100% { transform:none; }
  31%,49% { transform:rotate(5deg); }
  74%,85% { transform:rotate(-3deg); }
}
@keyframes breathe { 0%,100% { transform:scaleY(1.01); } 50% { transform:scaleY(.99); } }
@keyframes crackle {
  0%,100% { transform:scale(.8) rotate(-8deg); }
  45%,58% { transform:scale(1.12) rotate(6deg); }
}
</style>
