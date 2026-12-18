// ASCII post-processing pass for three.js.
// The scene is rendered to an off-screen target; a full-screen shader then splits
// the screen into character cells and, for each cell, picks a glyph by brightness
// and paints it with the colour of the scene at that cell.
import * as THREE from 'three';

const RAMP = ' .:-=+*#%@';   // from empty to dense

function makeGlyphAtlas(ramp, cw = 32, ch = 52) {
  const canvas = document.createElement('canvas');
  canvas.width = cw * ramp.length;
  canvas.height = ch;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#fff';
  g.font = `bold ${Math.floor(ch * 0.78)}px ui-monospace, Menlo, Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...ramp].forEach((c, i) => g.fillText(c, i * cw + cw / 2, ch / 2 + 2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export class AsciiPass {
  constructor(renderer, { cell = 9, bg = '#0b0f14', boost = 1.4, gamma = 0.85, ramp = RAMP } = {}) {
    this.renderer = renderer;
    this.cell = cell;
    this.target = new THREE.WebGLRenderTarget(1, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture },
        tGlyphs: { value: makeGlyphAtlas(ramp) },
        uRes: { value: new THREE.Vector2(1, 1) },
        uCell: { value: new THREE.Vector2(cell * 0.62, cell) },
        uCount: { value: ramp.length },
        uBg: { value: new THREE.Color(bg) },
        uBoost: { value: boost },
        uGamma: { value: gamma },
      },
      vertexShader: /* glsl */`
        void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tScene;
        uniform sampler2D tGlyphs;
        uniform vec2 uRes;
        uniform vec2 uCell;
        uniform float uCount;
        uniform vec3 uBg;
        uniform float uBoost;
        uniform float uGamma;
        void main() {
          vec2 px = gl_FragCoord.xy;
          vec2 cell = floor(px / uCell);
          vec4 s = texture2D(tScene, (cell + 0.5) * uCell / uRes);
          vec3 srgb = pow(max(s.rgb, 0.0), vec3(1.0 / 2.2));
          float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
          float l = pow(max(luma, 0.8 * max(srgb.r, max(srgb.g, srgb.b))), uGamma);   // saturated colours stay visible
          float idx = floor(clamp(l * 1.15, 0.0, 0.999) * uCount);
          idx = max(idx, step(0.5, s.a));          // anything drawn shows at least a dot
          vec2 local = fract(px / uCell);
          float glyph = texture2D(tGlyphs, vec2((idx + local.x) / uCount, local.y)).r;
          vec3 col = mix(uBg, s.rgb * uBoost, glyph * step(0.01, s.a));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._size = new THREE.Vector2();
  }

  render(scene, camera) {
    const r = this.renderer;
    r.getDrawingBufferSize(this._size);
    if (this.target.width !== this._size.x || this.target.height !== this._size.y) {
      this.target.setSize(this._size.x, this._size.y);
    }
    const dpr = r.getPixelRatio();
    this.material.uniforms.uRes.value.copy(this._size);
    this.material.uniforms.uCell.value.set(this.cell * 0.62 * dpr, this.cell * dpr);

    const prevColor = new THREE.Color();
    r.getClearColor(prevColor);
    const prevAlpha = r.getClearAlpha();
    const prevBg = scene.background;
    scene.background = null;                 // empty pixels stay transparent = background
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCamera);
    scene.background = prevBg;
    r.setClearColor(prevColor, prevAlpha);
  }
}

// Run `tick(dt, t)` and draw only while the element is on screen and the tab is visible.
export function runWhenVisible(element, tick) {
  let visible = false;
  let raf = 0;
  let last = 0;
  const loop = (now) => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    tick(dt, now / 1000);
    raf = requestAnimationFrame(loop);
  };
  const update = () => {
    const run = visible && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(loop); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }, { threshold: 0.05 }).observe(element);
  document.addEventListener('visibilitychange', update);
}
