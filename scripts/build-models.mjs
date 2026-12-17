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


// ---------- 런던 ----------
function bigben() {
  const p = new Part();
  p.box(22, 18, 12, STONE, { y: 9, x: -9 });
  for (let i = -3; i <= 3; i++) p.box(1.2, 8, 0.4, 0x9a8a68, { x: -9 + i * 2.8, y: 8, z: 6.2 });
  p.box(8, 40, 8, 0xd8c690, { y: 20, x: 6 });
  p.box(9.4, 3, 9.4, 0xcbb57c, { y: 41.5, x: 6 });
  p.box(8.4, 10, 8.4, 0xd8c690, { y: 48, x: 6 });
  for (const [dx, dz, ry] of [[0, 4.3, 0], [0, -4.3, 0], [4.3, 0, Math.PI / 2], [-4.3, 0, Math.PI / 2]]) p.cyl(3.2, 3.2, 0.5, 0xf5f0e0, { x: 6 + dx, y: 48, z: dz, rx: Math.PI / 2, rz: ry }, 20);
  p.add(new THREE.ConeGeometry(5.2, 14, 4), 0x4f6f66, { y: 60, x: 6, ry: Math.PI / 4 });
  p.add(new THREE.ConeGeometry(0.4, 5, 6), GOLD, { y: 69, x: 6 });
  return p.toGroup("bigben");
}
function londonEye() {
  const p = new Part();
  const R = 24, cy = 30;
  const ring = new THREE.TorusGeometry(R, 0.5, 6, 48);
  p.add(ring, 0xf2f2ee, { y: cy, rough: 0.4 });
  for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; p.beam(new THREE.Vector3(0, cy, 0), new THREE.Vector3(Math.cos(t) * R, cy + Math.sin(t) * R, 0), 0.12, 0xd9d9d6); p.sph(1.1, GLASS, { x: Math.cos(t) * R, y: cy + Math.sin(t) * R, z: 1.4, metal: 0.3, rough: 0.2 }, 8, 6); }
  p.beam(new THREE.Vector3(-8, 0, -6), new THREE.Vector3(0, cy, 0), 0.9, 0xe8e8e4);
  p.beam(new THREE.Vector3(8, 0, -6), new THREE.Vector3(0, cy, 0), 0.9, 0xe8e8e4);
  p.box(30, 1, 16, STONE2, { y: 0.5, z: 2 });
  return p.toGroup("london-eye");
}
function buckingham() {
  const p = new Part();
  p.box(56, 14, 14, 0xe6dcc0, { y: 7 });
  p.box(18, 17, 16, 0xe6dcc0, { y: 8.5, z: 1 });
  p.box(56.4, 1.2, 14.4, STONE2, { y: 14.4 });
  for (let i = -12; i <= 12; i++) p.box(1, 5, 0.3, 0x6f6a5c, { x: i * 2.2, y: 5, z: 7.2 });
  for (let i = -3; i <= 3; i++) p.cyl(0.6, 0.6, 9, 0xf0e8d2, { x: i * 2.2, y: 5, z: 9 }, 8);
  p.box(24, 1.4, 4, STONE2, { y: 10, z: 9 });
  p.cyl(0.15, 0.15, 9, 0x5a4636, { y: 19, x: 0 }, 6);
  p.box(3.5, 2.2, 0.2, 0xc2312b, { y: 22, x: 1.8 });
  p.box(60, 0.4, 24, 0xb8a98a, { y: 0.2, z: 6 });
  return p.toGroup("buckingham");
}
function stpauls() {
  const p = new Part();
  p.box(30, 16, 24, 0xe4dccb, { y: 8 });
  p.box(30, 2, 5, STONE2, { y: 17, z: 10 });
  for (let i = -3; i <= 3; i++) p.cyl(0.9, 0.9, 12, 0xf2ead8, { x: i * 3.4, y: 6.5, z: 13 }, 10);
  for (const x of [-12, 12]) { p.box(5, 10, 5, 0xe4dccb, { x, y: 21, z: 8 }); p.add(new THREE.ConeGeometry(3.2, 6, 8), 0x6d7a82, { x, y: 29, z: 8 }); }
  p.cyl(8, 9, 10, 0xe4dccb, { y: 21, z: -2 }, 20);
  p.cyl(10, 10, 1.2, STONE2, { y: 26.5, z: -2 }, 20);
  p.sph(9, 0x7c8a92, { y: 28.5, z: -2, sy: 0.85, metal: 0.4, rough: 0.5 }, 22, 12);
  p.cyl(1.6, 1.6, 4, 0xe4dccb, { y: 38, z: -2 }, 8);
  p.sph(1.2, GOLD, { y: 41, z: -2, metal: 0.6, rough: 0.3 });
  return p.toGroup("stpauls");
}
function towerbridge() {
  const p = new Part();
  const stone = 0xb6c2cc, blue = 0x4a8fd0;
  for (const x of [-12, 12]) { p.box(9, 24, 9, stone, { x, y: 12 }); p.add(new THREE.ConeGeometry(6.2, 10, 4), 0x4f6f7a, { x, y: 29, ry: Math.PI / 4 }); for (const dx of [-3.4, 3.4]) for (const dz of [-3.4, 3.4]) p.add(new THREE.ConeGeometry(1.1, 5, 4), 0x4f6f7a, { x: x + dx, y: 26.5, z: dz, ry: Math.PI / 4 }); }
  p.box(34, 1.6, 7, 0x8e99a3, { y: 9 });
  p.box(34, 1.2, 7, blue, { y: 21 });
  for (const x of [-12, 12]) { p.box(0.5, 12, 0.5, blue, { x: x * 0.35, y: 15, z: 3 }); }
  p.box(36, 0.6, 0.6, blue, { y: 22 , z: 3.3 });
  p.box(36, 0.6, 0.6, blue, { y: 22 , z: -3.3 });
  p.box(60, 1.2, 7, 0x8e99a3, { y: 6.5, x: 0 });
  for (const x of [-30, 30]) p.box(8, 6, 7, stone, { x, y: 3 });
  return p.toGroup("towerbridge");
}
function britmuseum() {
  const p = new Part();
  p.box(50, 12, 20, 0xe8dfc7, { y: 6 });
  p.box(52, 1.4, 21, STONE2, { y: 12.4 });
  p.add(new THREE.ConeGeometry(14, 4, 3), STONE2, { y: 15, z: 10.5, rx: Math.PI / 2, sz: 0.4, sx: 1.6 });
  for (let i = -6; i <= 6; i++) p.cyl(0.8, 0.8, 11, 0xf3ecd8, { x: i * 3, y: 5.8, z: 11 }, 10);
  p.cyl(11, 11, 9, 0x9bc8dc, { y: 14, z: -3, metal: 0.4, rough: 0.2 }, 24);
  p.box(54, 0.8, 26, 0xb8a98a, { y: 0.4, z: 4 });
  return p.toGroup("britmuseum");
}

