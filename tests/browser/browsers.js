// What differs between the browsers that the tests run in, in one place.

/**
 * Console lines that come from Firefox and the 3D library, and that the page cannot stop:
 * - a warning for each part of a texture that is drawn into before it has been filled. The library's set-up of the
 *   reflections does that 36 times, once, at the start;
 * - one warning that a graphics card can ignore the soft filter of a shadow texture, which is the library's kind of shadow.
 * Firefox prints 32 warnings for a 3D context and then no more. The `firefox` test project raises that limit, so that a
 * warning from the page's own drawing still reaches the tests.
 */
const FIREFOX_AND_THE_LIBRARY = [/Tex image TEXTURE_CUBE_MAP_\w+ level \d+ is incurring lazy initialization/, /Depth texture comparison requests .* Filtering, but behavior is implementation-defined/]

/**
 * Is this console line the page's own?
 * @param {string} line
 * @param {string} browserName Playwright's name for the browser
 */
export const ours = (line, browserName) => !(browserName === 'firefox' && FIREFOX_AND_THE_LIBRARY.some(pattern => pattern.test(line)))

/** Playwright's name for the browser of a page. */
export const browserOf = page => page.context().browser()?.browserType().name() ?? ''

/**
 * The key that moves the focus to the next control of any kind. Safari keeps Tab for text fields and for elements with
 * a tab index of their own (the lines have one), and goes to every button and link with Option+Tab. A visitor can change
 * that in Safari's settings.
 * @param {string} browserName Playwright's name for the browser
 */
export const nextControl = browserName => browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
