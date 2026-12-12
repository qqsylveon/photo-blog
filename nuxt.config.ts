import { createRequire } from 'node:module'
import { homeEntryBootstrap } from './app/utils/home-entry'
import { ambientPreferenceBootstrap } from './app/utils/ambient-preference'

const require = createRequire(import.meta.url)

export default defineNuxtConfig({
  buildDir: process.env.JOURNAL_BUILD_DIR || '.nuxt',
  devServer: { host: '127.0.0.1' },
  compatibilityDate: '2026-10-25',
  css: ['~/assets/css/main.css', '~/assets/css/admin.css', '~/assets/css/notebook.css', '~/assets/css/workspace-ui.css', '~/assets/css/journal.css'],
  devtools: { enabled: false },
  runtimeConfig: { public: { icpNumber: '' } },
  // The worker loads the decoder at runtime. Trace its entry file when packaging Nitro.
  nitro: { externals: { traceInclude: [require.resolve('heic-decode')] } },
  routeRules: { '/stories/**': { redirect: '/gallery' }, '/admin/stories/**': { redirect: '/admin' } },
  vite: {
    cacheDir: process.env.JOURNAL_BUILD_DIR ? `${process.env.JOURNAL_BUILD_DIR}/vite-cache` : 'node_modules/.cache/vite',
    optimizeDeps: { include: ['lenis', 'gsap', 'gsap/ScrollTrigger'] }
  },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      link: [{ rel: 'icon', type: 'image/svg+xml', sizes: 'any', href: '/favicon.svg' }],
      script: [{ key: 'home-entry-bootstrap', innerHTML: homeEntryBootstrap }, { key: 'ambient-preference-bootstrap', innerHTML: ambientPreferenceBootstrap }, {
        key: 'theme-bootstrap',
        innerHTML: `(function(){var p='system';try{var s=localStorage.getItem('photo-journal-theme');if(s==='dark'||s==='light')p=s}catch(e){}var d=p;if(p==='system'){try{d=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){d='light'}}document.documentElement.dataset.theme=d;document.documentElement.dataset.themePreference=p})()`
      }]
    }
  },
  typescript: { typeCheck: true }
})
