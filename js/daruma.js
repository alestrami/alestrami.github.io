// The daruma used on the page.
// The real reconstruction is loaded from assets/; if ASSETS.mesh is null, a placeholder
// built in code is used instead (an egg-shaped purple body with a painted face).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ASSETS = {
  mesh: 'assets/daruma_mesh.glb',   // mesh from 2D Gaussian Splatting, cropped and closed with screened Poisson (vertex colours)
  splat: 'assets/daruma.splat',     // 3D Gaussian Splatting, already in the same frame as the mesh on the page
  // the same mesh, for the "Triangles" and "Quads" buttons: a grey surface plus its edges as lines
  tris: 'assets/daruma_tris.glb',   // simplified with quadric decimation to 4,000 triangles
  quads: 'assets/daruma_quads.glb', // remeshed with Instant Meshes (Jakob et al. 2015) into about 2,100 quadrilaterals
  // the two white circles (centre and surface normal, in the .glb's units) for the game; this daruma has none yet,
  // and the game uses the placeholder daruma anyway
  eyes: null,
};

function faceTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#4a2b7e';                       // purple body
  g.fillRect(0, 0, W, H);
  const fx = W * 0.25, fy = H * 0.43;            // u = 0.25 faces +z
  g.fillStyle = '#f2e4c9';                       // face
  g.beginPath(); g.ellipse(fx, fy, 105, 78, 0, 0, Math.PI * 2); g.fill();
  for (const dx of [-38, 38]) {                  // white eyes with a thin ring
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(fx + dx, fy - 14, 17, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7a6a5a'; g.lineWidth = 2; g.stroke();
  }
  g.strokeStyle = '#3a2418'; g.lineWidth = 5; g.lineCap = 'round';
  for (const s of [-1, 1]) {                     // eyebrows
    g.beginPath(); g.moveTo(fx + s * 20, fy - 40); g.quadraticCurveTo(fx + s * 40, fy - 52, fx + s * 62, fy - 38); g.stroke();
  }
  g.lineWidth = 4;                               // mouth and beard
  g.beginPath(); g.moveTo(fx - 16, fy + 22); g.quadraticCurveTo(fx, fy + 14, fx + 16, fy + 22); g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(fx + s * 30, fy + 18); g.quadraticCurveTo(fx + s * 48, fy + 44, fx + s * 22, fy + 58); g.stroke();
  }
  g.strokeStyle = '#b0703c'; g.lineWidth = 6;    // golden strokes on the belly
  for (let i = 0; i < 5; i++) {
    const x = fx - 60 + i * 30;
    g.beginPath(); g.moveTo(x, fy + 95); g.quadraticCurveTo(x + 6, fy + 120, x, fy + 150); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makePlaceholderDaruma() {
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const mat = new THREE.MeshStandardMaterial({ map: faceTexture(), roughness: 0.75, metalness: 0 });
  const body = new THREE.Mesh(geo, mat);
  body.scale.set(1, 1.12, 0.96);
  body.position.y = 1.08;
  const group = new THREE.Group();
  group.add(body);
  group.userData.meshes = [body];

  // eye centres, as painted on the texture (u = 0.25 +- 38 px, v = 206 px)
  const a = 1, b = 1.12, c = 0.96;
  const theta = (206 / 512) * Math.PI;
  group.userData.eyes = [-1, 1].map((sgn) => {
    const phi = Math.PI / 2 + sgn * (38 / 1024) * Math.PI * 2;
    const u = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
    return {
      position: new THREE.Vector3(a * u.x, b * u.y + 1.08, c * u.z),
      normal: new THREE.Vector3(u.x / a, u.y / b, u.z / c).normalize(),
      radius: 0.075,
    };
  });
  return group;
}

// Returns a Promise of a Group, scaled to about 2.2 units tall and standing on y = 0.
// With a url (e.g. ASSETS.tris), loads that file instead. With like (a Group returned before), the file is
// scaled and moved exactly like that one, so files in the same coordinates line up.
export async function loadDaruma(url = ASSETS.mesh, like = null) {
  if (!url) return makePlaceholderDaruma();
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  if (like) {
    const r = like.children[0];
    root.scale.copy(r.scale);
    root.position.copy(r.position);
  } else {
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const s = 2.2 / size.y;
    root.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(root);
    const center = box2.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -box2.min.y, -center.z);
  }
  const group = new THREE.Group();
  group.add(root);
  group.userData.meshes = [];
  root.traverse((o) => { if (o.isMesh) group.userData.meshes.push(o); });
  if (ASSETS.eyes) {
    group.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
    group.userData.eyes = ASSETS.eyes.map((e) => {
      const p = root.localToWorld(new THREE.Vector3(e[0], e[1], e[2]));
      const normal = e.length >= 6
        ? new THREE.Vector3(e[3], e[4], e[5]).normalize()     // root is only scaled and moved
        : p.clone().sub(center).setY(0).normalize();
      return { position: p, normal, radius: 0.075 };
    });
  }
  return group;
}
