import { describe, expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import Primer from '../../app/components/site/AmbientPrimer.vue'

describe('ambient primer SSR serialization', () => {
  it('bounds star coordinate precision so floating-point engine differences do not cause hydration errors', async () => {
    const html = await renderToString(createSSRApp(Primer, { ready: false, enabled: true }))
    const values = [...html.matchAll(/\b(?:cx|cy|r)="([0-9.]+)%?"/g)].map(match => match[1]!)
    expect(values.length).toBeGreaterThan(100)
    for (const value of values) expect(value.split('.')[1]?.length || 0).toBeLessThanOrEqual(4)
  })
})
