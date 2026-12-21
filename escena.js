// Escena 3D de la barbería: modelo de Blender con la luz horneada en Cycles (assets/barberia.glb) y reflejos de un
// panorama 360° del interior (assets/entorno.hdr). La cámara entra al local según el scroll.
// Fuente editable: assets-src/barberia.blend. Si WebGL o la carga fallan, la página sigue igual sin 3D.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('escena');
const carga = document.getElementById('carga');
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const liviano = matchMedia('(max-width: 760px), (pointer: coarse)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  console.warn('Sin WebGL, la página sigue sin 3D.', e);
}
if (renderer) {
  try {
    await iniciar();
  } catch (e) {
    console.warn('No se pudo cargar la escena 3D.', e);
    carga?.remove();
  }
}

async function iniciar() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, liviano ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.AgXToneMapping; // el mismo tono que Blender
  renderer.toneMappingExposure = 1.0;

  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0x030405);
  escena.fog = new THREE.Fog(0x030405, 18, 42);
  const camara = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.05, 80);

  const progreso = { glb: 0, hdr: 0 };
  const avisar = () => {
    if (carga) carga.textContent = `Abriendo la barbería… ${Math.round(progreso.glb * 85 + progreso.hdr * 15)}%`;
  };
  const pct = (clave) => (e) => {
    if (e.total) progreso[clave] = e.loaded / e.total;
    avisar();
  };
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const [gltf, entorno] = await Promise.all([
    new GLTFLoader().setDRACOLoader(draco).loadAsync('assets/barberia.glb', pct('glb')),
    new RGBELoader().loadAsync('assets/entorno.hdr', pct('hdr')),
  ]);
  entorno.mapping = THREE.EquirectangularReflectionMapping;
  escena.environment = entorno;
  escena.add(gltf.scene);

  // ---------- ajustes sobre el modelo ----------
  const nodo = (n) => gltf.scene.getObjectByName(n);
  const vidrio = new THREE.MeshStandardMaterial({ color: 0xbfd2e0, roughness: 0.05, transparent: true, opacity: 0.05, depthWrite: false });
  const rayas = texturaPoste();
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    // emisores de Cycles llegan muy fuertes (hasta 45): con el bloom en tiempo real se ven halos cuadrados
    if (m.emissiveIntensity > 5) m.emissiveIntensity = 5;
    if (m.name === 'vidrio') o.material = vidrio;
    // luz horneada; solo las superficies brillantes suman reflejo del entorno (en las mates ya viene en el horneado)
    else if (m.name.startsWith('B_')) m.envMapIntensity = m.roughness < 0.5 && !m.name.startsWith('B_exterior') ? 0.35 : 0;
    else if (m.name === 'poste') o.material = new THREE.MeshStandardMaterial({ map: rayas, emissiveMap: rayas, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.25 });
  });
  if (!liviano) {
    // espejo izquierdo con reflejo real de la escena
    const viejo = nodo('espejo_izq');
    const r = Math.min(devicePixelRatio, 1.5);
    const espejo = new Reflector(new THREE.PlaneGeometry(15, 1.5), { textureWidth: innerWidth * r * 0.6, textureHeight: innerHeight * r * 0.6, color: 0x9aa0a6, clipBias: 0.003 });
    espejo.rotation.y = Math.PI / 2;
    espejo.position.set(-3.49, 1.75, -8.5);
    viejo.parent.add(espejo);
    viejo.visible = false;
  }
  const puertaIzq = nodo('puerta_izq'), puertaDer = nodo('puerta_der');
  const protagonista = nodo('silla_protagonista');
  const focoSilla = new THREE.SpotLight(0xffe2b0, 0, 6, 0.45, 0.7, 1.5);
  focoSilla.position.set(0.5, 3.25, -8.4);
  focoSilla.target.position.set(1.6, 0.6, -9);
  escena.add(focoSilla, focoSilla.target);

  // ---------- recorrido de cámara (un punto por sección [data-cam]) ----------
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const camino = new THREE.CatmullRomCurve3([v(0, 1.5, 8.5), v(0, 1.62, 1.6), v(1.2, 1.85, -1.4), v(-0.5, 1.4, -7.1), v(0.2, 2.75, -12)], false, 'centripetal');
  const mirada = new THREE.CatmullRomCurve3([v(0, 1.05, 0), v(0.3, 1.45, -8), v(-2.2, 0.95, -8.2), v(1.0, 0.95, -9.8), v(0, 0.9, -22)], false, 'centripetal');
  const anclas = [...document.querySelectorAll('[data-cam]')];
  if (anclas.length !== camino.points.length) console.warn('Secciones [data-cam] y puntos de cámara no coinciden.');
  let tops = [];
  const medir = () => { tops = anclas.map((el) => el.getBoundingClientRect().top + scrollY); };
  function avance() {
    const y = scrollY;
    if (y <= tops[0]) return 0;
    for (let i = 0; i < tops.length - 1; i++) if (y < tops[i + 1]) return i + (y - tops[i]) / (tops[i + 1] - tops[i]);
    return tops.length - 1;
  }

  // ---------- render ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(escena, camara));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.4, 1.0));
  composer.addPass(new OutputPass());

  function ajustar() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camara.aspect = w / h;
    camara.fov = w < h ? 68 : 52;
    camara.updateProjectionMatrix();
    medir();
  }
  addEventListener('resize', ajustar);
  new ResizeObserver(medir).observe(document.body);
  ajustar();

  const raton = new THREE.Vector2(), ratonSuave = new THREE.Vector2();
  if (!quieto && !liviano) addEventListener('pointermove', (e) => raton.set(e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight));

  const pos = new THREE.Vector3(), obj = new THREE.Vector3();
  const reloj = new THREE.Clock();
  let f = avance();
  const { smoothstep } = THREE.MathUtils;

  function cuadro() {
    const dt = Math.min(reloj.getDelta(), 0.1);
    const meta = avance();
    f = quieto ? meta : f + (meta - f) * (1 - Math.exp(-dt * 4.5));
    const u = f / (camino.points.length - 1);
    camino.getPoint(u, pos);
    mirada.getPoint(u, obj);
    ratonSuave.lerp(raton, 1 - Math.exp(-dt * 3));
    obj.x += ratonSuave.x * 0.6;
    obj.y += ratonSuave.y * 0.3;
    camara.position.copy(pos);
    camara.lookAt(obj);

    const abierta = 1 - smoothstep(pos.z, 2.2, 6);
    puertaIzq.rotation.y = abierta * 1.3;
    puertaDer.rotation.y = -abierta * 1.3;
    const giro = smoothstep(f, 2, 3); // la silla se da vuelta hacia ti al llegar a «Reservar»
    protagonista.rotation.y = Math.PI / 2 - giro * Math.PI;
    focoSilla.intensity = giro * 26;
    if (!quieto) rayas.offset.y = (rayas.offset.y + dt * 0.25) % 1;

    composer.render();
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(() => {
    cuadro();
    document.documentElement.classList.add('listo');
    carga?.remove();
  });
}

// Rayas del poste de barbero, animadas desplazando la textura.
function texturaPoste() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const colores = ['#c8102e', '#f4f1ea', '#1f4fa3', '#f4f1ea'];
  for (let i = -4; i < 8; i++) {
    g.fillStyle = colores[((i % 4) + 4) % 4];
    g.beginPath();
    g.moveTo(i * 32, 0);
    g.lineTo(i * 32 + 32, 0);
    g.lineTo(i * 32 + 32 - 128, 128);
    g.lineTo(i * 32 - 128, 128);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 3.5);
  return t;
}
