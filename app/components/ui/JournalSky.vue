<template>
  <span class="journal-sky" aria-hidden="true">
    <svg class="journal-sky__sun" viewBox="0 0 92 53" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="m46 2 .3 5m12-2-2.5 4.6M67 14l-4.3 2.7m8.8 9.3-5.8.4m1.3 12.3-4.4-2.8M58 48l-2.4-4.6M46 51l-.3-5m-12 1.6 2.5-4.4M25 39l4.5-2.8M20.6 27l5.5-.3M25 14l4.2 2.5M34 5.5l2.4 4.6" stroke="#db8b39" stroke-width="3.1"/>
      <path d="M46 12C65 11 65.6 41 46.4 41 26.6 42 26.7 12.5 46 12Z" fill="#ffda75" stroke="#c97e35" stroke-width="2.2"/>
      <path d="M36 24q1.6-6 8-7" stroke="#fff7c1" stroke-width="3"/>
      <path d="M40 26v1m12-1v1m-9 4q3 3.6 6 0" stroke="#88512e" stroke-width="2.2"/>
      <path d="M36 30h2m16 0h2" stroke="#f49769" stroke-width="2.8"/>
      <path d="M11 16q.8 6.5 6 7-5.4 1-6 7-.8-6-6-7 5.4-.7 6-7Z" fill="#ffe398" stroke="#d69b58" stroke-width="1.5"/>
      <path d="M81 24v9m-4.5-4.5h9" stroke="#e59772" stroke-width="2.5"/>
      <circle cx="15" cy="37" r="2.1" fill="#e69678"/>
      <circle cx="76" cy="14" r="2" fill="#e7b251"/>
    </svg>
    <svg class="journal-sky__moon" viewBox="0 0 92 53" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="46" cy="26" r="25" fill="#f9c87b" opacity=".07"/>
      <path d="M48 4A21 21 0 1 0 66 36C48 39 36 21 48 4Z" fill="#ffe2a0" stroke="#dca268" stroke-width="1.8"/>
      <path d="M30 25q1 10 11 14" stroke="#fffbdf" stroke-width="2.6"/>
      <path d="M60 6Q61 16 69 17Q61 18 60 28Q59 18 51 17Q59 16 60 6Z" fill="#fff4cb" stroke="#dca268" stroke-width="1.3"/>
      <path d="M15 22q.6 6 6 7-5.4.7-6 7-.7-6.3-6-7 5.3-1 6-7Z" fill="#f6c1af"/>
      <path d="M77 22v8m-4-4h8" stroke="#f5d79c" stroke-width="2.2"/>
      <circle cx="25" cy="10" r="2.1" fill="#ffe5bb"/>
      <circle cx="72" cy="11" r="1.3" fill="#fff"/>
      <circle cx="69" cy="41" r="1.8" fill="#bbdcd6"/>
    </svg>
  </span>
</template>

<style>
.journal-sky {
  display:inline-grid; flex:none; width:3.65rem; aspect-ratio:92 / 53;
  place-items:center; pointer-events:none;
}
.journal-sky > svg {
  grid-area:1/1; width:100%; height:100%; transform-origin:50% 65%;
  transition:opacity .42s ease, transform .6s cubic-bezier(.22,.73,.22,1);
}
.journal-sky__moon { opacity:0; transform:translateY(.2rem) scale(.68) rotate(-32deg); }
:root[data-theme=dark] .journal-sky__sun { opacity:0; transform:translateY(.16rem) scale(.72) rotate(23deg); }
:root[data-theme=dark] .journal-sky__moon { opacity:1; transform:none; }
@media(prefers-reduced-motion:reduce) { .journal-sky > svg { transition:none; } }
</style>
