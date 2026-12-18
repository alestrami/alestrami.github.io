// Small "Playground" on the home page: walk around the garden in first person.
// The full-screen game, where you are the daruma, is in play.html / game.js.
import * as THREE from 'three';
import { AsciiPass, runWhenVisible } from './ascii.js';
import { buildWorld } from './world.js';
import { makePlaceholderDaruma } from './daruma.js';

async function init(stage) {
  const canvas = stage.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const night = new THREE.Color('#0b0f14');
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 80);

  const world = buildWorld(scene);
  for (const l of world.lanterns) world.light(l);                 // all lanterns lit here

  const daruma = makePlaceholderDaruma();   // a statue in the middle: the hand-made daruma (the reconstruction is only in the viewer)
  daruma.scale.setScalar(1.3);
  scene.add(daruma);
  world.colliders.push({ x: 0, z: 0, r: 1.6 });

  // ---- walking ----
  const me = { x: -0.8, z: 6.5, yaw: -0.12, pitch: -0.2 };
  const keys = new Set();
  const KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
  canvas.addEventListener('keydown', (e) => {
    const k = KEYS[e.key.toLowerCase()];
    if (k) { keys.add(k); e.preventDefault(); }
  });
  canvas.addEventListener('keyup', (e) => keys.delete(KEYS[e.key.toLowerCase()]));
  canvas.addEventListener('blur', () => keys.clear());

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    drag = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    canvas.setPointerCapture(e.pointerId);
    stage.classList.add('used');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    me.yaw -= dx * 0.005;
    if (drag.touch) step(-dy * 0.03, 0);              // on phones: drag up to walk forward
    else me.pitch = Math.max(-0.7, Math.min(0.35, me.pitch - dy * 0.003));
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function step(forward, right) {
    me.x += -Math.sin(me.yaw) * forward + Math.cos(me.yaw) * right;
    me.z += -Math.cos(me.yaw) * forward - Math.sin(me.yaw) * right;
    world.resolve(me, 0.4);
  }

  // ---- 3D / ASCII ----
  const ascii = new AsciiPass(renderer, { cell: 11, bg: '#0b0f14', gamma: 0.8 });
  let useAscii = false;
  const toggle = stage.parentElement.querySelector('.ascii-toggle');
  toggle?.addEventListener('click', () => {
    useAscii = !useAscii;
    toggle.setAttribute('aria-pressed', String(useAscii));
    toggle.textContent = useAscii ? 'Back to 3D' : 'ASCII view';
  });

  const resize = () => {
    const { width, height } = stage.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let walked = 0;
  runWhenVisible(stage, (dt, t) => {
    const speed = 3.2 * dt;
    const f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0);
    const r = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0);
    if (f || r) { step(f * speed, r * speed); walked += speed; }

    camera.position.set(me.x, 1.8 + Math.sin(walked * 4) * 0.04, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    if (!still) world.update(t);

    if (useAscii) ascii.render(scene, camera);
    else { scene.background = night; renderer.render(scene, camera); scene.background = null; }
  });
}

const stage = document.getElementById('playground');
if (stage) init(stage);
