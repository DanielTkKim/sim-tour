// 절차적(Procedural) 에펠탑 지오메트리 — 데모 2·3·4가 공유
// 단위: 미터. 원점 = 탑 중심 지면, +Y = 위쪽
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const EIFFEL = {
  baseHalf: 62.5,     // 밑변 125m
  level1: 57.6,       // 1층 전망대
  level2: 115.7,      // 2층 전망대
  level3: 276.1,      // 꼭대기 전망대
  structureTop: 300,
  antennaTop: 330,
  lat: 48.85837, lon: 2.294481,
};

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 바깥 모서리의 반폭 (지수 곡선 프로파일) */
export const outer = (h) => 3 + 59.5 * Math.exp(-h / 85);
/** 다리 하나의 폭 */
const legW = (h) => 25 * Math.exp(-h / 120);
/** 다리 안쪽 모서리 반폭 — 2층 위에서 네 다리가 하나로 합쳐짐 */
export const inner = (h) => Math.max(0, outer(h) - legW(h)) * (1 - smoothstep(118, 190, h));
const MERGE_H = 190;

/** 탑을 이루는 모든 부재(beam)와 솔리드(전망대 등)를 기술 */
export function buildEiffelSpec() {
  const beams = [];   // {a, b, r, kind}
  const solids = [];  // {type:'box'|'cyl', ...}
  const B = (a, b, r, kind = 'lattice') => beams.push({ a: a.clone(), b: b.clone(), r, kind });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---- 높이 단계 (패널 높이는 단면 폭에 비례)
  const levels = [0];
  while (levels[levels.length - 1] < EIFFEL.structureTop) {
    const h = levels[levels.length - 1];
    const w = h < MERGE_H ? Math.max(legW(h), outer(h) - inner(h)) : outer(h) * 2;
    levels.push(Math.min(EIFFEL.structureTop, h + THREE.MathUtils.clamp(w * 0.42, 2.6, 10)));
  }

  const quadrants = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  // 다리 하나의 네 모서리 (둘레 순서)
  const legCorners = (h, sx, sz) => {
    const o = outer(h), i = inner(h);
    return [V(sx * o, h, sz * o), V(sx * i, h, sz * o), V(sx * i, h, sz * i), V(sx * o, h, sz * i)];
  };
  const shaftCorners = (h) => { const o = outer(h); return [V(o, h, o), V(-o, h, o), V(-o, h, -o), V(o, h, -o)]; };

  const scaleR = (h) => Math.sqrt(Math.max(0.12, outer(h) / 62.5));

  for (let k = 0; k < levels.length - 1; k++) {
    const h0 = levels[k], h1 = levels[k + 1];
    const k0 = scaleR(h0);
    const sets = h0 < MERGE_H
      ? quadrants.map(([sx, sz]) => [legCorners(h0, sx, sz), legCorners(h1, sx, sz)])
      : [[shaftCorners(h0), shaftCorners(h1)]];
    for (const [c0, c1] of sets) {
      for (let j = 0; j < 4; j++) {
        const n = (j + 1) % 4;
        B(c0[j], c1[j], 0.55 * k0, 'chord');            // 주 기둥
        B(c0[j], c1[n], 0.16 * k0);                       // X 브레이싱
        B(c0[n], c1[j], 0.16 * k0);
        B(c1[j], c1[n], 0.2 * k0, 'tie');                 // 수평재
        // 패널 중앙 보조 수평재 (격자감)
        const m0 = c0[j].clone().lerp(c1[j], 0.5), m1 = c0[n].clone().lerp(c1[n], 0.5);
        B(m0, m1, 0.09 * k0);
      }
    }
  }

  // ---- 1층 아래 장식 아치 (4면)
  const ARCH_TOP = 39;
  for (let side = 0; side < 4; side++) {
    const rot = new THREE.Matrix4().makeRotationY((side * Math.PI) / 2);
    const pts = [[], []];
    const N = 36;
    for (let s = 0; s <= N; s++) {
      const t = (s / N) * Math.PI;
      const y = 3 + (ARCH_TOP - 3) * Math.pow(Math.sin(t), 0.75);
      const x = Math.cos(t) * inner(y) * 0.985;
      pts[0].push(V(x, y, outer(y) - 0.6).applyMatrix4(rot));
      pts[1].push(V(x, y - 2.2, outer(y) - 0.6).applyMatrix4(rot));
    }
    for (let s = 0; s < N; s++) {
      B(pts[0][s], pts[0][s + 1], 0.45, 'arch');
      B(pts[1][s], pts[1][s + 1], 0.35, 'arch');
      B(pts[0][s], pts[1][s + 1], 0.1);
      // 아치에서 1층 바닥까지의 수직 스팬드럴
      if (s % 2 === 0) {
        const topY = EIFFEL.level1 - 6.5;
        const local = pts[0][s].clone().applyMatrix4(rot.clone().invert());
        if (Math.abs(local.x) < inner(topY) - 1 && topY - local.y > 1) {
          const top = V(local.x, topY, outer(topY) - 0.6).applyMatrix4(rot);
          B(pts[0][s], top, 0.12);
        }
      }
    }
  }

  // ---- 전망대 (중앙이 뚫린 사각 링)
  const ring = (y, thick, half, width, color) => {
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      solids.push({ type: 'box', w: half * 2 + width, h: thick, d: width, x: Math.sin(a) * half, y: y - thick / 2, z: Math.cos(a) * half, ry: a, color });
    }
  };
  const o1 = outer(EIFFEL.level1), o2 = outer(EIFFEL.level2);
  ring(EIFFEL.level1, 6.5, o1 - 3.5, 10, 0x6e5640);
  ring(EIFFEL.level1 + 3.2, 3.2, o1 - 0.2, 1.5, 0x8a7055); // 갤러리 벽
  ring(EIFFEL.level2, 4.5, o2 - 2.5, 7, 0x6e5640);
  ring(EIFFEL.level2 + 2.4, 2.4, o2 - 0.2, 1, 0x8a7055);

  // ---- 꼭대기
  const o3 = outer(EIFFEL.level3);
  solids.push({ type: 'box', w: o3 * 2 + 5, h: 2.5, d: o3 * 2 + 5, x: 0, y: EIFFEL.level3 - 1.25, z: 0, color: 0x6e5640 });
  solids.push({ type: 'box', w: o3 * 1.5, h: 9, d: o3 * 1.5, x: 0, y: EIFFEL.level3 + 4.5, z: 0, color: 0x9a8060 });
  solids.push({ type: 'cyl', r0: 2.6, r1: 3.2, h: 6, x: 0, y: EIFFEL.structureTop + 3, z: 0, color: 0x7d6650 });
  solids.push({ type: 'cyl', r0: 1.5, r1: 2.6, h: 5, x: 0, y: EIFFEL.structureTop + 8.5, z: 0, color: 0xb8b8b8 });
  solids.push({ type: 'cyl', r0: 0.35, r1: 0.9, h: 19, x: 0, y: EIFFEL.structureTop + 20.5, z: 0, color: 0xd0d0d0 });

  // ---- 기초 (다리 받침)
  for (const [sx, sz] of quadrants) {
    const c = (outer(0) + inner(0)) / 2;
    solids.push({ type: 'box', w: 28, h: 2, d: 28, x: sx * c, y: 1, z: sz * c, color: 0xb9ab95 });
  }

  return { beams, solids, levels };
}

const tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** 지오메트리 하나로 병합된 에펠탑 Group (GLB 내보내기 친화적) */
export function buildEiffelGroup({ color = 0x6f5a44 } = {}) {
  const { beams, solids } = buildEiffelSpec();
  const group = new THREE.Group();
  group.name = 'EiffelTower_Procedural';

  const unit = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  unit.deleteAttribute('uv');
  const parts = [];
  const m = new THREE.Matrix4();
  for (const { a, b, r } of beams) {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 1e-3) continue;
    tmpQ.setFromUnitVectors(UP, dir.normalize());
    m.compose(a.clone().add(b).multiplyScalar(0.5), tmpQ, new THREE.Vector3(r, len, r));
    parts.push(unit.clone().applyMatrix4(m));
  }
  const lattice = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.55 })
  );
  lattice.name = 'Lattice';
  lattice.castShadow = lattice.receiveShadow = true;
  group.add(lattice);

  for (const s of solids) {
    const g = s.type === 'box' ? new THREE.BoxGeometry(s.w, s.h, s.d) : new THREE.CylinderGeometry(s.r0, s.r1, s.h, 16);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.3, roughness: 0.7 }));
    mesh.position.set(s.x, s.y, s.z);
    if (s.ry) mesh.rotation.y = s.ry;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.userData.beamCount = beams.length;
  return group;
}

/** 표면을 점으로 샘플링 — 합성 Gaussian Splat 용 */
export function sampleEiffelPoints(spacing = 0.6) {
  const { beams, solids } = buildEiffelSpec();
  const pts = []; // {p, kind, r}
  for (const { a, b, r, kind } of beams) {
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) pts.push({ p: a.clone().lerp(b, i / n), r, kind });
  }
  for (const s of solids) {
    if (s.type !== 'box') continue;
    const n = Math.min(4000, Math.ceil((s.w * s.d) / (spacing * spacing * 4)));
    const rot = new THREE.Matrix4().makeRotationY(s.ry || 0);
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3((Math.random() - 0.5) * s.w, (Math.random() < 0.5 ? 0.5 : -0.5) * s.h, (Math.random() - 0.5) * s.d).applyMatrix4(rot);
      p.add(new THREE.Vector3(s.x, s.y, s.z));
      pts.push({ p, r: spacing * 1.2, kind: 'deck', color: s.color });
    }
  }
  return pts;
}
