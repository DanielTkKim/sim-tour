// 장면에 쓰는 저폴리 GLB 모델을 코드로 만들어 public/models 에 내보낸다.
// 같은 파일 이름으로 더 좋은 GLB를 넣으면 앱은 그대로 그것을 쓴다.
// 실행: bun scripts/build-models.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => { this.result = `data:${blob.type};base64,${Buffer.from(b).toString("base64")}`; this.onloadend?.(); });
  }
};

const OUT = new URL("../public/models/", import.meta.url);
mkdirSync(OUT, { recursive: true });

/** 같은 재질의 도형을 하나의 메시로 합쳐 드로 콜을 줄인다 */
class Part {
  constructor() { this.groups = new Map(); }
  add(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, metal = 0, rough = 0.85, emissive = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const key = `${color}|${metal}|${rough}|${emissive}`;
    if (!this.groups.has(key)) this.groups.set(key, { color, metal, rough, emissive, geos: [] });
    this.groups.get(key).geos.push(g);
    return this;
  }
  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, color, o, seg = 10) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  sph(r, color, o, w = 14, h = 10) { return this.add(new THREE.SphereGeometry(r, w, h), color, o); }
  /** 두 점 사이를 잇는 막대 */
  beam(a, b, t, color, o = {}) {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Matrix4().compose(
      a.clone().addScaledVector(d, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
      new THREE.Vector3(1, 1, 1));
    const g = new THREE.BoxGeometry(t, d.length(), t).toNonIndexed();
    g.deleteAttribute("uv");
    g.applyMatrix4(m);
    const key = `${color}|${o.metal ?? 0}|${o.rough ?? 0.85}|0`;
    if (!this.groups.has(key)) this.groups.set(key, { color, metal: o.metal ?? 0, rough: o.rough ?? 0.85, emissive: 0, geos: [] });
    this.groups.get(key).geos.push(g);
    return this;
  }
  toGroup(name) {
    const grp = new THREE.Group();
    grp.name = name;
    let i = 0;
    for (const v of this.groups.values()) {
      const mat = new THREE.MeshStandardMaterial({ color: v.color, roughness: v.rough, metalness: v.metal, flatShading: true });
      if (v.emissive) { mat.emissive = new THREE.Color(v.color); mat.emissiveIntensity = 2; }
      const mesh = new THREE.Mesh(mergeGeometries(v.geos), mat);
      mesh.name = `${name}_${i++}`;
      grp.add(mesh);
    }
    return grp;
  }
}

async function save(file, ...nodes) {
  const scene = new THREE.Scene();
  nodes.forEach((n) => scene.add(n));
  const glb = await new Promise((ok, err) => new GLTFExporter().parse(scene, ok, err, { binary: true }));
  writeFileSync(new URL(file, OUT), Buffer.from(glb));
  console.log(`${file}  ${(glb.byteLength / 1024).toFixed(0)} KB`);
}

const STONE = 0xe2d4b4, STONE2 = 0xcdbc98, SLATE = 0x4b5a66, GOLD = 0xd9a93a, WIN = 0x2b3a4a, GLASS = 0xa9d8ea, IRON = 0x5a4636;

