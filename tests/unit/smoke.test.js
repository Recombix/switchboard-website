import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'

it('the page has one h1 with the headline and a plain download link', () => {
  const html = readFileSync('index.html', 'utf8')
  expect(html.match(/<h1/g)).toHaveLength(1)
  expect(html).toContain('Every agent on its own line.')
  expect(html).toMatch(/<a class="dl" id="download" href="\/download">/)
})
