import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * The 3D shirt that travels down the customer website: crumpled heap -> wash -> dry -> press -> fold.
 *
 * `/site/shirt.bin` holds one mesh in three simulated poses that share the same vertices, so any pose can be
 * blended into any other: [flat, hanging, crumpled]. Twisting, wind, wrinkles and folding are added here.
 * Layout: int16 xyz * NV * 3 poses, uint8 occlusion * NV * 3 poses, (pad to even), uint16 triangle indices.
 */
const NV = 7773;
const NT = 15004;
const NT_CLOTH = 14514; // triangles after this are the buttons
const SCALE = 1 / 30000;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 1 at `c`, easing to 0 at distance `w`. */
const bell = (x: number, c: number, w: number) => 1 - smooth(0, w, Math.abs(x - c));

export interface ShirtScene {
  /** 0 crumpled, 1 washing, 2 drying, 3 pressed, 4 folded. */
  setStage(p: number): void;
  /** 0..1: how far the shirt has come out of the porthole. */
  setEnter(e: number): void;
  setPointer(x: number, y: number): void;
  setRunning(on: boolean): void;
  resize(): void;
  dispose(): void;
}

/** Tiny woven-cotton normal map, tiled over the shirt. */
function weaveTexture(): THREE.CanvasTexture {
  const n = 64;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const img = g.createImageData(n, n);
  const k = (Math.PI * 2 * 4) / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const over = Math.sin(x * k) * Math.sin(y * k) > 0;
      const i = (y * n + x) * 4;
      img.data[i] = 128 + (over ? 44 * Math.cos(x * k) : 0);
      img.data[i + 1] = 128 + (over ? 0 : 44 * Math.cos(y * k));
      img.data[i + 2] = 240;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(26, 26);
  t.anisotropy = 4;
  return t;
}

/** Paper band around the finished parcel. */
function bandTexture(logo: HTMLImageElement | null): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 200;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0b2250";
  g.fillRect(0, 0, 1024, 200);
  g.fillStyle = "#e3b565";
  g.fillRect(0, 10, 1024, 5);
  g.fillRect(0, 185, 1024, 5);
  g.font = "700 92px Outfit, Arial, sans-serif";
  g.textBaseline = "middle";
  const w1 = g.measureText("Wash").width;
  const x = 512 - (w1 + g.measureText("Desk").width + 130) / 2;
  if (logo) g.drawImage(logo, x, 46, 108, 108);
  g.fillStyle = "#fff";
  g.fillText("Wash", x + 130, 104);
  g.fillStyle = "#38bdf8";
  g.fillText("Desk", x + 130 + w1, 104);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Bends everything past a fold line backwards by `th` radians around a roll of radius `r`. Writes [along, depth]. */
const bent: [number, number] = [0, 0];
function bend(s: number, z: number, th: number, r: number) {
  const phi = Math.min(s / r, th);
  const rem = Math.max(0, s - r * th);
  bent[0] = r * Math.sin(phi) + rem * Math.cos(th) + z * Math.sin(phi);
  bent[1] = -r * (1 - Math.cos(phi)) - rem * Math.sin(th) + z * Math.cos(phi);
}