// ---------- 인물 ----------
function character() {
  const root = new THREE.Group();
  root.name = "character";
  const mk = (name, build, pivot) => {
    const p = new Part(); build(p);
    const g = p.toGroup(name);
    const holder = new THREE.Group(); holder.name = name; holder.position.set(...pivot);
    g.children.forEach((m) => { m.position.sub(new THREE.Vector3(...pivot)); holder.add(m.clone()); });
    root.add(holder);
  };
  mk("body", (p) => {
    p.cyl(0.26, 0.3, 0.62, 0xc84a2a, { y: 1.0 }, 14);
    p.box(0.58, 0.12, 0.34, 0xf2e2b6, { y: 1.28 });
    p.sph(0.27, 0xf0b48a, { y: 1.52 }, 18, 14);
    p.sph(0.285, 0x3b2616, { y: 1.57, z: -0.03, sy: 0.85 }, 18, 12);
    p.box(0.07, 0.07, 0.04, 0x111111, { x: -0.1, y: 1.52, z: 0.25 });
    p.box(0.07, 0.07, 0.04, 0x111111, { x: 0.1, y: 1.52, z: 0.25 });
    p.box(0.42, 0.5, 0.22, 0x3d6a8a, { y: 1.05, z: -0.28 });
  }, [0, 0, 0]);
  mk("legL", (p) => p.cyl(0.09, 0.1, 0.7, 0x2b3a52, { y: 0.35 }, 8).box(0.16, 0.08, 0.26, 0x1c1c1c, { y: 0.04, z: 0.05 }), [-0.12, 0.7, 0]);
  mk("legR", (p) => p.cyl(0.09, 0.1, 0.7, 0x2b3a52, { y: 0.35 }, 8).box(0.16, 0.08, 0.26, 0x1c1c1c, { y: 0.04, z: 0.05 }), [0.12, 0.7, 0]);
  mk("armL", (p) => p.cyl(0.07, 0.075, 0.55, 0xc84a2a, { y: -0.26 }, 8).sph(0.08, 0xf0b48a, { y: -0.56 }, 8, 6), [-0.34, 1.25, 0]);
  mk("armR", (p) => p.cyl(0.07, 0.075, 0.55, 0xc84a2a, { y: -0.26 }, 8).sph(0.08, 0xf0b48a, { y: -0.56 }, 8, 6), [0.34, 1.25, 0]);
  return root;
}

// ---------- 에펠탑(높이 120) ----------
function eiffel() {
  const p = new Part();
  const half = (y) => { const k = 1 - y / 112; return 21 * Math.max(0.07, k * k * 0.9 + 0.05); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const o = { metal: 0.5, rough: 0.55 };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]])
    for (let y = 0; y < 112; y += 7) p.beam(V(sx * half(y), y, sz * half(y)), V(sx * half(y + 7), y + 7, sz * half(y + 7)), Math.max(0.5, 1.7 - y * 0.012), IRON, o);
  const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let y = 0; y < 105; y += 7) {
    const a = half(y), b = half(y + 7);
    for (let i = 0; i < 4; i++) {
      const [P, Q] = [c[i], c[(i + 1) % 4]];
      const A = V(P[0] * a, y, P[1] * a), B = V(Q[0] * a, y, Q[1] * a);
      p.beam(A, B, 0.4, IRON, o);
      p.beam(A, V(Q[0] * b, y + 7, Q[1] * b), 0.28, IRON, o);
      p.beam(B, V(P[0] * b, y + 7, P[1] * b), 0.28, IRON, o);
    }
  }
  for (const y of [0, 35, 70]) p.box(half(y) * 2 + 3, 1.8, half(y) * 2 + 3, IRON, { y: y + (y ? 0 : 28), ...o });
  p.box(half(70) * 2 + 4, 2.4, half(70) * 2 + 4, IRON, { y: 70, ...o });
  p.cyl(0.15, 0.7, 20, IRON, { y: 110, ...o }, 6);
  p.sph(0.8, 0xffd27a, { y: 120.5, emissive: 1 }, 8, 6);
  // 아치 하부
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.box(sz ? 30 : 1.2, 2.2, sz ? 1.2 : 30, IRON, { x: sx * 14, y: 24, z: sz * 14, ...o });
  return p.toGroup("eiffel");
}

