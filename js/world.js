// The garden shared by the small playground and the full-screen game:
// ground, pond with reflection, stones, trees, swaying grass, fireflies,
// a torii gate (the shrine) and eight stone lanterns.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const POND = { x: 4.8, z: 2.2, r: 3.2 };
export const WORLD_R = 17;
export const SHRINE = { x: -7, z: -6 };

// deterministic random numbers, so the garden looks the same on every visit
export function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function buildWorld(scene, { grassCount = 9000 } = {}) {
  const rand = rng(7);
  const colliders = [];          // circles {x, z, r} that cannot be walked through

  scene.add(new THREE.HemisphereLight('#a9c8ff', '#1d2a16', 1.0));
  const moon = new THREE.DirectionalLight('#dbe7ff', 1.4);
  moon.position.set(-6, 10, 4);
  scene.add(moon);

  // ground
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD_R + 8, 96),
    new THREE.MeshStandardMaterial({ color: '#1f3a24', roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // pond with a real reflection
  const pond = new Reflector(new THREE.CircleGeometry(POND.r, 64), {
    textureWidth: 512, textureHeight: 512, color: 0x5d7f9e,
  });
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(POND.x, 0.02, POND.z);
  scene.add(pond);
  colliders.push({ x: POND.x, z: POND.z, r: POND.r + 0.3 });

  // stones around the pond
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#8d939a', roughness: 0.9, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.2;
    const r = 0.25 + rand() * 0.35;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stoneMat);
    s.position.set(POND.x + Math.cos(a) * (POND.r + 0.2), r * 0.5, POND.z + Math.sin(a) * (POND.r + 0.2));
    s.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    scene.add(s);
  }

  // trees around the edge
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2f6b3d', roughness: 1, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2;
    const r = 11 + rand() * 6;
    const h = 2.5 + rand() * 2.5;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.4, 6), trunkMat);
    trunk.position.y = h * 0.2;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(h * 0.32, h * 0.8, 7), leafMat);
    crown.position.y = h * 0.8;
    tree.add(trunk, crown);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    tree.position.set(x, 0, z);
    scene.add(tree);
    colliders.push({ x, z, r: 0.45 });
  }

  // torii gate: the shrine where wishes are made
  const red = new THREE.MeshStandardMaterial({ color: '#b8332a', roughness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.8 });
  const torii = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3, 12), red);
    post.position.set(s * 1.25, 1.5, 0);
    torii.add(post);
  }
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 0.35), black);
  kasagi.position.y = 3.05;
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.3), red);
  shimaki.position.y = 2.82;
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 0.18), red);
  nuki.position.y = 2.3;
  torii.add(kasagi, shimaki, nuki);
  torii.position.set(SHRINE.x, 0, SHRINE.z);
  torii.lookAt(0, 0, 0);                         // faces the middle of the garden
  scene.add(torii);
  for (const s of [-1, 1]) {
    const p = new THREE.Vector3(s * 1.25, 0, 0).applyQuaternion(torii.quaternion);
    colliders.push({ x: SHRINE.x + p.x, z: SHRINE.z + p.z, r: 0.3 });
  }

  // eight stone lanterns, dark until lit
  const lanternStone = new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.9, flatShading: true });
  const lanterns = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    let r = 9;
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.5) { r = 12.5; x = Math.cos(a) * r; z = Math.sin(a) * r; }
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.9, 6), lanternStone);
    base.position.y = 0.45;
    const glow = new THREE.MeshStandardMaterial({ color: '#3a3226', emissive: '#ffcf6b', emissiveIntensity: 0 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), glow);
    box.position.y = 1.12;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.35, 6), lanternStone);
    roof.position.y = 1.5;
    g.add(base, box, roof);
    g.position.set(x, 0, z);
    scene.add(g);
    colliders.push({ x, z, r: 0.45 });
    lanterns.push({ x, z, glow, lit: false });
  }
  const light = (lantern, on = true) => {
    lantern.lit = on;
    lantern.glow.emissiveIntensity = on ? 2.2 : 0;
    lantern.glow.color.set(on ? '#ffe2a0' : '#3a3226');
  };

  // grass: thousands of thin blades swaying in the wind
  const bladeH = 0.55;
  const blade = new THREE.PlaneGeometry(0.07, bladeH, 1, 4);
  blade.translate(0, bladeH / 2, 0);
  const pos = blade.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 - pos.getY(i) / bladeH));
  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBase: { value: new THREE.Color('#1d5a2a') },
      uTip: { value: new THREE.Color('#7fd36b') },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying float vH;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = position.y / ${bladeH.toFixed(2)};
        float sway = sin(uTime * 1.6 + wp.x * 0.7 + wp.z * 0.5) * 0.14 + sin(uTime * 3.3 + wp.x * 2.1) * 0.03;
        wp.x += sway * h * h;
        wp.z += sway * 0.5 * h * h;
        vH = h;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uBase;
      uniform vec3 uTip;
      varying float vH;
      void main() {
        gl_FragColor = vec4(mix(uBase, uTip, vH), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const grass = new THREE.InstancedMesh(blade, grassMat, grassCount);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let placed = 0;
  while (placed < grassCount) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * WORLD_R;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.5) continue;      // not in the water
    if (Math.hypot(x - SHRINE.x, z - SHRINE.z) < 1.6) continue;           // a clear spot at the shrine
    const s = 0.7 + rand() * 0.8;
    q.setFromAxisAngle(up, rand() * Math.PI);
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    grass.setMatrixAt(placed++, m);
  }
  grass.frustumCulled = false;
  scene.add(grass);

  // ambient fireflies
  const F = 90;
  const fBase = new Float32Array(F * 3);
  for (let i = 0; i < F; i++) {
    const a = rand() * Math.PI * 2, r = 2 + rand() * 12;
    fBase.set([Math.cos(a) * r, 0.4 + rand() * 2.2, Math.sin(a) * r], i * 3);
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fBase.slice(), 3));
  scene.add(new THREE.Points(fGeo, new THREE.PointsMaterial({ color: '#f4ffb8', size: 0.09 })));

  function update(t) {
    grassMat.uniforms.uTime.value = t;
    const p = fGeo.attributes.position;
    for (let i = 0; i < F; i++) {
      p.setXYZ(i,
        fBase[i * 3] + Math.sin(t * 0.6 + i) * 0.4,
        fBase[i * 3 + 1] + Math.sin(t * 0.9 + i * 1.7) * 0.25,
        fBase[i * 3 + 2] + Math.cos(t * 0.5 + i * 0.7) * 0.4);
    }
    p.needsUpdate = true;
  }

  // push a point (x, z) of radius r out of every collider and back inside the garden
  function resolve(pt, r) {
    let hit = false;
    for (const c of colliders) {
      const dx = pt.x - c.x, dz = pt.z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 1e-6) { pt.x = c.x + dx / d * min; pt.z = c.z + dz / d * min; hit = true; }
    }
    const d = Math.hypot(pt.x, pt.z), max = WORLD_R - 1.5;
    if (d > max) { pt.x *= max / d; pt.z *= max / d; hit = true; }
    return hit;
  }

  return { update, resolve, colliders, lanterns, light, torii, rand };
}