// ---------- 로마 ----------
function colosseum() {
  const p = new Part();
  const ring = (r0, r1, h, y, c) => { p.cyl(r1, r0, h, c, { y: y + h / 2 }, 40); };
  ring(22, 21, 8, 0, 0xd2bd92); ring(21, 20, 8, 8, 0xcdb88c); ring(20, 19, 8, 16, 0xc8b286); ring(19, 18.4, 5, 24, 0xbfa97e);
  p.cyl(14, 14, 20, 0x7e6a4a, { y: 8 }, 32);
  p.cyl(15, 15, 1, 0xb59a6a, { y: 0.5 }, 32);
  for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; for (const y of [4, 12, 20]) p.box(1.4, 4.2, 0.5, 0x5e4e36, { x: Math.cos(t) * 21.3, z: Math.sin(t) * 21.3, y, ry: -t + Math.PI / 2 }); }
  return p.toGroup("colosseum");
}
function forum() {
  const p = new Part();
  p.box(46, 0.6, 30, 0xcbbd9a, { y: 0.3 });
  for (let i = 0; i < 3; i++) p.cyl(1, 1.1, [9, 7, 4][i], 0xe9dfc6, { x: -14 + i * 2.8, y: [4.5, 3.5, 2][i] + 0.6, z: 4 }, 10);
  p.box(10, 1.4, 3.2, STONE2, { x: -11, y: 10.2, z: 4 });
  p.box(8, 12, 12, 0xbfa070, { x: 10, y: 6.6, z: -4 });
  p.add(new THREE.CylinderGeometry(4, 4, 12, 16, 1, false, 0, Math.PI), 0xbfa070, { x: 10, y: 12.6, z: -4, rz: Math.PI / 2, rx: Math.PI / 2 });
  p.add(new THREE.CylinderGeometry(5, 5, 7, 14, 1, false, 0, Math.PI), 0xcdb88c, { x: 10, y: 14, z: 6.5, rx: Math.PI / 2, rz: Math.PI / 2 });
  for (let i = 0; i < 6; i++) p.cyl(0.7, 0.8, 7, 0xe9dfc6, { x: 0 + i * 2.6, y: 4.1, z: 8 }, 8);
  p.box(16, 1.2, 4, STONE2, { x: 5.5, y: 8.2, z: 8 });
  return p.toGroup("forum");
}
function trevi() {
  const p = new Part();
  p.box(34, 14, 6, 0xe9e2d0, { y: 7, z: -4 });
  p.box(12, 20, 6.4, 0xefe8d6, { y: 10, z: -3.8 });
  p.box(34.6, 1.4, 6.6, STONE2, { y: 14.7, z: -4 });
  p.box(12.6, 2, 7, STONE2, { y: 20.5, z: -3.8 });
  for (const x of [-9, -4, 4, 9]) p.cyl(0.9, 0.9, 12, 0xf6f0e0, { x, y: 7, z: -0.2 }, 10);
  p.box(10, 8, 4, 0xe2d8c0, { y: 5, z: 0 });
  p.box(34, 1.4, 10, 0xf3eddc, { y: 0.7, z: 4 });
  p.box(32, 1, 8, 0x4aa6d8, { y: 1.4, z: 4.2, metal: 0.3, rough: 0.15 });
  p.box(34, 2, 1, STONE2, { y: 1, z: 9 });
  p.sph(2.4, 0xcfd8de, { y: 4, z: 1, sy: 0.6 }, 10, 6);
  return p.toGroup("trevi");
}
function rpantheon() {
  const p = new Part();
  p.cyl(11, 11, 14, 0xd8c8a4, { y: 7, z: -6 }, 28);
  p.sph(11, 0x8e8a82, { y: 14, z: -6, sy: 0.55, metal: 0.2, rough: 0.7 }, 28, 12);
  p.cyl(1.6, 1.6, 0.6, 0x3a342c, { y: 20, z: -6 }, 12);
  p.box(22, 12, 10, 0xe2d6b6, { y: 6, z: 7 });
  p.add(new THREE.ConeGeometry(12, 3.5, 3), 0xc9b88f, { y: 13.4, z: 11.5, rx: Math.PI / 2, sz: 0.4, sx: 1.7 });
  for (let i = -3; i <= 3; i++) p.cyl(0.9, 0.9, 11, 0xf0e8d4, { x: i * 3, y: 5.5, z: 11.5 }, 10);
  p.box(24, 1.4, 4, STONE2, { y: 0.7, z: 14 });
  return p.toGroup("rpantheon");
}
function stpeter() {
  const p = new Part();
  p.box(48, 22, 30, 0xe9dcc0, { y: 11, z: 8 });
  p.box(48.6, 2.2, 31, STONE2, { y: 23, z: 8 });
  for (let i = -6; i <= 6; i++) p.cyl(1, 1, 18, 0xf5ecd6, { x: i * 3.4, y: 9, z: 23.5 }, 10);
  p.add(new THREE.ConeGeometry(14, 3, 3), STONE2, { y: 25.5, z: 23, rx: Math.PI / 2, sz: 0.4, sx: 2.4 });
  p.cyl(11, 11.5, 14, 0xe6d9bb, { y: 31, z: -6 }, 24);
  p.cyl(12.5, 12.5, 1.4, STONE2, { y: 38.5, z: -6 }, 24);
  p.sph(12, 0xa6a8a4, { y: 40, z: -6, sy: 0.9, metal: 0.3, rough: 0.5 }, 26, 14);
  p.cyl(1.8, 1.8, 6, 0xe6d9bb, { y: 52, z: -6 }, 8);
  p.box(0.5, 4, 0.5, GOLD, { y: 57, z: -6 }); p.box(2.4, 0.5, 0.5, GOLD, { y: 58, z: -6 });
  for (const x of [-15, 15]) p.sph(4, 0xa6a8a4, { x, y: 25.5, z: -6, sy: 0.7 }, 12, 8);
  return p.toGroup("stpeter");
}
function spanish() {
  const p = new Part();
  for (let i = 0; i < 14; i++) p.box(24 - i * 0.5, 0.9, 2.4, 0xe9dfc9, { y: 0.45 + i * 0.9, z: 14 - i * 2.2 });
  for (let i = 0; i < 3; i++) p.box(30 - i * 1, 0.6, 3, 0xd6c8a8, { y: 3 + i * 4.2, z: 6 - i * 8 });
  p.box(18, 12, 6, 0xe8d6b0, { y: 19, z: -17 });
  for (const x of [-6, 6]) { p.box(4.4, 8, 4.4, 0xe3cfa6, { x, y: 22.5, z: -17 }); p.add(new THREE.ConeGeometry(3.2, 4, 4), 0x9a5a3a, { x, y: 28.5, z: -17, ry: Math.PI / 4 }); }
  p.box(0.6, 8, 0.6, 0xb8a98a, { x: 0, y: 25, z: -13.6 });
  p.box(3, 0.6, 3, 0xc84a3a, { x: -5, y: 1, z: 15 }); p.box(3, 0.6, 3, 0xe8a23a, { x: 5, y: 1, z: 15 });
  p.box(34, 0.6, 38, 0xb8a98a, { y: 0.1 });
  return p.toGroup("spanish");
}