// ---------- 루브르(피라미드 + 궁전) ----------
function louvre() {
  const p = new Part();
  p.add(new THREE.ConeGeometry(9, 12, 4), GLASS, { y: 6, ry: Math.PI / 4, rough: 0.1, metal: 0.3 });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    p.beam(new THREE.Vector3(Math.cos(a) * 6.36, 0, Math.sin(a) * 6.36), new THREE.Vector3(0, 12, 0), 0.25, 0x6f7f88, { metal: 0.6 });
  }
  for (const [x, z, w, d] of [[-34, -24, 22, 40], [34, -24, 22, 40], [0, -40, 90, 16]]) {
    p.box(w, 14, d, STONE, { x, y: 7, z });
    p.box(w + 1, 1.6, d + 1, STONE2, { x, y: 14.5, z });
    p.add(new THREE.ConeGeometry(Math.max(w, d) * 0.55, 6, 4), SLATE, { x, y: 17.8, z, ry: Math.PI / 4, sx: w > d ? 1.1 : 0.55, sz: w > d ? 0.35 : 1.1 });
    for (let i = -3; i <= 3; i++) for (let l = 0; l < 2; l++) p.box(1.3, 3.6, 0.25, WIN, { x: x + (w > d ? i * (w / 8) : w / 2 + 0.05), y: 4 + l * 5.2, z: z + (w > d ? d / 2 + 0.05 : i * (d / 8)) });
  }
  p.box(12, 0.3, 12, 0x8fb9cf, { y: 0.1, rough: 0.1 });
  return p.toGroup("louvre");
}

function orsay() {
  const p = new Part();
  p.box(52, 14, 18, 0xd8c8a2, { y: 7 });
  p.add(new THREE.CylinderGeometry(9, 9, 52, 20, 1, false, 0, Math.PI), 0x6c7e86, { y: 14, rz: Math.PI / 2, ry: Math.PI / 2, sx: 1, sz: 0.55, rough: 0.5, metal: 0.3 });
  p.add(new THREE.CylinderGeometry(4.2, 4.2, 0.5, 24), 0xf3f0e6, { x: 0, y: 12, z: 9.1, rx: Math.PI / 2 });
  for (let i = -5; i <= 5; i++) p.add(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 12, 1, false, 0, Math.PI), WIN, { x: i * 4.4, y: 3.5, z: 9.1, rx: Math.PI / 2, ry: 0 });
  for (let i = -5; i <= 5; i++) p.box(2.2, 3.4, 0.3, WIN, { x: i * 4.4, y: 2.2, z: 9.1 });
  return p.toGroup("orsay");
}

function notre() {
  const p = new Part();
  p.box(34, 18, 16, 0xd6c6a0, { y: 9, z: 2 });
  p.box(34, 4, 16.2, STONE2, { y: 17, z: 2 });
  for (const x of [-9, 9]) { p.box(9, 32, 9, 0xd6c6a0, { x, y: 16, z: 8 }); p.box(9.6, 2, 9.6, STONE2, { x, y: 32, z: 8 });
    for (const dx of [-2, 2]) p.box(1.6, 8, 0.4, WIN, { x: x + dx, y: 26, z: 12.6 }); }
  p.add(new THREE.CylinderGeometry(7, 7, 0.6, 24), 0x6e8aa6, { y: 17, z: 10.1, rx: Math.PI / 2, rough: 0.4 });
  for (const x of [-12, -4, 4, 12]) p.box(3, 7, 0.4, WIN, { x, y: 4.5, z: 10.1 });
  for (let i = -3; i <= 3; i++) p.beam(new THREE.Vector3(i * 4.6, 18, -4), new THREE.Vector3(i * 4.6 + (i > 0 ? 3 : -3), 8, -12), 0.6, STONE2);
  p.add(new THREE.ConeGeometry(2, 18, 6), 0x5f7a6c, { y: 28, z: -3 });
  p.add(new THREE.ConeGeometry(18, 9, 4), SLATE, { y: 21.5, z: -2, ry: Math.PI / 4, sx: 1, sz: 0.4 });
  return p.toGroup("notre");
}

function arc() {
  const p = new Part();
  p.box(32, 25, 17, STONE, { y: 12.5 });
  p.box(13, 17, 17.2, 0x3a342c, { y: 8.5 });
  p.add(new THREE.CylinderGeometry(6.5, 6.5, 17.2, 20, 1, false, 0, Math.PI), 0x3a342c, { y: 17, rx: Math.PI / 2 });
  p.box(34, 3.5, 18.5, STONE2, { y: 23.5 });
  for (let i = -2; i <= 2; i++) p.box(1.2, 2.2, 0.4, 0x9a8a68, { x: i * 6, y: 23.5, z: 9.3 });
  for (const x of [-11.5, 11.5]) p.box(5, 8, 0.4, 0xb5a37c, { x, y: 12, z: 8.7 });
  return p.toGroup("arc");
}

