"use client";

import { getCity } from "@/lib/trip/cities";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { MODES, modelOf, type ModeId, type Place } from "@/lib/trip/places";
import type { SimState, Timeline } from "@/lib/trip/timeline";
import {
  REAL_M_PER_WORLD, buildStops, heightOf, standOffOf, partyMembers, poseAt, toWorld,
  type Vec2,
} from "@/lib/trip/world";

export type ViewMode = "3rd" | "1st";
export type SceneStatus = { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string };

export interface SceneFrame {
  state: SimState;
  view: ViewMode;
  playing: boolean;
}
export interface SceneHandle {
  update(frame: SceneFrame): void;
  /** 3인칭은 처음 시점으로, 1인칭은 정면으로 돌아간다 */
  resetView(): void;
}
interface Props {
  timeline: Timeline;
  adults: number;
  kids: number;
  onStatus: (s: SceneStatus) => void;
  ref?: Ref<SceneHandle>;
}

const MODEL_BASE = "/models/";
const EYE_HEIGHT = 1.6;
const FOV_H = (90 * Math.PI) / 180;
const CHAR_SCALE_3RD = 1.7;
const FOLLOW_DIST = 95;
const ELEVATION = 0.95;
const AZIMUTH = 0.55;
const DIST_MIN = 20;
const DIST_MAX = 1600;
const ROUTE_REST = 0xfff1d0;
const ROUTE_DONE = 0xe8571a;

const ROUTE_STYLE: Record<ModeId, { dash: number; gap: number; width: number }> = {
  walk: { dash: 0.7, gap: 1.1, width: 0.9 },
  bike: { dash: 2.2, gap: 1.3, width: 1.1 },
  bus: { dash: 1, gap: 0, width: 1.7 },
  metro: { dash: 3.2, gap: 2, width: 1.3 },
  taxi: { dash: 1, gap: 0, width: 1.1 },
  train: { dash: 1, gap: 0, width: 2.3 },
};


const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}
const distToPolyline = (p: Vec2, pts: Vec2[]) => {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distToSegment(p, pts[i], pts[i + 1]));
  return d;
};

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelSprite(): { sprite: THREE.Sprite; set: (text: string) => void } {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 96;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false, toneMapped: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 10;
  let last = "";
  const set = (text: string) => {
    if (text === last) return;
    last = text;
    const g = canvas.getContext("2d")!;
    g.clearRect(0, 0, 512, 96);
    g.fillStyle = "rgba(255,255,255,0.94)";
    g.beginPath(); g.roundRect(6, 8, 500, 80, 40); g.fill();
    g.fillStyle = "#2a1f18";
    g.font = "600 40px 'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 256, 50);
    tex.needsUpdate = true;
  };
  sprite.scale.set(0.22, 0.042, 1);
  return { sprite, set };
}

function badgeSprite(mode: ModeId, count: number): THREE.Sprite {
  const tex = canvasTexture(128, 128, (g) => {
    g.fillStyle = "#fff"; g.strokeStyle = "#c2410c"; g.lineWidth = 8;
    g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke();
    g.font = "70px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(MODES[mode].icon, 64, 70);
    if (count > 1) {
      g.fillStyle = "#c2410c"; g.beginPath(); g.roundRect(70, 88, 56, 36, 18); g.fill();
      g.fillStyle = "#fff"; g.font = "bold 26px sans-serif"; g.fillText(`×${count}`, 98, 107);
    }
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, toneMapped: false, depthTest: false }));
  sp.scale.set(3.4, 3.4, 1);
  sp.renderOrder = 9;
  return sp;
}

/** glTF의 메시를 모아 같은 모양을 여러 번 그린다 */
function instanceAll(src: THREE.Object3D, matrices: THREE.Matrix4[], into: THREE.Object3D) {
  if (!matrices.length) return;
  src.updateWorldMatrix(true, true);
  const inv = src.matrixWorld.clone().invert();
  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const rel = inv.clone().multiply(mesh.matrixWorld);
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(rel)));
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    into.add(im);
  });
}

function shadowAll(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
  });
}

/** 건물과 나무가 캐릭터를 가리면 그 부분만 반투명하게 만드는 셰이더 값(radius 0이면 꺼짐) */
const xray = { uFocus: { value: new THREE.Vector3() }, uRadius: { value: 0 } };