// ---------- 도쿄 ----------
function tokyotower() {
  const p = new Part();
  const red = 0xe5532d, white = 0xf5f1ea;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of legs) {
    p.beam(new THREE.Vector3(sx * 13, 0, sz * 13), new THREE.Vector3(sx * 7, 30, sz * 7), 1.2, red);
    p.beam(new THREE.Vector3(sx * 7, 30, sz * 7), new THREE.Vector3(sx * 2.5, 70, sz * 2.5), 1.0, white);
    p.beam(new THREE.Vector3(sx * 2.5, 70, sz * 2.5), new THREE.Vector3(0, 100, 0), 0.8, red);
  }
  p.box(18, 3, 18, red, { y: 30 }); p.box(14, 2.4, 14, red, { y: 33 });
  p.box(9, 2.4, 9, white, { y: 70 });
  p.box(5.5, 1.6, 5.5, red, { y: 90 });
  p.cyl(0.25, 0.7, 24, red, { y: 112 }, 6);
  p.box(32, 1, 32, 0xb8b0a0, { y: 0.5 });
  return p.toGroup("tokyotower");
}
function sensoji() {
  const p = new Part();
  p.box(12, 10, 10, 0xc7382b, { y: 6.5, z: -8 });
  p.add(new THREE.ConeGeometry(11, 5, 4), 0x3d4752, { y: 14, z: -8, ry: Math.PI / 4, sy: 0.9 });
  p.box(22, 1.6, 15, 0x3d4752, { y: 11.2, z: -8 });
  p.box(26, 2, 17, 0x2f3841, { y: 12.4, z: -8 });
  p.box(26, 7, 4, 0xc7382b, { y: 4.5, z: 8 });
  p.box(8, 7.2, 4.4, 0x2a2420, { y: 3.8, z: 8 });
  p.add(new THREE.ConeGeometry(15, 5, 4), 0x3d4752, { y: 10.5, z: 8, ry: Math.PI / 4, sz: 0.6 });
  p.add(new THREE.SphereGeometry(4.2, 14, 8), 0xe8d08a, { y: 1.2, x: 0, z: 8, sy: 0.7 });
  p.cyl(3.5, 3.5, 1.5, 0xe8d08a, { y: 8.5, z: 8 }, 10);
  p.box(1.4, 12, 1.4, 0xc7382b, { x: -15, y: 6, z: 0 }); p.box(1.4, 12, 1.4, 0xc7382b, { x: 15, y: 6, z: 0 });
  p.box(34, 1.6, 1.8, 0xc7382b, { y: 12.4, z: 0 });
  p.box(36, 1, 2.2, 0x2a2420, { y: 13.6, z: 0 });
  return p.toGroup("sensoji");
}
function skytree() {
  const p = new Part();
  const sil = 0xe9edf0;
  const bot = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of bot) {
    p.beam(new THREE.Vector3(sx * 12, 0, sz * 12), new THREE.Vector3(sx * 3, 65, sz * 3), 1.1, sil, { metal: 0.3, rough: 0.4 });
    p.beam(new THREE.Vector3(sx * 3, 65, sz * 3), new THREE.Vector3(sx * 2.2, 118, sz * 2.2), 0.9, sil, { metal: 0.3, rough: 0.4 });
  }
  for (const y of [15, 30, 45, 60]) p.box(2 * (12 - y * 0.14), 0.6, 2 * (12 - y * 0.14), 0xc4ccd2, { y });
  p.cyl(7.5, 4.5, 6, 0x7fb4d8, { y: 108, metal: 0.4, rough: 0.2 }, 16);
  p.cyl(6.4, 6.4, 2, 0xd9e2e8, { y: 113 }, 16);
  p.cyl(4.6, 4.6, 5, 0x7fb4d8, { y: 117, metal: 0.4, rough: 0.2 }, 16);
  p.cyl(0.3, 1.8, 36, sil, { y: 138 }, 8);
  p.cyl(36, 38, 0.8, 0xb8b0a0, { y: 0.4 }, 4);
  return p.toGroup("skytree");
}
function shibuya() {
  const p = new Part();
  p.box(70, 0.4, 70, 0x4a4d52, { y: 0.2 });
  for (let i = -6; i <= 6; i++) { p.box(1.2, 0.1, 40, 0xeeeeee, { x: i * 3, y: 0.45 }); p.box(40, 0.1, 1.2, 0xeeeeee, { z: i * 3, y: 0.46 }); }
  p.box(22, 0.1, 22, 0xeeeeee, { y: 0.4, ry: Math.PI / 4, sx: 0.001 });
  const blocks = [[-26, -26, 18, 22, 0xd8d2c8], [26, -26, 16, 30, 0xc9d3dc], [-26, 26, 18, 26, 0xe2d8c6], [26, 26, 20, 34, 0xb9c4cf]];
  for (const [x, z, w, h, c] of blocks) { p.box(w, h, w, c, { x, z, y: h / 2 }); for (let y = 4; y < h - 2; y += 4) p.box(w + 0.2, 1.4, w + 0.2, 0x3b4a5a, { x, z, y }); }
  const bb = [[0xe0334b, -26, -16], [0x2f9bd8, 26, -16], [0xf0b429, -16, 26], [0x41b883, 16, 26]];
  for (const [c, x, z] of bb) p.box(8, 5, 0.6, c, { x, z, y: 15, emissive: 1 });
  return p.toGroup("shibuya");
}
function meiji() {
  const p = new Part();
  const wood = 0x3b2a1f;
  for (const x of [-8, 8]) p.cyl(1.1, 1.3, 15, wood, { x, y: 7.5 }, 10);
  p.box(24, 1.8, 2, wood, { y: 12.5 }); p.box(28, 1.6, 2.6, 0x2a2420, { y: 16 }); p.box(28, 0.6, 2.8, 0x2a2420, { y: 17.1, sx: 1.04 });
  p.box(1.2, 3, 1.4, wood, { y: 14.4, x: 0 });
  p.box(16, 5, 10, 0xe9e0d0, { y: 3.5, z: -20 });
  p.add(new THREE.ConeGeometry(14, 5, 4), 0x4f8a6d, { y: 9.5, z: -20, ry: Math.PI / 4, sy: 0.8 });
  p.box(18, 1, 12, 0x3b2a1f, { y: 6.3, z: -20 });
  p.box(6, 0.3, 24, 0xb8a98a, { y: 0.15, z: -6 });
  for (const x of [-5, 5]) for (const z of [-6, 0, 6, 12]) { p.cyl(0.4, 0.4, 5, 0x6f4a2a, { x: x * 1.4, z, y: 2.5 }, 6); p.sph(2.4, 0x2f6a35, { x: x * 1.4, z, y: 6.5 }, 8, 6); }
  return p.toGroup("meiji");
}
function imperial() {
  const p = new Part();
  p.box(50, 0.5, 30, 0x6f9a3c, { y: 0.25, rough: 1 });
  p.cyl(50, 50, 0, 0x4a8fb5, { y: 0 }, 4);
  p.box(50, 2.4, 2, 0x4a8fb5, { y: 0.9, z: -14, metal: 0.3, rough: 0.2 });
  p.box(50, 6, 3, 0xa8a090, { y: 3, z: -12.2 });
  p.box(8, 7, 5, 0xe6dcc0, { x: -8, y: 6.5, z: -3 });
  p.add(new THREE.ConeGeometry(7, 4, 4), 0x4f5f66, { x: -8, y: 12, z: -3, ry: Math.PI / 4, sy: 0.8 });
  p.box(18, 3, 6, 0xe6dcc0, { x: 10, y: 3, z: 2 });
  p.add(new THREE.ConeGeometry(10, 3, 4), 0x4f5f66, { x: 10, y: 6.4, z: 2, ry: Math.PI / 4, sz: 0.5 });
  for (let i = 0; i < 6; i++) { const x = -22 + i * 9; p.cyl(0.4, 0.4, 3, 0x6f4a2a, { x, z: 8, y: 1.5 }, 6); p.sph(3, 0x2f6a35, { x, z: 8, y: 4, sy: 0.8 }, 8, 6); }
  return p.toGroup("imperial");
}


