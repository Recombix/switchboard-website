/**
 * Builds the SVG sprite from the Font Awesome Pro kit.
 *
 * The site is static files — no runtime Font Awesome, no CDN, no JS icon
 * rendering. This reads the icon definitions from npm and writes an inline
 * <svg><symbol> sprite into index.html between the icons:start/icons:end
 * markers, plus a standalone assets/icons.svg for reference.
 *
 * The sprite is inlined rather than referenced as an external file because
 * cross-document <use href="file.svg#id"> loses currentColor inheritance and
 * can't be styled from the host document — which would break both the accent
 * colour and the duotone secondary-layer opacity.
 *
 * Regenerate with `npm run icons` after changing the ICONS list below.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import * as duotone from '@awesome.me/kit-788a8ece2c/icons/duotone/solid'
import * as brands from '@fortawesome/free-brands-svg-icons'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** id → icon definition. The id is what index.html references as `#i-<id>`. */
const ICONS = {
  // Workflow stage markers, in page order.
  'file-code': duotone.faFileCode,
  'code-branch': duotone.faCodeBranch,
  'gauge-high': duotone.faGaugeHigh,
  'code-compare': duotone.faCodeCompare,
  'code-pull-request': duotone.faCodePullRequest,
  // Functional affordances.
  copy: duotone.faCopy,
  check: duotone.faCheck,
  'arrow-out': duotone.faArrowUpRightFromSquare,
  terminal: duotone.faTerminal,
  // Brand marks.
  github: brands.faGithub,
  apple: brands.faApple,
}

function symbolFor(id, def) {
  if (!def) throw new Error(`Icon "${id}" not found — check the import and the icon name.`)
  const [width, height, , , path] = def.icon
  const paths = Array.isArray(path)
    ? [
        `<path class="fa-secondary" fill="currentColor" d="${path[0]}"/>`,
        `<path class="fa-primary" fill="currentColor" d="${path[1]}"/>`,
      ]
    : [`<path class="fa-primary" fill="currentColor" d="${path}"/>`]
  return `<symbol id="i-${id}" viewBox="0 0 ${width} ${height}">${paths.join('')}</symbol>`
}

const symbols = Object.entries(ICONS).map(([id, def]) => symbolFor(id, def))
const sprite =
  `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" class="sprite">` +
  symbols.join('') +
  `</svg>`

await writeFile(join(root, 'assets', 'icons.svg'), sprite + '\n')

const indexPath = join(root, 'index.html')
const html = await readFile(indexPath, 'utf8')
const start = '<!-- icons:start -->'
const end = '<!-- icons:end -->'
const from = html.indexOf(start)
const to = html.indexOf(end)
if (from === -1 || to === -1) {
  throw new Error(`index.html is missing the ${start} / ${end} markers.`)
}
const next = html.slice(0, from + start.length) + '\n' + sprite + '\n' + html.slice(to)
await writeFile(indexPath, next)

console.log(`Wrote ${symbols.length} icons (${(sprite.length / 1024).toFixed(1)} KB) to assets/icons.svg and index.html`)
