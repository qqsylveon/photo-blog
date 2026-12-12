// @vitest-environment happy-dom
import {beforeEach,expect,it,vi} from 'vitest'
import {createAmbientRenderer} from '../../app/utils/ambient-renderer'
const scenes=vi.hoisted(()=>({pond:{resize:vi.fn(),reset:vi.fn(),interact:vi.fn(),draw:vi.fn()},night:{draw:vi.fn(),reset:vi.fn(),interact:vi.fn(()=>true)}}))
vi.mock('../../app/utils/ambient-pond',()=>({createPondScene:()=>scenes.pond}))
vi.mock('../../app/utils/ambient-night',()=>({createNightScene:()=>scenes.night}))
beforeEach(()=>vi.clearAllMocks())
function renderer(){return createAmbientRenderer({getContext:()=>({clearRect:vi.fn(),setTransform:vi.fn()}),getBoundingClientRect:()=>({width:1440,height:900,left:0,top:0})} as unknown as HTMLCanvasElement)}

it('unfolds from the first rendered frame instead of the page clock and preserves progress on resize',()=>{
  const scene=renderer()
  scene.draw(50000)
  expect(scenes.pond.draw).toHaveBeenLastCalledWith(50000,0)
  scene.draw(50900)
  expect(scenes.pond.draw).toHaveBeenLastCalledWith(50900,900)
  scene.resize();scene.draw(51800)
  expect(scenes.pond.draw).toHaveBeenLastCalledWith(51800,1800)
})
it('keeps the scene clock and bitmap on resume, but restarts arrival on an actual theme change',()=>{
  const scene=renderer()
  scene.draw(100);scene.setTheme('pond');scene.draw(600)
  expect(scenes.pond.draw).toHaveBeenLastCalledWith(600,500)
  scene.setTheme('night');scene.draw(1000)
  expect(scenes.night.draw).toHaveBeenLastCalledWith(1000,1440,900,0)
  scene.resize();scene.setTheme('night');scene.draw(5000)
  expect(scenes.pond.resize).toHaveBeenCalledOnce()
  expect(scenes.night.draw).toHaveBeenLastCalledWith(5000,1440,900,4000)
  scene.setTheme('pond');scene.draw(5100)
  expect(scenes.pond.draw).toHaveBeenLastCalledWith(5100,0)
})

it('routes in-bounds pointer samples and clicks to the night sky and resets it only on theme change',()=>{
  const scene=createAmbientRenderer({getContext:()=>({clearRect:vi.fn(),setTransform:vi.fn()}),getBoundingClientRect:()=>({width:640,height:480,left:20,top:15})} as unknown as HTMLCanvasElement)
  scene.setTheme('night')
  scenes.night.reset.mockClear()
  expect(scene.interact(50,60,100)).toBe(true)
  expect(scene.interact(10,60,105)).toBe(false)
  expect(scene.interact(10,60,110,true)).toBe(false)
  expect(scene.interact(50,60,NaN)).toBe(false)
  expect(scene.interact(50,60,120,true)).toBe(true)
  expect(scenes.night.interact.mock.calls).toEqual([[30,45,100,false],[30,45,120,true]])
  expect(scenes.pond.interact).not.toHaveBeenCalled()
  scene.setTheme('night')
  expect(scenes.night.reset).not.toHaveBeenCalled()
  scene.setTheme('pond')
  expect(scenes.night.reset).toHaveBeenCalledOnce()
  scene.interact(50,60,200)
  expect(scenes.pond.interact).toHaveBeenCalledExactlyOnceWith(30,45,200,false)
})