// ---------- 추가 후보(런던, 로마, 도쿄) ----------
function wabbey() {
  const p = new Part();
  p.box(34, 16, 16, 0xcfc3a6, { y: 8, z: -4 });
  p.box(20, 22, 6, 0xd8ccaf, { y: 11, z: 6 });
  for (const x of [-7, 7]) { p.box(5, 16, 5, 0xd8ccaf, { x, y: 30, z: 6 }); p.add(new THREE.ConeGeometry(3.4, 8, 4), 0x6d7a82, { x, y: 42, z: 6, ry: Math.PI / 4 }); }
  p.cyl(5, 5, 3, 0x9bb0bd, { y: 22, z: 6 }, 16);
  for (let i = -4; i <= 4; i++) p.box(1, 6, 0.4, 0x6d6a5c, { x: i * 3.6, y: 6, z: 4.2 });
  p.add(new THREE.ConeGeometry(2, 14, 4), 0x6d7a82, { y: 23, z: -4, ry: Math.PI / 4 });
  return p.toGroup("wabbey");
}
function toweroflondon() {
  const p = new Part();
  p.box(40, 7, 40, 0xcfc8b8, { y: 3.5 });
  p.box(14, 20, 14, 0xe2dccb, { y: 17 });
  for (const [x, z] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) { p.cyl(2.2, 2.2, 7, 0xe2dccb, { x, z, y: 23.5 }, 10); p.sph(2.4, 0x6d7a82, { x, z, y: 27.5, sy: 0.9 }, 10, 6); }
  for (const [x, z] of [[-20, -20], [20, -20], [20, 20], [-20, 20]]) p.cyl(4, 4.4, 12, 0xcfc8b8, { x, z, y: 6 }, 12);
  p.box(42, 1, 42, 0xb8a98a, { y: 0.5 });
  return p.toGroup("toweroflondon");
}
function trafalgar() {
  const p = new Part();
  p.box(34, 0.6, 34, 0xb8a98a, { y: 0.3 });
  p.box(5, 9, 5, 0xc8c2b4, { y: 4.8 });
  p.box(2.6, 22, 2.6, 0xc8c2b4, { y: 20 });
  p.box(3.4, 2, 3.4, 0xb4ad9c, { y: 32 });
  p.box(1.6, 3.4, 1.6, 0x6a8a6a, { y: 34.5 });
  for (const [x, z] of [[-4, -4], [4, -4], [4, 4], [-4, 4]]) p.box(2.2, 1.6, 4, 0x7a6a3a, { x: x * 1.0, z, y: 1.4 });
  for (const x of [-12, 12]) { p.cyl(5, 5, 0.9, 0x4aa6d8, { x, z: 6, y: 0.8, metal: 0.3, rough: 0.2 }, 20); p.cyl(5.6, 5.6, 1.1, STONE2, { x, z: 6, y: 0.6 }, 20); }
  return p.toGroup("trafalgar");
}
function tatemodern() {
  const p = new Part();
  p.box(52, 18, 22, 0x7a3f2a, { y: 9 });
  p.box(8, 68, 8, 0x7a3f2a, { x: 12, y: 34, z: -2 });
  p.box(6.4, 5, 6.4, 0xf5e8c0, { x: 12, y: 70, z: -2, emissive: 1 });
  p.box(8.8, 1, 8.8, 0x5a2e20, { x: 12, y: 67.5, z: -2 });
  for (let i = -7; i <= 7; i++) p.box(1.6, 4, 0.4, GLASS, { x: i * 3.2 - 4, y: 12, z: 11.2, metal: 0.4, rough: 0.2 });
  p.box(54, 1, 24, 0xb8a98a, { y: 0.5 });
  return p.toGroup("tatemodern");
}
function hydepark() {
  const p = new Part();
  p.cyl(30, 30, 0.4, 0x6f9a3c, { y: 0.2, rough: 1 }, 36);
  p.cyl(11, 12, 0.8, 0x4a8fb5, { y: 0.5, x: 4, z: 4, metal: 0.3, rough: 0.2, sx: 1.4 }, 28);
  for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2; const x = Math.cos(t) * 22, z = Math.sin(t) * 22; p.cyl(0.5, 0.6, 4, 0x6f4a2a, { x, z, y: 2 }, 6); p.sph(3.4, 0x3f7a2f, { x, z, y: 6, sy: 0.9 }, 8, 6); }
  p.box(3, 0.4, 40, 0xcbb98f, { y: 0.45, ry: 0.7 });
  p.box(1.4, 0.5, 4, 0x7a5a3a, { x: -6, z: -10, y: 0.7 });
  return p.toGroup("hydepark");
}
function covent() {
  const p = new Part();
  p.box(40, 0.6, 30, 0xb8a98a, { y: 0.3 });
  p.box(34, 8, 16, 0xd9c8a4, { y: 4.6, z: -4 });
  p.box(34, 1, 16.6, STONE2, { y: 9.2, z: -4 });
  p.add(new THREE.CylinderGeometry(8, 8, 34, 12, 1, false, 0, Math.PI), 0x9bc8dc, { y: 9.6, z: -4, rz: Math.PI / 2, rx: Math.PI / 2, sy: 0.8, sx: 0.5, metal: 0.4, rough: 0.2 });
  for (let i = -6; i <= 6; i++) p.cyl(0.4, 0.4, 7, 0x3f4a52, { x: i * 2.6, y: 4, z: 4.4 }, 6);
  for (const [x, c] of [[-14, 0xe0334b], [-8, 0xf0b429], [8, 0x2f9bd8], [14, 0x41b883]]) p.box(4, 0.4, 4, c, { x, y: 3.6, z: 10 });
  return p.toGroup("covent");
}
function castel() {
  const p = new Part();
  p.cyl(18, 20, 14, 0xc9a77c, { y: 7 }, 28);
  p.cyl(14, 14, 8, 0xbf9a6c, { y: 18 }, 24);
  p.cyl(8, 8, 6, 0xcfae84, { y: 25 }, 16);
  p.cyl(1.2, 1.2, 5, 0x6b7a6a, { y: 30 }, 8);
  p.add(new THREE.ConeGeometry(1.6, 3, 8), 0x6b7a6a, { y: 33 });
  for (const [x, z] of [[-17, -17], [17, -17], [17, 17], [-17, 17]]) p.box(6, 12, 6, 0xbf9a6c, { x, z, y: 6 });
  p.box(5, 1, 30, 0xcbb98f, { z: 32, y: 3 });
  for (let i = -3; i <= 3; i++) p.cyl(0.4, 0.4, 3, 0xe0d4b4, { x: 2.8, z: 32 + i * 4, y: 4.6 }, 6);
  return p.toGroup("castel");
}
function navona() {
  const p = new Part();
  p.box(24, 0.5, 60, 0xd2bd92, { y: 0.25 });
  for (const z of [-30, 0, 30]) p.cyl(4.5, 4.9, 0.9, 0xe3dcc8, { z, y: 0.6 }, 20);
  p.cyl(4, 4, 0.4, 0x4aa6d8, { z: 0, y: 1.1, metal: 0.3, rough: 0.2 }, 20);
  p.add(new THREE.CylinderGeometry(0.9, 1.6, 12, 4), 0xcbb98f, { z: 0, y: 7, ry: Math.PI / 4 });
  p.box(20, 18, 4, 0xe0c9a0, { x: -17, z: 6, y: 9 }); p.box(20, 22, 4, 0xe6cfa6, { x: 17, z: -6, y: 11 });
  p.box(10, 20, 3, 0xd8b88a, { x: 0, z: -34, y: 10 });
  for (const x of [-4, 4]) p.cyl(2, 2.4, 22, 0xe0c9a0, { x, z: -34, y: 11 }, 12);
  return p.toGroup("navona");
}
function circus() {
  const p = new Part();
  p.box(24, 0.5, 70, 0xb89a6a, { y: 0.25, rough: 1 });
  p.box(2, 1.6, 52, 0xd8c8a4, { y: 1, x: 0 });
  p.box(1, 9, 1, 0xcbb98f, { y: 5.5, z: 8 });
  for (const x of [-11, 11]) p.box(2.4, 5, 70, 0xcbb98f, { x, y: 2.8 });
  for (let i = -8; i <= 8; i++) for (const x of [-11, 11]) p.box(2.6, 2.6, 1.2, 0x5e4e36, { x, z: i * 4, y: 3 });
  p.cyl(6, 6, 0.6, 0xcbb98f, { z: -34, y: 0.5, sz: 1 }, 20);
  return p.toGroup("circus");
}
function vittoriano() {
  const p = new Part();
  p.box(46, 6, 14, 0xf2efe6, { y: 3 });
  p.box(30, 8, 10, 0xf5f2ea, { y: 10, z: -1 });
  p.box(26, 6, 8, 0xf7f4ec, { y: 17, z: -2 });
  for (let i = -6; i <= 6; i++) p.cyl(0.9, 0.9, 16, 0xfbf8f0, { x: i * 3.4, y: 14, z: 5.5 }, 10);
  p.box(44, 2, 12, 0xf2efe6, { y: 22.5, z: 1 });
  for (const x of [-20, 20]) { p.box(4, 8, 4, 0xf2efe6, { x, y: 26 }); p.box(4.6, 1, 4.6, GOLD, { x, y: 30.6, metal: 0.6, rough: 0.3 }); }
  p.sph(2.2, GOLD, { y: 24, z: 4, metal: 0.6, rough: 0.3 });
  p.box(20, 0.6, 22, STONE2, { y: 0.3, z: 14 });
  return p.toGroup("vittoriano");
}
function borghese() {
  const p = new Part();
  p.cyl(30, 30, 0.4, 0x6f9a3c, { y: 0.2, rough: 1 }, 36);
  p.box(16, 9, 12, 0xe6d8b4, { y: 4.8, z: -8 });
  p.add(new THREE.ConeGeometry(11, 3, 4), 0x9a5a3a, { y: 10.8, z: -8, ry: Math.PI / 4, sy: 0.8 });
  for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; const x = Math.cos(t) * 24, z = Math.sin(t) * 24; p.cyl(0.5, 0.6, 7, 0x6f4a2a, { x, z, y: 3.5 }, 6); p.sph(4, 0x2f6a35, { x, z, y: 10, sy: 0.8 }, 8, 6); }
  p.cyl(9, 9, 0.6, 0x4a8fb5, { x: 6, z: 12, y: 0.5, metal: 0.3, rough: 0.2 }, 24);
  p.box(3, 0.4, 36, 0xcbb98f, { y: 0.45, ry: 0.3 });
  return p.toGroup("borghese");
}
function trastevere() {
  const p = new Part();
  p.box(40, 0.5, 40, 0xb8a98a, { y: 0.25 });
  const cs = [0xe0b078, 0xd8956a, 0xe6c58a, 0xcf8a5a];
  for (let i = 0; i < 6; i++) { const x = -16 + i * 6.4; const h = 10 + (i % 3) * 3; p.box(5.6, h, 8, cs[i % 4], { x, y: h / 2, z: -10 }); p.add(new THREE.ConeGeometry(4.6, 2.4, 4), 0x9a4a32, { x, y: h + 1.2, z: -10, ry: Math.PI / 4 }); }
  for (let i = 0; i < 5; i++) { const x = -13 + i * 6.4; const h = 11 + (i % 2) * 3; p.box(5.6, h, 8, cs[(i + 2) % 4], { x, y: h / 2, z: 10 }); p.add(new THREE.ConeGeometry(4.6, 2.4, 4), 0x9a4a32, { x, y: h + 1.2, z: 10, ry: Math.PI / 4 }); }
  for (const x of [-8, 8]) { p.cyl(0.2, 0.2, 5, 0x3f4a52, { x, y: 2.5 }, 6); p.sph(0.7, 0xf5dc8a, { x, y: 5.2, emissive: 1 }); }
  p.cyl(3.4, 3.6, 0.8, 0xd9d2c0, { y: 0.9 }, 14); p.cyl(2.8, 2.8, 0.3, 0x4aa6d8, { y: 1.3 }, 14);
  return p.toGroup("trastevere");
}
function tokyost() {
  const p = new Part();
  p.box(60, 14, 14, 0xb5523a, { y: 7 });
  p.box(60.6, 1.2, 14.6, 0xe8e0d0, { y: 14.5 });
  for (const x of [-26, 0, 26]) { p.cyl(5.6, 5.6, 5, 0x6a8a7a, { x, y: 17, metal: 0.3, rough: 0.4 }, 16); p.sph(5.6, 0x6a8a7a, { x, y: 19.5, sy: 0.9, metal: 0.3, rough: 0.4 }, 16, 8); }
  for (let i = -13; i <= 13; i++) p.box(1.2, 5, 0.4, 0xe6d9bd, { x: i * 2.2, y: 8, z: 7.2 });
  p.box(64, 0.5, 30, 0xb8a98a, { y: 0.25, z: 8 });
  for (const [x, h] of [[-22, 36], [22, 42]]) { p.box(14, h, 14, 0x9bb0c0, { x, z: -16, y: h / 2, metal: 0.4, rough: 0.2 }); }
  return p.toGroup("tokyost");
}
function ueno() {
  const p = new Part();
  p.cyl(30, 30, 0.4, 0x6f9a3c, { y: 0.2, rough: 1 }, 36);
  p.cyl(11, 11, 0.7, 0x4a8fb5, { y: 0.45, z: 8, metal: 0.3, rough: 0.2, sx: 1.5 }, 28);
  for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; const x = Math.cos(t) * 24, z = Math.sin(t) * 24 - 4; p.cyl(0.6, 0.8, 6, 0x5a3a2a, { x, z, y: 3 }, 6); p.sph(4.6, 0xf3b8c6, { x, z, y: 8.5, sy: 0.85 }, 8, 6); }
  p.box(8, 6, 6, 0xe8e0d0, { z: -18, y: 3 }); p.add(new THREE.ConeGeometry(7, 3.4, 4), 0x3d4752, { z: -18, y: 7.7, ry: Math.PI / 4, sy: 0.8 });
  p.box(3, 0.4, 40, 0xcbb98f, { y: 0.45, ry: 0.5 });
  return p.toGroup("ueno");
}
function akiba() {
  const p = new Part();
  p.box(50, 0.5, 36, 0x4a4d52, { y: 0.25 });
  const cols = [0xe0334b, 0x2f9bd8, 0xf0b429, 0x41b883, 0xb06be0, 0xf0803c];
  for (let i = 0; i < 6; i++) { const x = -20 + i * 8; const h = 16 + (i * 7 % 5) * 4; p.box(7.4, h, 10, 0xd8d6d0, { x, y: h / 2, z: -10 }); p.box(7.6, 5, 0.8, cols[i], { x, y: h - 4, z: -4.6, emissive: 1 }); p.box(5, 3, 0.6, cols[(i + 2) % 6], { x, y: 8, z: -4.6, emissive: 1 }); }
  for (let i = 0; i < 5; i++) { const x = -16 + i * 8; const h = 14 + (i * 5 % 4) * 4; p.box(7.4, h, 10, 0xc9ccd4, { x, y: h / 2, z: 12 }); p.box(7.6, 4, 0.8, cols[(i + 3) % 6], { x, y: h - 3, z: 6.6, emissive: 1 }); }
  p.box(40, 0.1, 5, 0xeeeeee, { y: 0.55 });
  return p.toGroup("akiba");
}
function tsukiji() {
  const p = new Part();
  p.box(56, 0.5, 34, 0xb8b0a0, { y: 0.25 });
  p.add(new THREE.CylinderGeometry(9, 9, 56, 3, 1, false, 0, Math.PI), 0x9aa6ae, { y: 7, rz: Math.PI / 2, rx: 0, sy: 1, sz: 0.5, sx: 0.5, metal: 0.4, rough: 0.4 });
  p.box(54, 3, 20, 0xe8e0d0, { y: 1.8, z: -2 });
  p.box(54, 0.6, 22, 0x8e99a3, { y: 6, z: -2 });
  const cols = [0xe0334b, 0x2f9bd8, 0xf0b429, 0x41b883];
  for (let i = -6; i <= 6; i++) { p.box(3.4, 0.4, 6, cols[(i + 6) % 4], { x: i * 4, y: 5, z: 12 }); p.cyl(0.15, 0.15, 5, 0xeeeeee, { x: i * 4 - 1.6, y: 2.5, z: 12 }, 6); p.cyl(0.15, 0.15, 5, 0xeeeeee, { x: i * 4 + 1.6, y: 2.5, z: 12 }, 6); }
  p.box(5, 2.2, 3, 0xf5f1ea, { x: 22, y: 1.5, z: 12 });
  return p.toGroup("tsukiji");
}
function rainbow() {
  const p = new Part();
  const white = 0xf2f2ee;
  for (const x of [-28, 28]) { p.box(2.2, 36, 2.2, white, { x: x, y: 18, z: -3 }); p.box(2.2, 36, 2.2, white, { x: x, y: 18, z: 3 }); p.box(2.4, 1.4, 8, white, { x, y: 24 }); p.box(2.4, 1.4, 8, white, { x, y: 34 }); }
  p.box(90, 1.6, 9, 0x9aa4ae, { y: 12 });
  p.box(90, 0.5, 0.5, 0xd24a3a, { y: 13.6, z: -4.2 }); p.box(90, 0.5, 0.5, 0x2f9bd8, { y: 13.6, z: 4.2 });
  for (let i = 0; i <= 18; i++) { const x = -45 + i * 5; const side = x < -28 ? -28 : x > 28 ? 28 : x; for (const z of [-3, 3]) p.beam(new THREE.Vector3(side, Math.abs(x) <= 28 ? 34 - Math.pow(x / 28, 2) * 6 : 34, z), new THREE.Vector3(x, 12.8, z * 1.2), 0.12, 0xdcdcd8); }
  p.box(96, 0.4, 14, 0x2a2e34, { y: 0.2 });
  return p.toGroup("rainbow");
}
function asakusabay() {
  const p = new Part();
  p.box(30, 3, 20, 0xb8b0a0, { y: 1.5 });
  p.box(12, 54, 14, 0x8a8f96, { x: -8, y: 28 });
  p.box(12, 54, 14, 0x8a8f96, { x: 8, y: 28 });
  p.box(12.6, 6, 14.6, 0x6d737a, { x: -8, y: 58 }); p.box(12.6, 6, 14.6, 0x6d737a, { x: 8, y: 58 });
  p.box(28, 16, 12, 0x8a8f96, { y: 20 });
  for (let y = 6; y < 54; y += 3.2) { p.box(12.2, 0.9, 14.2, 0x3b4a5a, { x: -8, y, metal: 0.4, rough: 0.2 }); p.box(12.2, 0.9, 14.2, 0x3b4a5a, { x: 8, y, metal: 0.4, rough: 0.2 }); }
  p.cyl(0.2, 0.5, 14, 0xe0334b, { x: -8, y: 68 }, 6);
  return p.toGroup("asakusabay");
}


