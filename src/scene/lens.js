// What a camera adds to a picture: less light toward the corners, and fine grain.
// Both go into the 3D library's last pass, which already turns the scene's light into the colours of the screen.

/** How much of a simple lens's loss of light toward the corners the picture has, from 0 (none) to 1. */
export const FALLOFF = .5
/** How strong the grain is, as a part of the full range of a colour. */
export const GRAIN = .03

/**
 * @param outputPass the library's OutputPass
 * @param {{grain?: boolean}} [options] grain: off for a still, which must be the same on every run and small as a file
 * @returns {{aim(camera: import('three').PerspectiveCamera): void, tick(): void}}
 */
export function addLens(outputPass, {grain = true} = {}) {
  const material = outputPass.material, uniforms = outputPass.uniforms
  uniforms.lensField = {value: [1, 1]}; uniforms.lensFalloff = {value: FALLOFF}; uniforms.lensGrain = {value: grain ? GRAIN : 0}; uniforms.lensSeed = {value: [0, 0]}
  material.fragmentShader = material.fragmentShader
    .replace('varying vec2 vUv;', /* glsl */`varying vec2 vUv;
      uniform vec2 lensField; uniform float lensFalloff; uniform float lensGrain; uniform vec2 lensSeed;
      // a number from 0 to 1 for each pixel, with no pattern. It uses small numbers only, so that it is the same on every graphics card
      float lensHash( vec2 p ) {
        vec3 q = fract( vec3( p.xyx ) * .1031 );
        q += dot( q, q.yzx + 33.33 );
        return fract( ( q.x + q.y ) * q.z );
      }`)
    // a lens gives a point at an angle a from its axis cos(a)^4 of the light that it gives the centre
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', /* glsl */`gl_FragColor = texture2D( tDiffuse, vUv );
      vec2 lensAt = ( vUv - .5 ) * 2. * lensField;
      float lensCos2 = 1. / ( 1. + dot( lensAt, lensAt ) );
      gl_FragColor.rgb *= mix( 1., lensCos2 * lensCos2, lensFalloff );`)
    // grain shows most in the middle tones, and least in black and in white
    .replace(/\}\s*$/, /* glsl */`
      float lensLuma = clamp( dot( gl_FragColor.rgb, vec3( .299, .587, .114 ) ), 0., 1. );
      float lensNoise = lensHash( floor( gl_FragCoord.xy ) + lensSeed );
      gl_FragColor.rgb += ( lensNoise - .5 ) * lensGrain * mix( .35, 1., 4. * lensLuma * ( 1. - lensLuma ) );
    }`)
  material.needsUpdate = true
  let frame = 0
  return {
    /** The lens covers the camera's field of view. */
    aim(camera) { const t = Math.tan(camera.fov * Math.PI / 360); uniforms.lensField.value = [t * camera.aspect, t] },
    /** New grain for the next frame. */
    tick() { frame = (frame + 1) % 3599; uniforms.lensSeed.value = [frame * 17 % 61, frame * 29 % 59] },
  }
}