function opera() {
  const p = new Part();
  p.box(48, 18, 22, 0xe0cfa8, { y: 9 });
  p.box(48.5, 2, 22.5, STONE2, { y: 18 });
  p.box(26, 14, 20, 0xe0cfa8, { y: 25, z: -2 });
  p.sph(9, 0x4f8f7a, { y: 32, z: -2, sy: 0.7, metal: 0.4, rough: 0.4 }, 20, 12);
  for (const x of [-22, 22]) { p.cyl(1.4, 1.4, 6, GOLD, { x, y: 22, z: 9 }, 8); p.sph(1.5, GOLD, { x, y: 26, z: 9, metal: 0.6, rough: 0.3 }); }
  for (let i = -5; i <= 5; i++) p.box(1.4, 8, 1.4, STONE2, { x: i * 4, y: 8, z: 11.5 });
  p.box(48, 1, 4, STONE2, { y: 1, z: 12 });
  return p.toGroup("opera");
}

function montm() {
  const p = new Part();
  p.add(new THREE.ConeGeometry(34, 14, 8), 0x7f8a3c, { y: 7, rough: 1 });
  p.box(18, 8, 10, 0xf2ece0, { y: 18, z: 2 });
  p.sph(5, 0xfbf6ea, { y: 24, z: 2 }, 16, 10);
  for (const x of [-7, 7]) p.sph(2.6, 0xfbf6ea, { x, y: 21, z: 2 }, 12, 8);
  p.add(new THREE.ConeGeometry(1.6, 8, 8), 0xfbf6ea, { y: 31, z: 2 });
  for (const x of [-4, 0, 4]) p.cyl(0.6, 0.6, 7, 0xe6ddc6, { x, y: 14.6, z: 8 }, 8);
  return p.toGroup("montm");
}

function defense() {
  const p = new Part();
  const w = 32, h = 40;
  p.box(w, h, 6, 0xf1f1ee, { z: -12, y: h / 2 });
  for (const x of [-12, 12]) p.box(8, h, 26, 0xe8e8e4, { x, y: h / 2 });
  p.box(w, 8, 26, 0xe8e8e4, { y: h - 4 });
  for (const x of [-12, 12]) for (let y = 4; y < h - 8; y += 4) p.box(0.3, 2.2, 22, 0x4a6a86, { x: x + (x > 0 ? 4.1 : -4.1), y: y + 1, metal: 0.4, rough: 0.15 });
  p.box(w, 0.4, 24, 0xcfcfcb, { y: 0.2, z: 2 });
  p.box(14, 7, 0.4, 0x8da7bb, { y: 18, z: -9 });
  return p.toGroup("defense");
}

function concorde() {
  const p = new Part();
  p.cyl(24, 24, 1, 0xb8a98a, { y: 0.5 }, 28);
  p.box(5, 3, 5, STONE2, { y: 2.5 });
  p.add(new THREE.CylinderGeometry(1.1, 1.8, 18, 4), 0xcbb98f, { y: 12, ry: Math.PI / 4 });
  p.add(new THREE.ConeGeometry(1.1, 2.6, 4), GOLD, { y: 22.3, ry: Math.PI / 4, metal: 0.6, rough: 0.3 });
  for (const a of [0, 1, 2, 3, 4, 5]) { const r = 14, t = (a / 6) * Math.PI * 2; p.cyl(0.5, 0.5, 6, IRON, { x: Math.cos(t) * r, z: Math.sin(t) * r, y: 3 }, 8); p.sph(0.9, GOLD, { x: Math.cos(t) * r, z: Math.sin(t) * r, y: 6.2, emissive: 1 }); }
  return p.toGroup("concorde");
}