// ---------- 음식점과 박물관 공용 모델 ----------
function awningShop(name, wall, awning, roof, opts = {}) {
  const p = new Part();
  const { w = 18, d = 12, h = 8, signColor = 0xf5e8c0 } = opts;
  p.box(w, h, d, wall, { y: h / 2 });
  p.box(w + 0.6, 0.8, d + 0.6, roof, { y: h + 0.4 });
  p.box(w - 2, 0.2, 0.2, roof, { y: h + 1 });
  for (let i = 0; i < 6; i++) p.box(w / 6, 0.5, 4, i % 2 ? 0xf2efe6 : awning, { x: -w / 2 + w / 12 + (i * w) / 6, y: 5.2, z: d / 2 + 1.8, rx: 0.3 });
  p.box(w * 0.6, 2.2, 0.4, signColor, { y: 7, z: d / 2 + 0.2, emissive: 1 });
  p.box(3.4, 4.6, 0.3, 0x4a3426, { x: -w / 4, y: 2.3, z: d / 2 + 0.05 });
  p.box(w * 0.4, 3.2, 0.3, GLASS, { x: w / 5, y: 3.4, z: d / 2 + 0.05, metal: 0.4, rough: 0.15 });
  for (const x of [-w / 3, w / 3]) { p.cyl(0.9, 0.9, 0.8, 0x3a3a3a, { x, z: d / 2 + 4, y: 0.9 }, 8); p.cyl(0.14, 0.14, 0.9, 0x3a3a3a, { x, z: d / 2 + 4, y: 0.45 }, 6); }
  p.box(w + 6, 0.3, d + 8, 0xb8a98a, { y: 0.15, z: 2 });
  return p.toGroup(name);
}
function bistro() { return awningShop("bistro", 0xe6d8b8, 0x2f6a4f, 0x4b5a66); }
function cafe() { return awningShop("cafe", 0xe9cfa0, 0xc2412b, 0x6a4a3a, { w: 14, d: 10, h: 7 }); }
function pub() { return awningShop("pub", 0x7a3a2e, 0x1f3a2a, 0x2f3a36, { w: 20, d: 12, h: 9, signColor: 0xe8c660 }); }
function trattoria() { return awningShop("trattoria", 0xe0a85a, 0xb8352a, 0x9a4a32, { w: 18, d: 12, h: 9, signColor: 0xf5ecd0 }); }
function sushi() {
  const p = new Part();
  p.box(16, 7, 11, 0xf0ece4, { y: 3.5 });
  p.box(18, 1, 13, 0x3d4752, { y: 7.5 });
  p.add(new THREE.ConeGeometry(11, 3, 4), 0x2f3841, { y: 9.5, ry: Math.PI / 4, sz: 0.8 });
  p.box(16, 3, 0.4, 0xc7382b, { y: 5.6, z: 5.8 });
  p.box(10, 4, 0.3, 0x2a2420, { x: -2, y: 2.4, z: 5.55 });
  for (const x of [-6, 6]) p.cyl(0.9, 0.9, 1.4, 0xf2e6c8, { x, y: 5.8, z: 7 }, 10);
  p.box(8, 0.3, 0.3, 0x2a2420, { x: 0, y: 5.2, z: 6.4 });
  for (const [x, c] of [[-4, 0xe0334b], [0, 0xf0b429], [4, 0xe0334b]]) p.box(2, 3.2, 0.4, c, { x, y: 7, z: 6.4, emissive: 1 });
  p.box(20, 0.3, 17, 0xb8a98a, { y: 0.15, z: 1 });
  return p.toGroup("sushi");
}
function market() {
  const p = new Part();
  p.box(40, 0.4, 28, 0xb8a98a, { y: 0.2 });
  const cols = [0xe0334b, 0x2f9bd8, 0xf0b429, 0x41b883, 0xe6821e];
  for (let i = 0; i < 5; i++) { const x = -16 + i * 8; p.box(6.4, 0.5, 6, cols[i], { x, y: 5.4, z: -6, rx: 0.15 }); for (const dx of [-3, 3]) p.cyl(0.18, 0.18, 5, 0x5a4636, { x: x + dx, y: 2.7, z: -9 }, 6); p.box(6, 1.6, 3, 0x7a5a3a, { x, y: 1.1, z: -6 }); for (let k = 0; k < 3; k++) p.sph(0.6, [0xe0334b, 0x41b883, 0xf0b429][k], { x: x - 1.8 + k * 1.8, y: 2.2, z: -6 }, 8, 6); }
  for (let i = 0; i < 4; i++) { const x = -12 + i * 8; p.box(6.4, 0.5, 6, cols[(i + 2) % 5], { x, y: 5.4, z: 8, rx: -0.15 }); p.box(6, 1.6, 3, 0x7a5a3a, { x, y: 1.1, z: 8 }); for (const dx of [-3, 3]) p.cyl(0.18, 0.18, 5, 0x5a4636, { x: x + dx, y: 2.7, z: 11 }, 6); }
  return p.toGroup("market");
}
function museumClassic() {
  const p = new Part();
  p.box(34, 11, 16, 0xe6dcc2, { y: 5.5 });
  p.box(35, 1.2, 17, STONE2, { y: 11.6 });
  p.add(new THREE.ConeGeometry(10, 3.4, 3), STONE2, { y: 14, z: 8.6, rx: Math.PI / 2, sz: 0.4, sx: 1.6 });
  for (let i = -4; i <= 4; i++) p.cyl(0.8, 0.8, 10, 0xf3ecd8, { x: i * 3.2, y: 5.2, z: 8.8 }, 10);
  p.box(36, 0.8, 4, STONE2, { y: 0.4, z: 12 });
  p.box(6, 6, 0.4, 0x3a342c, { y: 3.2, z: 8.1 });
  return p.toGroup("museum-classic");
}
function museumWing() {
  const p = new Part();
  p.box(40, 9, 12, 0xd9c8a4, { y: 4.5, z: -6 });
  for (const x of [-16, 16]) p.box(10, 12, 18, 0xd9c8a4, { x, y: 6, z: 0 });
  p.box(40.6, 1, 12.6, STONE2, { y: 9.5, z: -6 });
  for (const x of [-16, 16]) p.add(new THREE.ConeGeometry(8, 3.6, 4), 0x56606a, { x, y: 13.8, z: 0, ry: Math.PI / 4 });
  for (let i = -5; i <= 5; i++) p.box(1.2, 4, 0.4, 0x4a4a4a, { x: i * 3 , y: 5, z: 0.3 });
  p.box(8, 5, 0.4, 0x3a342c, { y: 2.6, z: 0.1 });
  p.box(42, 0.4, 24, 0xb8a98a, { y: 0.2, z: 2 });
  return p.toGroup("museum-wing");
}
function museumModern() {
  const p = new Part();
  p.box(28, 8, 18, 0xe9ecee, { y: 4, x: -4 });
  p.box(18, 8, 14, 0x9fb4c2, { y: 12, x: 4, z: 2, metal: 0.4, rough: 0.2 });
  p.box(14, 5, 12, 0x4a5662, { y: 18.5, x: 8, z: 4 });
  for (let y = 2; y < 9; y += 3) p.box(28.2, 1.4, 18.2, 0x3b4a5a, { y, x: -4, metal: 0.4, rough: 0.2 });
  p.box(8, 0.8, 8, 0xf0b429, { x: 14, y: 0.4, z: 12 });
  p.box(34, 0.4, 26, 0xb8a98a, { y: 0.2, z: 2 });
  return p.toGroup("museum-modern");
}
function museumDome() {
  const p = new Part();
  p.box(32, 9, 18, 0xe9dcc0, { y: 4.5 });
  p.cyl(8, 8.4, 6, 0xe9dcc0, { y: 12, z: 0 }, 20);
  p.sph(8.2, 0x7c9aa0, { y: 15, sy: 0.85, metal: 0.4, rough: 0.4 }, 20, 12);
  p.cyl(1, 1, 3, 0xe9dcc0, { y: 21 }, 8);
  for (const x of [-12, 12]) p.box(7, 13, 7, 0xe3d4b2, { x, y: 6.5, z: 5 });
  for (let i = -4; i <= 4; i++) p.cyl(0.6, 0.6, 7, 0xf3ecd8, { x: i * 2.6, y: 3.8, z: 9.6 }, 8);
  p.box(34, 0.4, 28, 0xb8a98a, { y: 0.2, z: 3 });
  return p.toGroup("museum-dome");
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
await save("bigben.glb", bigben());
await save("london-eye.glb", londonEye());
await save("buckingham.glb", buckingham());
await save("stpauls.glb", stpauls());
await save("towerbridge.glb", towerbridge());
await save("britmuseum.glb", britmuseum());
await save("colosseum.glb", colosseum());
await save("forum.glb", forum());
await save("trevi.glb", trevi());
await save("rpantheon.glb", rpantheon());
await save("stpeter.glb", stpeter());
await save("spanish.glb", spanish());
await save("tokyotower.glb", tokyotower());
await save("sensoji.glb", sensoji());
await save("skytree.glb", skytree());
await save("shibuya.glb", shibuya());
await save("meiji.glb", meiji());
await save("imperial.glb", imperial());
await save("wabbey.glb", wabbey());
await save("toweroflondon.glb", toweroflondon());
await save("trafalgar.glb", trafalgar());
await save("tatemodern.glb", tatemodern());
await save("hydepark.glb", hydepark());
await save("covent.glb", covent());
await save("castel.glb", castel());
await save("navona.glb", navona());
await save("circus.glb", circus());
await save("vittoriano.glb", vittoriano());
await save("borghese.glb", borghese());
await save("trastevere.glb", trastevere());
await save("tokyost.glb", tokyost());
await save("ueno.glb", ueno());
await save("akiba.glb", akiba());
await save("tsukiji.glb", tsukiji());
await save("rainbow.glb", rainbow());
await save("asakusabay.glb", asakusabay());
await save("bistro.glb", bistro());
await save("cafe.glb", cafe());
await save("pub.glb", pub());
await save("trattoria.glb", trattoria());
await save("sushi.glb", sushi());
await save("market.glb", market());
await save("museum-classic.glb", museumClassic());
await save("museum-wing.glb", museumWing());
await save("museum-modern.glb", museumModern());
await save("museum-dome.glb", museumDome());
await save("buildings.glb", building("b0", 16, 11, 14, 0xe3d6bb, SLATE), building("b1", 22, 12, 17, 0xd9c8a4, 0x56606a), building("b2", 13, 10, 12, 0xeadfc8, 0x4b5a66));
await save("trees.glb", tree("t0", 0xb8301c, 3), tree("t1", 0xd8591a, 5), tree("t2", 0xe6a728, 7), tree("t3", 0x7a9a2e, 9));
await save("props.glb", lantern(), bench());