export async function createShirtScene(canvas: HTMLCanvasElement, still = false): Promise<ShirtScene> {
  const [buf, gltf, logo] = await Promise.all([
    fetch("/site/shirt.bin").then((r) => {
      if (!r.ok) throw new Error("shirt model missing");
      return r.arrayBuffer();
    }),
    new GLTFLoader().loadAsync("/site/iron.glb"),
    new Promise<HTMLImageElement | null>((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = "/logo-icon.png";
    }),
  ]);

  const raw = new Int16Array(buf, 0, NV * 9);
  const [flat, hang, heap] = [0, 1, 2].map((k) => Float32Array.from(raw.subarray(k * NV * 3, (k + 1) * NV * 3), (v) => v * SCALE));
  const aoOff = NV * 18;
  const [aoFlat, aoHang, aoHeap] = [0, 1, 2].map((k) => new Uint8Array(buf, aoOff + k * NV, NV));
  const idxOff = aoOff + NV * 3 + ((NV * 3) % 2);
  const index = new Uint16Array(buf, idxOff, NT * 3);

  const small = window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.6 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pm.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.34;
  pm.dispose();

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  const key = new THREE.DirectionalLight(0xfff2dd, 3);
  key.position.set(-1.5, 1.7, 1.9);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.5, far: 6 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.006;
  key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight(0x9fd2ff, 1.3);
  rim.position.set(2, 0.6, -1.2);
  scene.add(key, rim);

  const rig = new THREE.Group(); // pointer parallax
  const body = new THREE.Group(); // stage pose
  rig.add(body);
  scene.add(rig);

  // ---- shirt
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(NV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const ao = new THREE.BufferAttribute(new Float32Array(NV), 1).setUsage(THREE.DynamicDrawUsage);
  const uv = new Float32Array(NV * 2);
  for (let i = 0; i < NV; i++) {
    uv[i * 2] = flat[i * 3] + 0.5;
    uv[i * 2 + 1] = flat[i * 3 + 1] + 0.5;
  }
  geo.setAttribute("position", pos);
  geo.setAttribute("aAo", ao);
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.addGroup(0, NT_CLOTH * 3, 0);
  geo.addGroup(NT_CLOTH * 3, (NT - NT_CLOTH) * 3, 1);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);

  const weave = weaveTexture();
  const cloth = new THREE.MeshPhysicalMaterial({
    color: 0xe9edf4,
    roughness: 0.82,
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xcfe2ff),
    side: THREE.DoubleSide,
    normalMap: weave,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  const uStain = { value: 1 };
  const uWet = { value: 0 };
  cloth.onBeforeCompile = (s) => {
    s.uniforms.uStain = uStain;
    s.uniforms.uWet = uWet;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aAo; varying float vAo; varying vec2 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAo = aAo; vP = uv - 0.5;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uStain; uniform float uWet; varying float vAo; varying vec2 vP;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
        float spot(vec2 p, vec2 c, float r){ float d = length(p-c) + (n2(p*34.)-.5)*r*.55 + (n2(p*90.)-.5)*r*.16;
          return smoothstep(r, r*.86, d) * (.5 + .5*smoothstep(r*.6, r*.96, d)); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float st = max(max(spot(vP, vec2(.09,.0), .085), spot(vP, vec2(-.1,-.17), .055)), max(spot(vP, vec2(.0,-.09), .022), spot(vP, vec2(-.13,.12), .03)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.5,.27,.09), st*uStain);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.74,.86,.97), uWet);
        diffuseColor.rgb *= mix(vec3(.2,.26,.42), vec3(1.), smoothstep(.05,1.,vAo));`,
      );
  };
  const button = new THREE.MeshPhysicalMaterial({ color: 0xe9dfca, roughness: 0.25, clearcoat: 1 });
  const shirt = new THREE.Mesh(geo, [cloth, button]);
  shirt.castShadow = shirt.receiveShadow = true;
  shirt.frustumCulled = false;
  body.add(shirt);

  // ---- hanger and line
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0a743, metalness: 1, roughness: 0.24, envMapIntensity: 1.8 });
  const hanger = new THREE.Group();
  const V = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  const hook: THREE.Vector3[] = [V(0, 0.335), V(0, 0.39), V(0, 0.412)];
  for (let i = 0; i < 12; i++) {
    const a = 0.25 + (4.25 * i) / 11;
    hook.push(V(0.032 * Math.sin(a), 0.45 - 0.032 * Math.cos(a)));
  }
  const tubes: THREE.BufferGeometry[] = [
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hook), 80, 0.0034, 10),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.2, 0.288), V(-0.18, 0.303), V(-0.1, 0.325), V(0, 0.338), V(0.1, 0.325), V(0.18, 0.303), V(0.2, 0.288)]), 60, 0.0055, 10),
    new THREE.CylinderGeometry(0.0035, 0.0035, 8, 8),
  ];
  hanger.add(new THREE.Mesh(tubes[0], gold), new THREE.Mesh(tubes[1], gold));
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.9 });
  const rope = new THREE.Mesh(tubes[2], ropeMat);
  rope.rotation.z = Math.PI / 2 - 0.03;
  rope.position.y = 0.478;
  const line = new THREE.Group();
  line.add(rope);
  body.add(hanger);
  rig.add(line);

  // ---- iron
  const iron = new THREE.Group();
  const navy = new THREE.MeshPhysicalMaterial({ color: 0x0b2250, roughness: 0.3, clearcoat: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 1, roughness: 0.18 });
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    o.material = name === "gold" ? gold : name === "steel" ? steel : navy;
    o.castShadow = o.receiveShadow = true;
  });
  gltf.scene.rotation.x = Math.PI / 2; // sole towards the cloth
  iron.add(gltf.scene);
  iron.scale.setScalar(0.4);
  body.add(iron);

  // ---- parcel band
  const bandTex = bandTexture(logo);
  const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.6 });
  const bandSide = new THREE.MeshStandardMaterial({ color: 0x0b2250, roughness: 0.6 });
  const bandGeo = new THREE.BoxGeometry(0.384, 0.07, 0.152);
  const band = new THREE.Mesh(bandGeo, [bandSide, bandSide, bandSide, bandSide, bandMat, bandSide]);
  band.castShadow = band.receiveShadow = true;
  body.add(band);

  // ---- bubbles
  const NB = small ? 46 : 90;
  const bubbleGeo = new THREE.SphereGeometry(1, 20, 14);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.26, roughness: 0.02, metalness: 0.1,
    iridescence: 1, iridescenceIOR: 1.5, envMapIntensity: 3, depthWrite: false,
  });
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, NB);
  bubbles.frustumCulled = false;
  const seeds = Array.from({ length: NB }, (_, i) => {
    const r = (k: number) => {
      const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    return { x: (r(1) - 0.5) * 2.4, z: (r(2) - 0.45) * 1.1, s: 0.01 + 0.05 * r(3) ** 3, v: 0.12 + 0.22 * r(4), o: r(5) * 2 };
  });
  rig.add(bubbles);

  let stage = 0;
  let enter = 0;
  let running = false;
  let raf = 0;
  let px = 0, py = 0, rx = 0, ry = 0;
  let baseZ = 3;
  let baseY = 0;
  const t0 = performance.now();
  const dummy = new THREE.Object3D();
  const out = pos.array as Float32Array;
  const aoArr = ao.array as Float32Array;

  function pose(t: number) {
    const p = stage;
    const wHeap = p < 1 ? 1 - 0.72 * smooth(0.15, 1, p) : 0.28 * (1 - smooth(1.15, 1.8, p));
    const wFlat = smooth(2.2, 2.75, p);
    const wHang = 1 - Math.max(wHeap, wFlat);
    const swirl = bell(p, 1, 0.75);
    const wind = bell(p, 2, 0.6);
    const iq = clamp01((p - 2.6) / 0.72); // iron's way down the shirt
    const ironY = 0.34 - 0.84 * iq;
    const wrinkle = 0.0085 * smooth(2.2, 2.6, p) * (1 - smooth(3.3, 3.4, p));
    const f1 = Math.PI * smooth(3.42, 3.62, p);
    const f2 = Math.PI * smooth(3.54, 3.74, p);
    const f3 = Math.PI * smooth(3.7, 3.94, p);
    const A = 0.165;

    for (let i = 0, j = 0; i < NV; i++, j += 3) {
      const fx = flat[j], fy = flat[j + 1];
      let x = hang[j] * wHang + fx * wFlat + heap[j] * wHeap;
      let y = hang[j + 1] * wHang + fy * wFlat + heap[j + 1] * wHeap;
      let z = hang[j + 2] * wHang + flat[j + 2] * wFlat + heap[j + 2] * wHeap;
      if (swirl > 0.001) {
        // spin-cycle twist: each height turns by a different amount, plus a rolling wave
        const a = swirl * (1.5 * Math.sin(y * 3.2 + t * 0.9) + 0.5 * Math.sin(y * 9 - t * 1.7));
        const c = Math.cos(a), s = Math.sin(a);
        const nx = x * c - z * s;
        z = x * s + z * c;
        x = nx + swirl * 0.035 * Math.sin(y * 11 + t * 2.1);
        y += swirl * 0.03 * Math.sin(fx * 13 + t * 1.6);
        z += swirl * 0.028 * Math.sin(fx * 21 + fy * 15 + t * 2.3);
      }
      if (wind > 0.001) {
        const d = clamp01((0.3 - fy) / 0.75);
        z += wind * d * d * (0.075 * Math.sin(t * 1.5 - fy * 4 + fx * 2) + 0.03 * Math.sin(t * 2.7 + fx * 9 - fy * 7) + 0.035);
        x += wind * d * d * 0.03 * Math.sin(t * 1.5 + 0.8);
      }
      if (wrinkle > 0) {
        const left = 1 - smooth(ironY - 0.02, ironY + 0.09, fy);
        const n = Math.sin(fx * 31 + 7 * Math.sin(fy * 9)) + Math.sin(fy * 37 + 6 * Math.sin(fx * 11 + 2)) * 0.9 + Math.sin((fx + fy) * 58 + 3 * Math.sin(fx * 17)) * 0.5;
        z += wrinkle * left * n;
      }
      if (f1 > 0) {
        const s1 = -A - fx, s2 = fx - A;
        if (s1 > 0) {
          bend(s1, z, f1, 0.012);
          x = -A - bent[0];
          z = bent[1];
        } else if (s2 > 0 && f2 > 0) {
          bend(s2, z, f2, 0.019);
          x = A + bent[0];
          z = bent[1];
        }
      }
      if (f3 > 0) {
        const s3 = -0.05 - y;
        if (s3 > 0) {
          bend(s3, z, f3, 0.036);
          y = -0.05 - bent[0];
          z = bent[1];
        }
        z += 0.03 * (f3 / Math.PI);
      }
      out[j] = x;
      out[j + 1] = y;
      out[j + 2] = z;
      aoArr[i] = (aoHang[i] * wHang + aoFlat[i] * wFlat + aoHeap[i] * wHeap) / 255;
    }
    pos.needsUpdate = ao.needsUpdate = true;
    geo.computeVertexNormals();

    uStain.value = 1 - smooth(0.45, 1.1, p);
    uWet.value = smooth(0.5, 0.95, p) * (1 - smooth(1.4, 2, p));

    // hanger drops in for the drying stage and lifts away before pressing
    const h = smooth(1.45, 1.85, p) * (1 - smooth(2.12, 2.4, p));
    hanger.visible = line.visible = h > 0.001;
    hanger.position.y = (1 - h) * 0.9;
    line.position.y = (1 - h) * 0.9;
    const swing = 0.07 * wind * Math.sin(t * 1.1);

    // iron glides down in sweeps
    const on = smooth(2.42, 2.62, p) * (1 - smooth(3.3, 3.48, p));
    iron.visible = on > 0.001;
    const sweep = Math.sin(iq * Math.PI * 5);
    iron.position.set(sweep * 0.16 + (1 - on) * (p < 3 ? 0.9 : -0.9), ironY + 0.02, 0.014 + (1 - on) * 0.7);
    iron.rotation.z = Math.PI / 2 + 0.55 * Math.cos(iq * Math.PI * 5) * (on > 0.99 ? 1 : on) + 0.25;

    const b = smooth(3.93, 4, p);
    band.visible = b > 0.001;
    band.position.set(0, 0.1 + (1 - b) * 0.16, -0.022);
    band.scale.set(1 + (1 - b) * 0.35, 1, 1 + (1 - b) * 1.2);

    // overall pose of the shirt for each stage
    const press = smooth(2.3, 2.7, p) * (1 - smooth(3.32, 3.6, p));
    const folded = smooth(3.6, 4, p);
    body.rotation.set(
      -0.82 * press - 0.12 * folded + 0.1 * wHeap,
      (1 - smooth(0, 1, p)) * 0.25 + swirl * 0.5 * Math.sin(t * 0.5) + swing * 1.4 - 0.42 * folded,
      swirl * 0.35 * Math.sin(t * 0.7) + swing + 0.05 * folded + 0.12 * press,
    );
    body.position.set(0, 0.04 * wHang + 0.02 * wFlat - 0.24 * folded, 0);
    const e = 0.18 + 0.82 * enter;
    body.scale.setScalar(e * (1 + 0.42 * wHeap + 0.72 * folded));

    bubbles.visible = swirl > 0.01;
    if (bubbles.visible) {
      for (let i = 0; i < NB; i++) {
        const q = seeds[i];
        const yy = ((q.o + t * q.v) % 2) - 1;
        dummy.position.set(q.x + 0.05 * Math.sin(t + q.o * 9), yy, q.z);
        dummy.scale.setScalar(q.s * swirl * smooth(-1, -0.8, yy) + 1e-5);
        dummy.updateMatrix();
        bubbles.setMatrixAt(i, dummy.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    }
  }

  function frame() {
    raf = running ? requestAnimationFrame(frame) : 0;
    const t = still ? 0 : (performance.now() - t0) / 1000; // reduced motion: only scrolling moves things
    rx += (px - rx) * 0.06;
    ry += (py - ry) * 0.06;
    rig.rotation.set(ry * 0.12, rx * 0.28, 0);
    pose(t);
    camera.position.set(0, baseY, baseZ);
    camera.lookAt(0, baseY, 0);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the ~1 unit wide shirt inside narrow phone screens
    baseZ = Math.max(2.75, 2.05 / camera.aspect);
    baseY = camera.aspect < 0.8 ? -0.12 : -0.02;
    camera.updateProjectionMatrix();
    if (!running) frame();
  }
  resize();

  return {
    setStage: (p) => { stage = p; },
    setEnter: (e) => { enter = e; },
    setPointer: (x, y) => { px = x; py = y; },
    setRunning: (on) => {
      if (on === running) return;
      running = on;
      if (on && !raf) raf = requestAnimationFrame(frame);
    },
    resize,
    dispose: () => {
      running = false;
      cancelAnimationFrame(raf);
      [geo, bandGeo, bubbleGeo, ...tubes].forEach((g) => g.dispose());
      [cloth, button, gold, navy, steel, ropeMat, bandMat, bandSide, bubbleMat].forEach((m) => m.dispose());
      gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      bubbles.dispose();
      weave.dispose();
      bandTex.dispose();
      env.dispose();
      room.dispose();
      renderer.dispose();
    },
  };
}