function pompidou() {
  const p = new Part();
  p.box(44, 18, 16, 0xdfe3e6, { y: 9 });
  for (let i = -5; i <= 5; i++) p.box(0.6, 18, 0.6, 0xd24a3a, { x: i * 4, y: 9, z: 8.4 });
  for (let y = 3; y < 18; y += 5) p.box(44, 0.8, 0.8, 0x2f6fb5, { y, z: 8.6 });
  p.cyl(1.2, 1.2, 16, 0xe8c230, { x: -23, y: 8, z: 4 }, 10);
  p.box(10, 5, 3, 0x2f9a66, { x: 24, y: 14, z: 3 });
  p.box(46, 1, 20, STONE2, { y: 0.5 });
  return p.toGroup("pompidou");
}

function pantheon() {
  const p = new Part();
  p.box(26, 18, 22, STONE, { y: 9 });
  p.box(26, 2, 4, STONE2, { y: 19, z: 10 });
  p.add(new THREE.ConeGeometry(14, 4, 3, 1), STONE2, { y: 22, z: 9.5, rx: Math.PI / 2, ry: 0, sz: 0.5, sx: 1.8 });
  for (let i = -3; i <= 3; i++) p.cyl(0.9, 0.9, 16, 0xf0e6cf, { x: i * 3.4, y: 8, z: 11.5 }, 10);
  p.cyl(7, 7.5, 8, STONE, { y: 22 }, 18);
  p.sph(7.5, 0x8a9aa6, { y: 26, sy: 0.9, metal: 0.4, rough: 0.5 }, 22, 12);
  p.cyl(1.5, 1.5, 3, STONE2, { y: 33 }, 8);
  p.box(30, 1, 28, STONE2, { y: 0.5 });
  return p.toGroup("pantheon");
}

function luxem() {
  const p = new Part();
  p.cyl(26, 26, 0.4, 0x6f9a3c, { y: 0.2, rough: 1 }, 32);
  p.cyl(8, 8, 0.7, 0x4a8fb5, { y: 0.45, metal: 0.3, rough: 0.2 }, 24);
  p.cyl(8.8, 8.8, 0.9, STONE2, { y: 0.4 }, 24);
  p.box(18, 10, 8, STONE, { y: 5, z: -18 });
  p.sph(4.5, 0x6a7a86, { y: 11, z: -18, sy: 0.7 }, 16, 8);
  for (const x of [-13, 13]) for (const z of [-4, 6]) { p.cyl(0.35, 0.35, 3, 0x7a5a3a, { x, z, y: 1.5 }, 6); p.sph(2.2, 0x4f8a35, { x, z, y: 4.2 }, 8, 6); }
  for (const x of [-12, 12]) p.box(0.5, 0.2, 14, 0xd7c9a6, { x, y: 0.5 });
  return p.toGroup("luxem");
}

function montparn() {
  const p = new Part();
  p.box(22, 4, 16, 0x39404a, { y: 2 });
  p.box(16, 56, 12, 0x2b323c, { y: 32, metal: 0.3, rough: 0.35 });
  p.box(16.4, 2.2, 12.4, 0x1f252d, { y: 58 });
  for (let y = 8; y < 56; y += 4) p.box(16.6, 1.2, 12.6, 0x6d88a0, { y, metal: 0.5, rough: 0.15 });
  p.box(8, 2, 8, 0x1f252d, { y: 60 });
  return p.toGroup("montparn");
}

function grandpal() {
  const p = new Part();
  p.box(44, 12, 18, STONE, { y: 6 });
  p.box(46, 1.4, 19, STONE2, { y: 12.4 });
  p.box(22, 9, 16, GLASS, { y: 17, metal: 0.4, rough: 0.12 });
  p.add(new THREE.CylinderGeometry(11, 11, 16, 20, 1, false, 0, Math.PI), GLASS, { y: 21.5, rx: Math.PI / 2, metal: 0.4, rough: 0.12 });
  for (let i = -8; i <= 8; i++) p.box(0.7, 9, 0.7, 0x3a4a56, { x: i * 2.4, y: 7, z: 9.4 });
  for (const x of [-20, 20]) p.box(3, 3, 3, GOLD, { x, y: 14.2, metal: 0.6, rough: 0.3 });
  return p.toGroup("grandpal");
}

