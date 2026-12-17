import { modelOf, toLocalOf, type Place } from "./places";
import type { SimState, Timeline } from "./timeline";

/** 장면 1단위가 실제 몇 m인지. 거리를 이만큼 줄여서 놓는다 */
export const REAL_M_PER_WORLD = 20;
/** 랜드마크 앞에 서는 거리(장면 단위). 랜드마크 모델 크기에 맞춘다 */
export const STAND_OFF: Record<string, number> = {
  eiffel: 46, louvre: 38, orsay: 30, notre: 34, arc: 30, opera: 28, montm: 40, defense: 52,
  concorde: 26, pompidou: 32, pantheon: 30, luxem: 36, montparn: 34, grandpal: 34,
  bigben: 24, "london-eye": 46, buckingham: 40, stpauls: 34, towerbridge: 40, britmuseum: 36,
  colosseum: 46, forum: 40, trevi: 24, rpantheon: 28, stpeter: 56, spanish: 28,
  tokyotower: 44, sensoji: 40, skytree: 52, shibuya: 34, meiji: 38, imperial: 40,
  wabbey: 40, toweroflondon: 44, trafalgar: 30, tatemodern: 40, hydepark: 40, covent: 34,
  castel: 38, navona: 36, circus: 44, vittoriano: 44, borghese: 36, trastevere: 32,
  tokyost: 40, ueno: 38, akiba: 34, tsukiji: 34, rainbow: 52, asakusabay: 36,
};
/** 랜드마크 모델의 대략 높이(장면 단위). 1인칭 올려다보는 각을 정한다 */
export const LANDMARK_HEIGHT: Record<string, number> = {
  eiffel: 120, louvre: 16, orsay: 18, notre: 34, arc: 26, opera: 28, montm: 30, defense: 40,
  concorde: 22, pompidou: 18, pantheon: 32, luxem: 12, montparn: 60, grandpal: 20,
  bigben: 40, "london-eye": 52, buckingham: 18, stpauls: 40, towerbridge: 28, britmuseum: 16,
  colosseum: 22, forum: 12, trevi: 14, rpantheon: 20, stpeter: 50, spanish: 14,
  tokyotower: 100, sensoji: 24, skytree: 130, shibuya: 28, meiji: 16, imperial: 16,
  wabbey: 34, toweroflondon: 20, trafalgar: 30, tatemodern: 36, hydepark: 12, covent: 14,
  castel: 26, navona: 22, circus: 8, vittoriano: 34, borghese: 12, trastevere: 14,
  tokyost: 18, ueno: 14, akiba: 24, tsukiji: 12, rainbow: 40, asakusabay: 70,
};

/** 음식점과 박물관 모델 종류별 크기(장면 단위) */
const MODEL_SIZE: Record<string, { standOff: number; height: number }> = {
  bistro: { standOff: 22, height: 9 }, cafe: { standOff: 20, height: 8 }, pub: { standOff: 22, height: 10 },
  market: { standOff: 28, height: 10 }, trattoria: { standOff: 22, height: 10 }, sushi: { standOff: 20, height: 9 },
  "museum-classic": { standOff: 34, height: 16 }, "museum-wing": { standOff: 36, height: 16 },
  "museum-modern": { standOff: 34, height: 18 }, "museum-dome": { standOff: 34, height: 20 },
};
/** 장소 앞에 서는 거리(장면 단위) */
export const standOffOf = (p: Pick<Place, "id" | "model">): number => STAND_OFF[p.id] ?? MODEL_SIZE[modelOf(p)]?.standOff ?? 36;
/** 모델의 대략 높이(장면 단위) */
export const heightOf = (p: Pick<Place, "id" | "model">): number => LANDMARK_HEIGHT[p.id] ?? MODEL_SIZE[modelOf(p)]?.height ?? 24;

export interface Vec2 { x: number; z: number }
/** yaw: 진행 방향 (sin yaw, cos yaw)가 (x, z) 방향이다 */
export interface Stand extends Vec2 { yaw: number }
export interface SegmentStops { from: Stand; to: Stand }
export interface Pose extends Stand { moving: boolean }

/** 도시 중심(파리는 에펠탑)이 원점, 동쪽이 +x, 북쪽이 -z */
export function toWorld(place: Pick<Place, "lat" | "lon" | "city">): Vec2 {
  const l = toLocalOf(place);
  return { x: l.x / REAL_M_PER_WORLD, z: -l.y / REAL_M_PER_WORLD };
}

const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);

/** 구간마다 시작 지점과 끝 지점을 정한다. 체류는 랜드마크 앞, 이동은 앞뒤 체류 지점 사이다 */
export function buildStops(timeline: Timeline): SegmentStops[] {
  const segs = timeline.segments;
  const stops: SegmentStops[] = new Array(segs.length);
  let prev: Vec2 | null = null;
  let prevDay = -1;
  segs.forEach((seg, i) => {
    if (seg.kind !== "stay") return;
    const c = toWorld(seg.to);
    // 도착 방향: 직전 체류 지점에서 오는 방향. 하루의 첫 장소는 남쪽에서 북쪽을 본다
    let dx = 0, dz = -1;
    if (prev && prevDay === seg.day) {
      dx = c.x - prev.x;
      dz = c.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
    }
    const so = standOffOf(seg.to);
    const stand: Stand = { x: c.x - dx * so, z: c.z - dz * so, yaw: yawOf(dx, dz) };
    stops[i] = { from: stand, to: stand };
    prev = stand;
    prevDay = seg.day;
  });
  segs.forEach((seg, i) => {
    if (seg.kind !== "move") return;
    const a = stops[i - 1].to;
    const b = stops[i + 1].from;
    const yaw = yawOf(b.x - a.x, b.z - a.z);
    stops[i] = { from: { x: a.x, z: a.z, yaw }, to: { x: b.x, z: b.z, yaw } };
  });
  // 이동 구간의 끝 지점은 다음 체류 지점과 같은 객체여야 이음새가 없다
  segs.forEach((seg, i) => {
    if (seg.kind === "move") stops[i] = { from: stops[i - 1].to, to: stops[i + 1].from };
  });
  return stops;
}

export function poseAt(timeline: Timeline, stops: SegmentStops[], state: SimState): Pose {
  const i = timeline.segments.indexOf(state.segment);
  const { from, to } = stops[i];
  if (state.segment.kind === "stay") return { ...from, moving: false };
  const f = state.fraction;
  const yaw = yawOf(to.x - from.x, to.z - from.z);
  return { x: from.x + (to.x - from.x) * f, z: from.z + (to.z - from.z) * f, yaw, moving: true };
}

export interface PartyMember { lead: boolean; child: boolean; side: number; back: number }
/** 일행 배치: 내가 맨 앞이고, 나머지는 뒤쪽 양옆으로 선다(성인 먼저, 어린이 나중) */
export function partyMembers(adults: number, children: number): PartyMember[] {
  const total = Math.max(1, adults + children);
  const list: PartyMember[] = [];
  for (let i = 0; i < total; i++) {
    const child = i >= adults;
    if (i === 0) { list.push({ lead: true, child, side: 0, back: 0 }); continue; }
    const row = Math.ceil(i / 2);
    const sign = i % 2 ? 1 : -1;
    list.push({ lead: false, child, side: sign * (0.9 + 0.35 * (row - 1)), back: 1.3 * row });
  }
  return list;
}
