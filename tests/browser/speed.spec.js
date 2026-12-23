import {expect, test} from '@playwright/test'

test('the live scene holds 60 frames a second on a sharp screen, at full quality', async ({page}) => {
  await page.goto('/')
  await page.waitForFunction(() => window.__exchange && document.getElementById('scene').classList.contains('on'), null, {timeout: 10000})
  await page.waitForTimeout(2000)                                       // the first frames make the programs
  for (const near of [false, true]) {
    if (near) { await page.click('#seat'); await page.waitForTimeout(1500) }
    const got = await page.evaluate(() => new Promise(done => {
      const times = []; let last = 0
      const frame = now => {
        if (last) times.push(now - last)
        last = now
        if (times.reduce((a, x) => a + x, 0) < 3000) return requestAnimationFrame(frame)
        const stage = window.__exchange.stage, canvas = stage.renderer.domElement, sorted = [...times].sort((a, b) => a - b)
        done({fps: 1000 * times.length / times.reduce((a, x) => a + x, 0), slowest: sorted[Math.floor(sorted.length * .99)], quality: stage.quality, pixels: [canvas.width, canvas.height]})
      }
      requestAnimationFrame(frame)
    }))
    console.log(`${near ? 'near' : 'wide'}: ${got.fps.toFixed(1)} frames a second at ${got.pixels.join(' x ')}; 99 of 100 frames take ${got.slowest.toFixed(1)} ms or less`)
    expect(got.pixels).toEqual([3456, 2234])
    expect(got.fps).toBeGreaterThanOrEqual(60)
    expect(got.quality, 'the stage has not lowered the quality').toBe(0)
  }
})
