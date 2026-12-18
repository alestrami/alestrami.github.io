// Full-screen game: you are the daruma. Mission: paint your eyes.
// 1. find the brush by the pond  2. make a wish at the torii (first eye)
// 3. catch 8 fireflies to light the lanterns  4. go back to the torii (second eye)
import * as THREE from 'three';
import { AsciiPass } from './ascii.js';
import { buildWorld, POND, SHRINE, rng } from './world.js';
import { makePlaceholderDaruma } from './daruma.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const night = new THREE.Color('#0b0f14');
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 90);
const world = buildWorld(scene);

// ---------- the player ----------
const player = new THREE.Group();          // position + heading
const wobble = new THREE.Group();          // rocking, about the base
player.add(wobble);
scene.add(player);
const daruma = makePlaceholderDaruma();   // the hand-made daruma; the reconstruction is only in the viewer
daruma.scale.setScalar(0.6);
wobble.add(daruma);
player.position.set(0, 0, 4);
let heading = Math.PI;                     // facing the middle of the garden

const pupils = (daruma.userData.eyes || []).map((e) => {
  const d = new THREE.Mesh(new THREE.CircleGeometry(e.radius, 24), new THREE.MeshBasicMaterial({ color: '#111' }));
  d.position.copy(e.position).addScaledVector(e.normal, 0.012);
  d.lookAt(d.position.clone().add(e.normal));
  d.scale.setScalar(0.001);
  d.visible = false;
  daruma.add(d);
  return d;
});

// ---------- mission objects ----------
const BRUSH = new THREE.Vector3(POND.x, 0, POND.z + POND.r + 1.4);
const toCenter = new THREE.Vector3(-SHRINE.x, 0, -SHRINE.z).normalize();
const WISH = new THREE.Vector3(SHRINE.x, 0, SHRINE.z).addScaledVector(toCenter, 1.8);

const brush = new THREE.Group();
const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 10), new THREE.MeshStandardMaterial({ color: '#8a5a32' }));
const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 10), new THREE.MeshStandardMaterial({ color: '#151515' }));
tip.position.y = -0.45;
tip.rotation.x = Math.PI;
brush.add(handle, tip);
brush.rotation.z = 0.5;
brush.position.copy(BRUSH).setY(1);
scene.add(brush);

const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.7, 0.9, 48),
  new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.8, side: THREE.DoubleSide })
);
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.05;
scene.add(marker);

const rand = rng(42);
const fireflies = [];
while (fireflies.length < 8) {
  const a = rand() * Math.PI * 2, r = 4 + rand() * 10;
  const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
  const q = { ...p };
  if (world.resolve(q, 0.8)) continue;                         // too close to something
  if (fireflies.some((f) => Math.hypot(f.position.x - p.x, f.position.z - p.z) < 3)) continue;
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshBasicMaterial({ color: '#f6ff9e' }));
  f.position.set(p.x, 1, p.z);
  f.visible = false;
  f.userData.phase = rand() * 6;
  scene.add(f);
  fireflies.push(f);
}

// ---------- mission state ----------
let stage = 0;          // 0 brush, 1 wish, 2 fireflies, 3 return, 4 done
let caught = 0;
const NEEDED = 6;        // fireflies to catch (8 are in the garden)
const steps = [...document.querySelectorAll('#steps li')];
const counter = $('#counter');
function show(i) {
  stage = i;
  steps.forEach((li, k) => { li.classList.toggle('done', k < i); li.classList.toggle('now', k === i); });
  marker.visible = i === 0 || i === 1 || i === 3;
  if (i === 0) marker.position.set(BRUSH.x, 0.05, BRUSH.z);
  if (i === 1 || i === 3) marker.position.set(WISH.x, 0.05, WISH.z);
  for (const f of fireflies) f.visible = (i === 2 || i === 3) && !f.userData.caught;   // extra ones stay as a bonus
}
let toastTimer = 0;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}
const popping = [];
let showcase = 0;        // seconds left of the front view after painting an eye
function paintEye(k) {
  const d = pupils[k];
  if (d) { d.visible = true; popping.push({ d, t: -0.6 }); }   // pops after the camera turns
  $('#eyes').children[k].classList.add('painted');
  showcase = 3;
}

// ---------- input ----------
const keys = new Set();
const KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
addEventListener('keydown', (e) => {
  const k = KEYS[e.key.toLowerCase()];
  if (k) { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(KEYS[e.key.toLowerCase()]));
addEventListener('blur', () => keys.clear());

const joy = { x: 0, y: 0 };
const pad = $('#joystick'), knob = $('#knob');
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); moveKnob(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) moveKnob(e); });
const release = () => { joy.x = joy.y = 0; knob.style.transform = ''; };
pad.addEventListener('pointerup', release);
pad.addEventListener('pointercancel', release);
function moveKnob(e) {
  const r = pad.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
  let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  joy.x = x; joy.y = y;
  knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
}

let camYaw = 0;          // extra orbit from dragging
let idle = 0;            // seconds without moving
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag !== null) { camYaw -= (e.clientX - drag) * 0.006; drag = e.clientX; } });
canvas.addEventListener('pointerup', () => { drag = null; });

