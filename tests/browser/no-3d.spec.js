import {expect, test} from '@playwright/test'

test('a browser with no 3D gets the still, with nothing in the console', async ({page}) => {
  const said = [], asked = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) said.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', e => said.push(`page error: ${e.message}`))
  page.on('request', r => asked.push(new URL(r.url()).pathname))
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.createElement('canvas').getContext('webgl2')), 'this browser has no WebGL 2').toBeNull()
  await expect(page.locator('#still img')).toBeVisible()
  await expect(page.locator('#scene')).not.toHaveClass(/on/)
  for (const id of ['#play', '#pause', '#seat', '#lines']) await expect(page.locator(id)).toBeHidden()
  await expect(page.locator('#download')).toHaveAttribute('href', '/download')
  expect(asked.filter(path => /\/assets\/main-.*\.js$/.test(path) || path.startsWith('/models/'))).toEqual([])
  expect(said).toEqual([])
})
