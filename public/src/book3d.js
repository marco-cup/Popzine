// Anteprima 3D del libricino con three.js: il libro chiuso si sfoglia pagina per pagina.
// Le pagine sono canvas disegnati dallo stesso codice del PDF.
let THREE = null;

export async function createBook(container, aspect) {
  if (!THREE) THREE = await import('https://esm.sh/three@0.170.0');
  const canvasTest = document.createElement('canvas');
  if (!canvasTest.getContext('webgl2') && !canvasTest.getContext('webgl')) throw new Error('webgl');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Anteprima 3D del libricino');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, -2.6, 4.4);
  camera.lookAt(0, 0.05, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  const light = new THREE.DirectionalLight(0xffffff, 1.1);
  light.position.set(-2, -1.5, 4);
  scene.add(light);

  const ph = 1.5, pw = ph * aspect, gap = 0.004;
  const book = new THREE.Group();
  scene.add(book);
  let leaves = [];
  let open = 0;
  let running = true;

  function makeFace(back) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshLambertMaterial({ color: 0xffffff }));
    mesh.position.x = pw / 2;
    if (back) { mesh.rotation.y = Math.PI; mesh.position.z = -0.0005; }
    return mesh;
  }

  function clear() {
    for (const l of leaves) {
      for (const m of [l.front, l.back]) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      book.remove(l.group);
    }
    leaves = [];
  }

  function build(n) {
    clear();
    for (let i = 0; i < n; i++) {
      const group = new THREE.Group();
      const front = makeFace(false), back = makeFace(true);
      group.add(front, back);
      book.add(group);
      leaves.push({ group, front, back, angle: 0 });
    }
    open = Math.min(open, n);
  }

  function setTexture(mesh, canvas) {
    if (mesh.material.map) mesh.material.map.dispose();
    if (!canvas) { mesh.material.map = null; mesh.material.needsUpdate = true; return; }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
  }

  function resize() {
    const w = Math.max(200, container.clientWidth), h = Math.round(w * 0.72);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  function frame() {
    if (!running) return;
    const n = leaves.length;
    leaves.forEach((l, i) => {
      const target = i < open ? -Math.PI : 0;
      l.angle += (target - l.angle) * 0.14;
      l.group.rotation.y = l.angle;
      const p = -l.angle / Math.PI; // 0 = a destra, 1 = girata a sinistra
      l.group.position.z = (1 - p) * (-i * gap) + p * (-(n - 1 - i) * gap) + Math.sin(p * Math.PI) * 0.12;
    });
    const tx = open === 0 ? -pw / 2 : open === n ? pw / 2 : 0;
    book.position.x += (tx - book.position.x) * 0.14;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    // canvases: le pagine in ordine di lettura, dalla copertina al retro
    setPages(canvases) {
      const n = Math.ceil(canvases.length / 2);
      if (n !== leaves.length) build(n);
      leaves.forEach((l, i) => { setTexture(l.front, canvases[2 * i]); setTexture(l.back, canvases[2 * i + 1]); });
    },
    go(delta) { open = Math.max(0, Math.min(leaves.length, open + delta)); return open; },
    get open() { return open; },
    get count() { return leaves.length; },
    dispose() { running = false; ro.disconnect(); clear(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