// ---------- view ----------
const ascii = new AsciiPass(renderer, { cell: 11, bg: '#0b0f14', gamma: 0.8 });
let useAscii = false;
const asciiBtn = $('#ascii');
asciiBtn.addEventListener('click', () => {
  useAscii = !useAscii;
  asciiBtn.setAttribute('aria-pressed', String(useAscii));
  asciiBtn.textContent = useAscii ? '3D view' : 'ASCII view';
  asciiBtn.blur();
});
$('#fullscreen').addEventListener('click', (e) => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
  e.currentTarget.blur();
});
$('#start').addEventListener('click', () => { $('#intro').hidden = true; show(0); });
$('#again').addEventListener('click', () => location.reload());

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- loop ----------
const tilt = { x: 0, vx: 0, z: 0, vz: 0 };
let walk = 0, last = 0;
const cam = { a: Math.PI * 2, d: 3.6, h: 1.6, y: 0.45 };   // orbit around the daruma: angle, distance, height, look height
const look = new THREE.Vector3();

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;
  const t = now / 1000;
  if (showcase > 0) showcase -= dt;
  const playing = $('#intro').hidden && stage < 4 && showcase <= 0;

  // move
  const fwd = playing ? ((keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - joy.y) : 0;
  const turn = playing ? ((keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0) - joy.x) : 0;
  heading += Math.max(-1, Math.min(1, turn)) * 2.4 * dt;
  const v = Math.max(-1, Math.min(1, fwd)) * 3.6;
  const p = { x: player.position.x + Math.sin(heading) * v * dt, z: player.position.z + Math.cos(heading) * v * dt };
  const hit = world.resolve(p, 0.6);
  player.position.set(p.x, 0, p.z);
  player.rotation.y = heading;
  if (Math.abs(v) > 0.1) { walk += dt * 9; camYaw *= 1 - Math.min(1, dt * 2); }
  // standing still for a moment: the camera comes round to show the face
  if (playing && Math.abs(v) < 0.1 && Math.abs(turn) < 0.1 && drag === null) idle += dt; else idle = 0;

  // roly-poly rocking: springs that always bring it back upright
  const targetX = (v / 3.6) * 0.14;
  const targetZ = Math.abs(v) > 0.1 ? Math.sin(walk) * 0.1 : 0;
  if (hit && Math.abs(v) > 0.5) tilt.vx -= Math.sign(v) * 3.5 * dt * 10;     // bumped: rock back
  tilt.vx += ((targetX - tilt.x) * 60 - tilt.vx * 5) * dt;
  tilt.vz += ((targetZ - tilt.z) * 60 - tilt.vz * 5) * dt;
  tilt.x += tilt.vx * dt;
  tilt.z += tilt.vz * dt;
  wobble.rotation.set(tilt.x, 0, tilt.z);

  // mission
  const here = player.position;
  if (stage === 0 && here.distanceTo(BRUSH) < 1.3) {
    brush.visible = false;
    toast('You found the brush. Now go to the torii and make a wish.');
    show(1);
  } else if (stage === 1 && here.distanceTo(WISH) < 1.4) {
    paintEye(0);
    toast('You made a wish: one eye painted. Catch the fireflies to light the lanterns.');
    show(2);
  } else if (stage === 3 && here.distanceTo(WISH) < 1.4) {
    paintEye(1);
    show(4);
    for (const l of world.lanterns) world.light(l);                  // the whole garden lights up
    setTimeout(() => { $('#end').hidden = false; }, 2600);
  }
  if (stage === 2 || stage === 3) {
    for (const f of fireflies) {
      if (!f.userData.caught && Math.hypot(here.x - f.position.x, here.z - f.position.z) < 1.1) {
        f.userData.caught = true;
        f.visible = false;
        world.light(world.lanterns[caught]);
        caught++;
        counter.textContent = `${Math.min(caught, NEEDED)}/${NEEDED}`;
        if (caught === NEEDED) { toast('Six lanterns are lit. Go back to the torii.'); show(3); }
        else if (caught > NEEDED) toast('A bonus firefly: one more lantern is lit.');
        else toast(`Firefly caught: a lantern is lit (${caught}/${NEEDED}).`);
      }
    }
  }

  // animate
  world.update(t);
  brush.position.y = 1 + Math.sin(t * 2) * 0.12;
  brush.rotation.y = t;
  marker.material.opacity = 0.5 + Math.sin(t * 3) * 0.3;
  for (const f of fireflies) f.position.y = 1 + Math.sin(t * 2 + f.userData.phase) * 0.25;
  for (const pp of popping) {
    pp.t = Math.min(1, pp.t + dt * 2.5);
    const k = Math.max(0, pp.t);
    const s = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.6 : 1;
    pp.d.scale.setScalar(Math.max(0.001, k * s));
  }

  // camera behind the daruma while it moves; in front of it (to see the face) before the start,
  // when it stands still, right after an eye is painted, and at the end
  const front = showcase > 0 || idle > 1.2 || !$('#intro').hidden || stage === 4;
  // it moves along a circle around the daruma, never through it
  const k = 1 - Math.exp(-dt * 3);
  const wantA = heading + (front ? Math.PI : camYaw);
  cam.a += Math.atan2(Math.sin(wantA - cam.a), Math.cos(wantA - cam.a)) * k;
  cam.d += ((front ? 3.6 : 6) - cam.d) * k;
  cam.h += ((front ? 1.6 : 3.1) - cam.h) * k;
  cam.y += ((front ? 0.45 : 1) - cam.y) * k;
  camera.position.set(here.x - Math.sin(cam.a) * cam.d, cam.h, here.z - Math.cos(cam.a) * cam.d);
  look.set(here.x, cam.y, here.z);
  camera.lookAt(look);

  if (useAscii) ascii.render(scene, camera);
  else { scene.background = night; renderer.render(scene, camera); scene.background = null; }
}
function frame(now) { tick(now); requestAnimationFrame(frame); }

requestAnimationFrame(frame);