// ---------- 건물 3종 ----------
function building(name, w, d, h, wall, roof) {
  const p = new Part();
  p.box(w, h, d, wall, { y: h / 2 });
  p.box(w + 0.8, 0.8, d + 0.8, STONE2, { y: h + 0.4 });
  p.add(new THREE.CylinderGeometry(d * 0.42, d * 0.6, 4.2, 4), roof, { y: h + 2.9, ry: Math.PI / 4, sx: (w / d) * 1.1, sz: 0.9, metal: 0.2, rough: 0.5 });
  const cols = Math.max(2, Math.round(w / 3.4)), rows = Math.max(2, Math.round(h / 4));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * (w / cols), y = 2.4 + r * ((h - 3) / rows);
    p.box(1.3, 2.1, 0.25, WIN, { x, y, z: d / 2 + 0.05 });
    p.box(1.3, 2.1, 0.25, WIN, { x, y, z: -d / 2 - 0.05 });
    p.box(1.9, 0.25, 0.5, STONE2, { x, y: y - 1.1, z: d / 2 + 0.15 });
  }
  for (let c = 0; c < 3; c++) p.box(0.9, 2.2, 0.9, 0x6b4a3c, { x: (c - 1) * w * 0.28, y: h + 5.4 });
  return p.toGroup(name);
}

// ---------- 나무 4종 ----------
function tree(name, leaf, seed) {
  const p = new Part();
  p.cyl(0.18, 0.3, 3.2, 0x4a3322, { y: 1.6 }, 7);
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 6; k++) p.add(new THREE.IcosahedronGeometry(1.2 + r() * 1.1, 1), leaf, { x: (r() - 0.5) * 2.4, y: 3.6 + r() * 2.2, z: (r() - 0.5) * 2.4, rough: 0.8 });
  return p.toGroup(name);
}

function lantern() {
  const p = new Part();
  p.cyl(0.08, 0.14, 3.6, 0x1f1a18, { y: 1.8, metal: 0.6 }, 8);
  p.cyl(0.35, 0.2, 0.2, 0x1f1a18, { y: 3.65 }, 8);
  p.sph(0.32, 0xffc880, { y: 3.95, emissive: 1 }, 12, 8);
  p.cyl(0.05, 0.4, 0.3, 0x1f1a18, { y: 4.3 }, 8);
  return p.toGroup("lantern");
}
function bench() {
  const p = new Part();
  p.box(1.8, 0.1, 0.5, 0x6b4a2a, { y: 0.5 });
  p.box(1.8, 0.45, 0.07, 0x6b4a2a, { y: 0.85, z: -0.22 });
  for (const x of [-0.8, 0.8]) p.box(0.08, 0.5, 0.45, 0x2a2a2a, { x, y: 0.25 });
  return p.toGroup("bench");
}

await save("character.glb", character());
await save("eiffel.glb", eiffel());
await save("louvre.glb", louvre());
await save("orsay.glb", orsay());
await save("notre.glb", notre());
await save("arc.glb", arc());
await save("opera.glb", opera());
await save("montm.glb", montm());
await save("defense.glb", defense());
await save("concorde.glb", concorde());
await save("pompidou.glb", pompidou());
await save("pantheon.glb", pantheon());
await save("luxem.glb", luxem());
await save("montparn.glb", montparn());
await save("grandpal.glb", grandpal());
await save("buildings.glb", building("b0", 16, 11, 14, 0xe3d6bb, SLATE), building("b1", 22, 12, 17, 0xd9c8a4, 0x56606a), building("b2", 13, 10, 12, 0xeadfc8, 0x4b5a66));
await save("trees.glb", tree("t0", 0xb8301c, 3), tree("t1", 0xd8591a, 5), tree("t2", 0xe6a728, 7), tree("t3", 0x7a9a2e, 9));
await save("props.glb", lantern(), bench());
