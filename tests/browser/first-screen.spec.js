import {expect, test} from '@playwright/test'

/** Opens the page and collects what the console says. */
async function open(page, path = '/') {
  const said = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) said.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', e => said.push(`page error: ${e.message}`))
  await page.goto(path)
  return said
}
const live = page => page.waitForFunction(() => window.__exchange && document.getElementById('scene').classList.contains('on'), null, {timeout: 10000})

test('the live scene starts, with no error or warning in the console', async ({page}) => {
  const said = await open(page)
  await live(page)
  await expect(page.locator('#scene')).toBeVisible()
  const first = await page.evaluate(() => ({triangles: window.__exchange.stage.triangles, plugged: window.__exchange.plugged, gpu: (() => { const gl = window.__exchange.stage.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown' })()}))
  console.log('graphics:', first.gpu, '| triangles in a frame:', first.triangles)
  expect(first.triangles).toBeGreaterThan(100000)
  await page.waitForTimeout(4000)
  expect(await page.evaluate(() => window.__exchange.plugged), 'the robot plugs cords in without the visitor').toBeGreaterThan(first.plugged)
  await expect(page.locator('#pause')).toBeVisible()
  await expect(page.locator('#seat')).toBeVisible()
  expect(said.filter(line => !line.includes('/stills/'))).toEqual([])           // the stills come in a later commit
})