function makeSeeThrough(root: THREE.Object3D, done: Set<THREE.Material>) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (done.has(mat) || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      done.add(mat);
      // 블렌딩 대신 alpha-to-coverage를 쓰면 정렬 문제 없이 반투명하게 보인다
      mat.alphaToCoverage = true;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFocus = xray.uFocus;
        sh.uniforms.uRadius = xray.uRadius;
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform vec3 uFocus;\nuniform float uRadius;")
          .replace("#include <opaque_fragment>", `
            if (uRadius > 0.0) {
              float vd = vViewPosition.z;
              float fd = -uFocus.z;
              if (vd > 0.0 && vd < fd * 0.98) {
                float d = length(-vViewPosition.xy / vd - uFocus.xy / fd) * fd;
                diffuseColor.a *= mix(0.1, 1.0, smoothstep(uRadius * 0.55, uRadius, d));
              }
            }
            #include <opaque_fragment>`);
      };
      mat.needsUpdate = true;
    }
  });
}

function uniquePlaces(tl: Timeline): Place[] {
  const seen = new Map<string, Place>();
  for (const s of tl.segments) seen.set(s.to.id, s.to);
  return [...seen.values()];
}

export function ModelScene({ timeline, adults, kids, onStatus, ref }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneHandle>({ update: () => {}, resetView: () => {} });
  const onStatusRef = useRef(onStatus);
  useEffect(() => {
    onStatusRef.current = onStatus;
  });
  useImperativeHandle(ref, () => ({
    update: (f) => apiRef.current.update(f),
    resetView: () => apiRef.current.resetView(),
  }), []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = "absolute inset-0 size-full touch-none";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0xe9d3b0);
    const fog = new THREE.Fog(fogColor, 140, 620);
    scene.fog = fog;
    const camera = new THREE.PerspectiveCamera(55, 1, 0.2, 2500);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    scene.add(new THREE.HemisphereLight(0xffe9cc, 0x5b4a30, 1.0));
    const sun = new THREE.DirectionalLight(0xffd9a0, 3.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 400 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.3;
    scene.add(sun, sun.target);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: "varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "varying vec3 p;void main(){float h=normalize(p).y;vec3 a=vec3(.91,.83,.69),b=vec3(.32,.55,.86);gl_FragColor=vec4(mix(a,b,smoothstep(-.02,.5,h)),1.);}",
      }),
    );
    scene.add(sky);
    const cloudTex = canvasTexture(256, 128, (g) => {
      const rnd = mulberry(3);
      for (let i = 0; i < 26; i++) {
        const x = 40 + rnd() * 176, y = 40 + rnd() * 48, r = 18 + rnd() * 26;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    const clouds: THREE.Sprite[] = [];
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      const ang = (i / 14) * Math.PI * 2, rad = 1300;
      sp.position.set(Math.cos(ang) * rad, 380 + (i % 3) * 70, Math.sin(ang) * rad);
      sp.scale.set(520, 260, 1);
      scene.add(sp); clouds.push(sp);
    }

    const places = uniquePlaces(timeline);
    const centers = new Map(places.map((p) => [p.id, toWorld(p)]));
    const stops = buildStops(timeline);

    // ---- 크기 ----
    const resize = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // three의 fov는 세로 기준이다. 1인칭은 가로 시야각 90°에 맞춘다.
      camera.fov = viewMode === "1st" ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(FOV_H / 2) / camera.aspect)) : 55;
      camera.updateProjectionMatrix();
    };
    let viewMode: ViewMode = "3rd";
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    cleanups.push(() => ro.disconnect());

    // ---- 상호작용 ----
    // 3인칭 카메라는 현재 위치를 따라간다. dist 0은 기본 거리, pan은 따라가는 위치에서 벗어난 정도다.
    const cam3 = { dist: 0, panX: 0, panZ: 0, az: AZIMUTH, el: ELEVATION };
    const look = { yaw: 0, pitch: 0 };
    let dragging = false;
    let rotating = false;
    let lx = 0, ly = 0;
    const cv = renderer.domElement;
    const onDown = (e: PointerEvent) => { dragging = true; rotating = e.button === 2 || e.shiftKey; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); };
    const onUp = (e: PointerEvent) => { dragging = false; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      if (viewMode === "1st") {
        look.yaw = Math.max(-Math.PI, Math.min(Math.PI, look.yaw - dx * 0.005));
        look.pitch = Math.max(-0.9, Math.min(0.9, look.pitch + dy * 0.004));
      } else if (rotating) {
        cam3.az -= dx * 0.006;
        cam3.el = Math.max(0.2, Math.min(1.45, cam3.el + dy * 0.005));
      } else {
        // 화면 오른쪽·앞쪽 방향의 지면 벡터로 옮긴다
        const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
        const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0));
        const k = (cam3.dist || FOLLOW_DIST) * 0.0022;
        cam3.panX += (-dx * r.x + dy * f.x) * k;
        cam3.panZ += (-dx * r.z + dy * f.z) * k;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (viewMode !== "3rd") return;
      e.preventDefault();
      cam3.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, (cam3.dist || FOLLOW_DIST) * Math.exp(e.deltaY * 0.0012)));
    };
    const reset = () => { cam3.dist = 0; cam3.panX = 0; cam3.panZ = 0; cam3.az = AZIMUTH; cam3.el = ELEVATION; look.yaw = 0; look.pitch = 0; };
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("wheel", onWheel, { passive: false });
    cv.addEventListener("dblclick", reset);
    const noMenu = (e: Event) => e.preventDefault();
    cv.addEventListener("contextmenu", noMenu);
    cleanups.push(() => {
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("wheel", onWheel);
      cv.removeEventListener("dblclick", reset);
      cv.removeEventListener("contextmenu", noMenu);
    });

    // ---- 모델 불러오기와 장면 만들기 ----
    const loader = new GLTFLoader();
    const load = (name: string) => loader.loadAsync(`${MODEL_BASE}${name}.glb`).then((g) => g.scene);
    const names = [...new Set(["character", "buildings", "trees", "props", ...places.map((p) => modelOf(p))])];

    interface Member { root: THREE.Object3D; limbs: Record<string, THREE.Object3D | undefined>; spec: ReturnType<typeof partyMembers>[number]; phase: number }
    const members: Member[] = [];
    let charScale = CHAR_SCALE_3RD;
    const labels = new Map<string, ReturnType<typeof labelSprite>>();
    const routeParts: { quads: { mesh: THREE.Mesh; end: number }[]; done: number }[] = [];
    const midLabels: THREE.Sprite[] = [];
    const badges = new Map<ModeId, THREE.Sprite>();
    const restMat = new THREE.MeshBasicMaterial({ color: ROUTE_REST, toneMapped: false });
    const doneMat = new THREE.MeshBasicMaterial({ color: ROUTE_DONE, toneMapped: false });
    let ready = false;
    const landmarks: THREE.Object3D[] = [];
    const scatter = scene;
    const scatterGroup = new THREE.Group();

    Promise.all(names.map(load)).then((loaded) => {
      if (disposed) return;
      const models = Object.fromEntries(names.map((n, i) => [n, loaded[i]])) as Record<string, THREE.Object3D>;
      // 같은 모델을 여러 장소가 쓰면 복제해서 쓴다
      const usedModels = new Set<string>();
      const by: Record<string, THREE.Object3D> = { ...models };
      for (const p of places) {
        const m = modelOf(p);
        by[p.id] = usedModels.has(m) ? models[m].clone(true) : models[m];
        usedModels.add(m);
      }

      // 지면
      const grass = canvasTexture(1024, 1024, (g) => {
        const rnd = mulberry(5);
        g.fillStyle = "#6f8a3d"; g.fillRect(0, 0, 1024, 1024);
        // 크고 부드러운 색 얼룩: 잔디밭, 흙, 낙엽 지대
        for (let i = 0; i < 90; i++) {
          const x = rnd() * 1024, y = rnd() * 1024, r = 60 + rnd() * 160;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          const c = ["130,160,70", "96,126,52", "168,140,66", "150,104,56", "118,150,84"][i % 5];
          gr.addColorStop(0, `rgba(${c},0.55)`); gr.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 9000; i++) {
          g.fillStyle = ["#86994a", "#5d7330", "#a39a42", "#b27a3a", "#4f6a2c"][i % 5] + "88";
          g.fillRect(rnd() * 1024, rnd() * 1024, 2, 3 + rnd() * 6);
        }
      });
      grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
      grass.repeat.set(26, 26);
      grass.anisotropy = 8;
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      // 시내를 흐르는 강
      const seine = new THREE.CatmullRomCurve3(getCity(places[0].city).river.map(([la, lo]) => { const w = toWorld({ lat: la, lon: lo, city: places[0].city }); return new THREE.Vector3(w.x, 0, w.z); }));
      const seinePts = seine.getPoints(120);
      const riverHalf = 9;
      const pos: number[] = [];
      const idx: number[] = [];
      seinePts.forEach((p, i) => {
        const a = seinePts[Math.max(0, i - 1)], b = seinePts[Math.min(seinePts.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        pos.push(p.x + nx * riverHalf, 0.1, p.z + nz * riverHalf, p.x - nx * riverHalf, 0.1, p.z - nz * riverHalf);
        if (i < seinePts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      });
      const rg = new THREE.BufferGeometry();
      rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      rg.setIndex(idx);
      rg.computeVertexNormals();
      const water = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x2f7197, roughness: 0.12, metalness: 0.15 }));
      water.receiveShadow = true;
      scene.add(water);
      const riverLine: Vec2[] = seinePts.map((p) => ({ x: p.x, z: p.z }));
      // 강둑(돌 제방)
      const bank = new THREE.Mesh(
        (() => {
          const bp: number[] = []; const bi: number[] = [];
          seinePts.forEach((p, i) => {
            const a = seinePts[Math.max(0, i - 1)], b = seinePts[Math.min(seinePts.length - 1, i + 1)];
            const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
            const nx = -dz / len, nz = dx / len, hw = riverHalf + 2.6;
            bp.push(p.x + nx * hw, 0.05, p.z + nz * hw, p.x - nx * hw, 0.05, p.z - nz * hw);
            if (i < seinePts.length - 1) { const k = i * 2; bi.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
          });
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3)); g.setIndex(bi); g.computeVertexNormals();
          return g;
        })(),
        new THREE.MeshStandardMaterial({ color: 0xb9ab8c, roughness: 0.95 }),
      );
      bank.receiveShadow = true;
      scene.add(bank);

      // 랜드마크와 광장
      const order = new Map(places.map((p, i) => [p.id, i + 1]));
      for (const p of places) {
        const c = centers.get(p.id)!;
        const model = by[p.id];
        model.position.set(c.x, 0, c.z);
        shadowAll(model);
        scene.add(model);
        landmarks.push(model);
        const plaza = new THREE.Mesh(new THREE.CircleGeometry(standOffOf(p) * 1.1, 40), new THREE.MeshStandardMaterial({ color: 0xb8a98a, roughness: 0.95 }));
        plaza.rotation.x = -Math.PI / 2; plaza.position.set(c.x, 0.03, c.z); plaza.receiveShadow = true;
        scene.add(plaza);
        const lab = labelSprite();
        lab.set(`${order.get(p.id)}. ${p.name}`);
        lab.sprite.position.set(c.x, heightOf(p) + 6, c.z);
        scene.add(lab.sprite);
        labels.set(p.id, lab);
      }

      // 이동 경로
      const routeSegs: [Vec2, Vec2][] = [];
      timeline.segments.forEach((seg, i) => {
        if (seg.kind !== "move" || !seg.mode) return;
        const a = stops[i].from, b = stops[i].to;
        routeSegs.push([a, b]);
        const roadLen = Math.hypot(b.x - a.x, b.z - a.z);
        const road = new THREE.Mesh(new THREE.PlaneGeometry(7, roadLen), new THREE.MeshStandardMaterial({ color: 0x6a6c70, roughness: 0.9 }));
        road.rotation.order = "YXZ";
        road.rotation.set(-Math.PI / 2, Math.atan2(b.x - a.x, b.z - a.z), 0);
        road.position.set((a.x + b.x) / 2, 0.06, (a.z + b.z) / 2);
        road.receiveShadow = true;
        scene.add(road);
        const st = ROUTE_STYLE[seg.mode];
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const quads: { mesh: THREE.Mesh; end: number }[] = [];
        const step = st.dash + st.gap;
        for (let d = 0; d < L; d += step) {
          const len = Math.min(st.dash, L - d);
          const mid = d + len / 2;
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(st.width, len), restMat);
          mesh.rotation.order = "YXZ";
          mesh.rotation.set(-Math.PI / 2, yaw, 0);
          mesh.position.set(a.x + ((b.x - a.x) * mid) / L, 0.12, a.z + ((b.z - a.z) * mid) / L);
          scene.add(mesh);
          quads.push({ mesh, end: (d + len) / L });
        }
        routeParts[i] = { quads, done: 0 };
        const ml = labelSprite();
        ml.set(`${MODES[seg.mode].icon} ${Math.round(seg.plannedMin)}분`);
        ml.sprite.scale.set(0.11, 0.021, 1);
        ml.sprite.position.set((a.x + b.x) / 2, 3.2, (a.z + b.z) / 2);
        scene.add(ml.sprite);
        midLabels.push(ml.sprite);
      });

      // 가로등과 벤치(경로를 따라)
      const lanterns: THREE.Matrix4[] = [];
      const benches: THREE.Matrix4[] = [];
      for (const [a, b] of routeSegs) {
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        for (let d = 8, n = 0; d < L - 8; d += 20, n++) {
          const side = n % 2 ? 1 : -1;
          lanterns.push(new THREE.Matrix4().makeTranslation(a.x + ((b.x - a.x) * d) / L + nx * 3.2 * side, 0, a.z + ((b.z - a.z) * d) / L + nz * 3.2 * side));
          if (n % 3 === 1) benches.push(new THREE.Matrix4().compose(
            new THREE.Vector3(a.x + ((b.x - a.x) * (d + 6)) / L - nx * 3 * side, 0, a.z + ((b.z - a.z) * (d + 6)) / L - nz * 3 * side),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), 0)), new THREE.Vector3(1.3, 1.3, 1.3)));
        }
      }
      const props = by.props;
      instanceAll(props.getObjectByName("lantern")!, lanterns, scene);
      instanceAll(props.getObjectByName("bench")!, benches, scene);

      // 건물과 나무 흩뿌리기
      const rnd = mulberry(20261217);
      const xs = [...centers.values()].map((c) => c.x), zs = [...centers.values()].map((c) => c.z);
      const pad = 150;
      const box = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad };
      const centerList = [...centers.values()];
      const standList = stops.filter(Boolean).map((st) => st.from);
      const free = (p: Vec2, placeR: number, routeR: number, riverR: number) =>
        centerList.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > placeR) &&
        standList.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > routeR + 4) &&
        routeSegs.every(([a, b]) => distToSegment(p, a, b) > routeR) &&
        distToPolyline(p, riverLine) > riverR;
      const bMats: Record<string, THREE.Matrix4[]> = { b0: [], b1: [], b2: [] };
      const tMats: Record<string, THREE.Matrix4[]> = { t0: [], t1: [], t2: [], t3: [] };
      for (let i = 0, tries = 0; i < 170 && tries < 4000; tries++) {
        const p = { x: box.x0 + rnd() * (box.x1 - box.x0), z: box.z0 + rnd() * (box.z1 - box.z0) };
        if (!free(p, 80, 16, 22)) continue;
        bMats[`b${i % 3}`].push(new THREE.Matrix4().compose(
          new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.round(rnd() * 4) * (Math.PI / 2), 0)), new THREE.Vector3(1, 1, 1)));
        i++;
      }
      for (let i = 0, tries = 0; i < 650 && tries < 9000; tries++) {
        const p = { x: box.x0 + rnd() * (box.x1 - box.x0), z: box.z0 + rnd() * (box.z1 - box.z0) };
        if (!free(p, 62, 11, 12)) continue;
        const s = 0.8 + rnd() * 0.9;
        tMats[`t${i % 4}`].push(new THREE.Matrix4().compose(
          new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3(s, s, s)));
        i++;
      }
      scatter.add(scatterGroup);
      const seeThrough = new Set<THREE.Material>();
      for (const [n, m] of Object.entries(bMats)) instanceAll(by.buildings.getObjectByName(n)!, m, scatterGroup);
      for (const [n, m] of Object.entries(tMats)) instanceAll(by.trees.getObjectByName(n)!, m, scatterGroup);
      makeSeeThrough(scatterGroup, seeThrough);
      landmarks.forEach((m) => makeSeeThrough(m, seeThrough));

      // 캐릭터와 수단 아이콘
      const base = by.character.getObjectByName("character")!;
      shadowAll(base);
      partyMembers(adults, kids).forEach((spec, i) => {
        const root = i === 0 ? base : base.clone(true);
        const limbs: Member["limbs"] = {};
        for (const n of ["legL", "legR", "armL", "armR"]) limbs[n] = root.getObjectByName(n);
        members.push({ root, limbs, spec, phase: i * 0.9 });
        scene.add(root);
      });
      for (const s of timeline.segments) {
        if (s.mode && s.mode !== "walk" && !badges.has(s.mode)) {
          const b = badgeSprite(s.mode, adults + kids); b.visible = false; scene.add(b); badges.set(s.mode, b);
        }
      }

      ready = true;
      resize();
      onStatusRef.current({ kind: "ready" });
    }).catch((e: unknown) => {
      if (disposed) return;
      const detail = e instanceof Error ? e.message : "";
      onStatusRef.current({ kind: "error", message: `3D 모델 파일을 불러오지 못했습니다. public/models 의 GLB 파일과 네트워크를 확인해 주세요. ${detail}`.trim() });
    });

    // ---- 프레임 갱신 ----
    const camPos = new THREE.Vector3();
    let camInit = false;
    const follow = { x: 0, z: 0 };
    let followInit = false;
    let pitch1 = 0.03;
    let lastTime = performance.now();
    let walkPhase = 0;
    let lastWScale = 1;
    const tmp = new THREE.Vector3();

    apiRef.current = {
      resetView: reset,
      update: ({ state, view }) => {
        if (!ready || document.hidden) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        if (view !== viewMode) {
          viewMode = view;
          look.yaw = 0; look.pitch = 0;
          resize();
        }
        const pose = poseAt(timeline, stops, state);
        const seg = state.segment;
        const mode = seg.kind === "move" ? seg.mode : "walk";
        const person = mode === "walk";
        const first = view === "1st";
        const swing = pose.moving ? 1 : 0;
        walkPhase += dt * (mode === "walk" ? 9 : 0) * swing;

        // 캐릭터와 일행
        const sw = Math.sin(walkPhase);
        const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
        const rx = Math.cos(pose.yaw), rz = -Math.sin(pose.yaw);
        for (const m of members) {
          const { spec, root, limbs } = m;
          root.visible = person && (spec.lead ? !first : true);
          // 1인칭에서는 일행이 내 옆과 앞쪽에서 함께 걷는다. 3인칭에서는 내 뒤로 선다.
          const unit = first ? 1.15 : charScale;
          const back = first ? -(1.8 + (spec.back - 1.3) * 0.25) : spec.back * unit;
          const side = spec.side * unit * (first ? 1.2 : 1);
          root.position.set(pose.x + rx * side - fx * back, Math.abs(sw) * 0.05 * swing, pose.z + rz * side - fz * back);
          root.rotation.y = pose.yaw;
          root.scale.setScalar(first ? (spec.child ? 0.72 : 1) : charScale * (spec.child ? 0.72 : 1));
          const sp = Math.sin(walkPhase + m.phase) * 0.7 * swing;
          if (limbs.legL) limbs.legL.rotation.x = sp;
          if (limbs.legR) limbs.legR.rotation.x = -sp;
          if (limbs.armL) limbs.armL.rotation.x = -sp;
          if (limbs.armR) limbs.armR.rotation.x = sp;
        }
        for (const [m, b] of badges) {
          b.visible = !first && !person && m === mode;
          if (b.visible) b.position.set(pose.x, 3.4, pose.z);
        }

        // 지나온 경로 색
        const curIdx = timeline.segments.indexOf(seg);
        routeParts.forEach((rp, i) => {
          if (!rp) return;
          const f = i < curIdx ? 1 : i === curIdx ? state.fraction : 0;
          const doneCount = rp.quads.filter((q) => q.end <= f + 1e-6).length;
          if (doneCount === rp.done) return;
          rp.quads.forEach((q, k) => { q.mesh.material = k < doneCount ? doneMat : restMat; });
          rp.done = doneCount;
        });

        // 라벨
        for (const sp of midLabels) sp.visible = !first;
        for (const p of places) {
          const lab = labels.get(p.id);
          const c = centers.get(p.id);
          if (!lab || !c) continue;
          if (first) {
            const km = (Math.hypot(c.x - pose.x, c.z - pose.z) * REAL_M_PER_WORLD) / 1000;
            lab.set(`${p.name} · ${km.toFixed(1)}km`);
            lab.sprite.scale.set(0.3, 0.056, 1);
          } else {
            lab.set(`${places.indexOf(p) + 1}. ${p.name}`);
            lab.sprite.scale.set(0.22, 0.042, 1);
          }
        }

        // 카메라
        if (first) {
          const baseYaw = pose.yaw;
          const H = heightOf(seg.to);
          const so = standOffOf(seg.to);
          const targetPitch = seg.kind === "stay" ? Math.min((28 * Math.PI) / 180, Math.atan2(H * 0.5, so)) : 0.03;
          pitch1 = damp(pitch1, targetPitch, 3, dt);
          const bob = mode === "walk" || mode === "bike" ? Math.sin(walkPhase * (mode === "bike" ? 0.5 : 1)) * 0.035 * swing : 0;
          camera.position.set(pose.x, EYE_HEIGHT + bob, pose.z);
          camera.rotation.order = "YXZ";
          camera.rotation.y = baseYaw + Math.PI + look.yaw;
          camera.rotation.x = pitch1 + look.pitch;
          camera.rotation.z = 0;
          camInit = false;
          followInit = false;
          xray.uRadius.value = 0;
          fog.near = 140; fog.far = 620;
          scatterGroup.visible = true;
          for (const m of landmarks) m.scale.setScalar(1);
          sun.castShadow = true;
          charScale = CHAR_SCALE_3RD;
          lastWScale = 1;
          sun.position.set(pose.x - 70, 90, pose.z + 60);
          sun.target.position.set(pose.x, 0, pose.z);
        } else {
          const d = cam3.dist || FOLLOW_DIST;
          // 전체 지도를 볼 때는 흩어진 건물과 나무를 숨겨 경로와 장소가 잘 보이게 한다
          scatterGroup.visible = d < 260;
          // 현재 위치를 부드럽게 따라간다
          if (!followInit) { follow.x = pose.x; follow.z = pose.z; followInit = true; }
          else {
            const k = 1 - Math.exp(-6 * dt);
            follow.x += (pose.x - follow.x) * k;
            follow.z += (pose.z - follow.z) * k;
          }
          const tx = follow.x + cam3.panX, tz = follow.z + cam3.panZ;
          tmp.set(tx - Math.sin(cam3.az) * d * Math.cos(cam3.el), d * Math.sin(cam3.el), tz - Math.cos(cam3.az) * d * Math.cos(cam3.el));
          if (camInit) camPos.lerp(tmp, 1 - Math.exp(-8 * dt)); else camPos.copy(tmp);
          camInit = true;
          camera.position.copy(camPos);
          camera.lookAt(tx, 0, tz);
          // 가려진 캐릭터(또는 이동 수단 아이콘) 쪽을 뚫어 보이게 한다
          camera.updateMatrixWorld();
          xray.uFocus.value.set(pose.x, charScale * (person ? 1 : 2), pose.z).applyMatrix4(camera.matrixWorldInverse);
          xray.uRadius.value = charScale * 2.5;
          fog.near = d * 2.2; fog.far = d * 7;
          // 멀리서는 그림자를 끄고, 가까이서만 켠다
          sun.castShadow = d < 160;
          sun.position.set(tx - 70, 90, tz + 60);
          sun.target.position.set(tx, 0, tz);
          // 멀리서도 내 위치가 보이도록 캐릭터와 아이콘을 키운다
          const grow = Math.max(1, d / 45);
          const lmScale = Math.min(2, Math.max(1, d / 330));
          for (const m of landmarks) m.scale.setScalar(lmScale);
          charScale = CHAR_SCALE_3RD * grow;
          for (const b of badges.values()) b.scale.setScalar(3.4 * grow);
          const wScale = Math.max(1, d / 55);
          if (Math.abs(wScale - lastWScale) > 0.03) {
            lastWScale = wScale;
            routeParts.forEach((rp) => rp?.quads.forEach((q) => q.mesh.scale.x = wScale));
          }
        }
        sun.target.updateMatrixWorld();
        sky.position.copy(camera.position);
        clouds.forEach((c, i) => c.position.x += Math.sin(now / 9000 + i) * 0.04);
        renderer.render(scene, camera);
      },
    };

    return () => {
      disposed = true;
      apiRef.current = { update: () => {}, resetView: () => {} };
      cleanups.forEach((f) => f());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [timeline, adults, kids]);

  return <div ref={host} className="absolute inset-0" aria-label={`3D ${getCity(uniquePlaces(timeline)[0].city).name} 장면`} role="img" />;
}


