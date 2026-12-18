// Interactive viewer in "Research interests": one object, several representations.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { runWhenVisible } from './ascii.js';
import { ASSETS, loadDaruma } from './daruma.js';

const stage = document.getElementById('viewer');
if (stage) init(stage);

async function init(stage) {
  const canvas = stage.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const background = new THREE.Color('#0f1318');
  scene.background = background;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  // start from above (about 38 degrees), like the phone video: the reconstruction has never seen it from lower down
  camera.position.set(0.6, 4.9, 4.9);

  scene.add(new THREE.HemisphereLight('#ffffff', '#2a3340', 1.3));
  const key = new THREE.DirectionalLight('#ffffff', 1.8);
  key.position.set(3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 15 });
  key.shadow.bias = -0.0005;
  scene.add(key);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 64),
    new THREE.MeshStandardMaterial({ color: '#1b222b', roughness: 1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const daruma = await loadDaruma();
  scene.add(daruma);

  // ---- mesh views: colour (as filmed), or the structure of the surface as triangles or quads ----
  for (const m of daruma.userData.meshes) {
    m.castShadow = true;
    m.material = new THREE.MeshBasicMaterial({ vertexColors: !!m.material.vertexColors, map: m.material.map || null });
  }
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: '#c3c9d2', roughness: 0.8, metalness: 0, flatShading: true,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,   // keeps the lines in front of the surface
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: '#27303b' });
  const views = { colour: daruma };       // the others are loaded the first time they are asked for
  const loading = {};
  function loadView(v) {
    if (loading[v] || !ASSETS[v]) return loading[v];
    loading[v] = loadDaruma(ASSETS[v], daruma).then((g) => {
      g.traverse((o) => {
        if (o.isLineSegments) o.material = edgeMat;
        else if (o.isMesh) { o.material = surfaceMat; o.castShadow = true; }
      });
      views[v] = g;
      scene.add(g);
      setShade(shade);
      return g;
    });
    loading[v].catch((e) => { console.error(e); setShade('colour'); });
    return loading[v];
  }
  let shade = 'colour';
  let mode = 'splats';
  const shadeBar = stage.parentElement.querySelector('.modes.sub');
  const shadeButtons = shadeBar ? [...shadeBar.querySelectorAll('button')] : [];
  for (const b of shadeButtons) if (b.dataset.shade !== 'colour' && !ASSETS[b.dataset.shade]) b.hidden = true;
  function setShade(sh) {
    shade = sh;
    if (!views[sh]) loadView(sh);
    const shown = views[sh] ? sh : 'colour';     // until it has loaded
    for (const [k, g] of Object.entries(views)) g.visible = mode === 'mesh' && k === shown;
    for (const b of shadeButtons) b.setAttribute('aria-pressed', String(b.dataset.shade === sh));
    if (shadeBar) for (const n of shadeBar.querySelectorAll('.shade-note')) n.hidden = n.dataset.for !== sh;
  }
  for (const b of shadeButtons) b.addEventListener('click', () => setShade(b.dataset.shade));

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.05, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minPolarAngle = THREE.MathUtils.degToRad(20);   // the video was filmed from 28 to 71 degrees above the floor
  controls.maxPolarAngle = THREE.MathUtils.degToRad(62);
  controls.minDistance = 3;
  controls.maxDistance = 10;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; stage.classList.add('used'); });

  // ---- Gaussian splats (loaded the first time the mode is chosen) ----
  let splats = null;
  async function loadSplats() {
    if (splats || !ASSETS.splat) return splats;
    const GS = await import('@mkkellogg/gaussian-splats-3d');
    splats = new GS.DropInViewer({ sharedMemoryForWorkers: false, gpuAcceleratedSort: false, sceneRevealMode: GS.SceneRevealMode.Instant });
    // the file is already scaled and placed like the mesh on the page.
    // It is downloaded here first: GitHub Pages sends it compressed, and the library would size its buffer
    // from the compressed length; a local copy (blob) reports the real size.
    const blob = await (await fetch(ASSETS.splat)).blob();
    const url = URL.createObjectURL(blob);
    await splats.addSplatScene(url, { format: GS.SceneFormat.Splat, showLoadingUI: false, splatAlphaRemovalThreshold: 5 });
    URL.revokeObjectURL(url);
    scene.add(splats);
    splats.visible = mode === 'splats';
    return splats;
  }

  // ---- modes ----
  const buttons = [...stage.parentElement.querySelectorAll('.modes button[data-mode]')];
  for (const b of buttons) {
    if (b.dataset.mode === 'splats' && !ASSETS.splat) b.hidden = true;   // until the splats exist
    b.addEventListener('click', () => setMode(b.dataset.mode));
  }
  function setMode(m) {
    mode = m;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
    setShade(shade);
    if (shadeBar) shadeBar.hidden = m !== 'mesh';
    if (splats) splats.visible = m === 'splats';
    else if (m === 'splats') loadSplats().catch((e) => { console.error(e); setMode('mesh'); });
  }
  const params = new URLSearchParams(location.search);
  const asked = params.get('mode');
  setMode(buttons.some((b) => b.dataset.mode === asked && !b.hidden) ? asked : (ASSETS.splat ? 'splats' : 'mesh'));
  const askedShade = params.get('shade');
  if (shadeButtons.some((b) => b.dataset.shade === askedShade && !b.hidden)) setShade(askedShade);
  const bar = stage.parentElement.querySelector('.modes');
  if (bar && buttons.filter((b) => !b.hidden).length < 2) bar.hidden = true;   // nothing to choose yet

  // ---- size ----
  const resize = () => {
    const { width, height } = stage.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  runWhenVisible(stage, () => {
    controls.update();
    renderer.render(scene, camera);
  });
}
