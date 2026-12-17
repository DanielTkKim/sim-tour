import { toLocalOf, type ModeId, type Place } from "./places";
import type { TripPlan } from "./plan";

export interface Viewpoint {
  x: number;
  y: number;
  /** 0 = 북쪽, 시계 방향(라디안) */
  yaw: number;
  /** 위로 올려다보는 각(라디안) */
  pitch: number;
}
export interface Segment {
  kind: "move" | "stay";
  day: number;
  from: Place;
  to: Place;
  mode?: ModeId;
  plannedMin: number;
  clockMin: number;
  playSec: number;
  t0: number;
  /** 1인칭 카메라. 체류는 한 지점이고 이동은 시작에서 끝으로 간다 */
  view: { start: Viewpoint; end: Viewpoint };
}
export interface Timeline {
  segments: Segment[];
  totalSec: number;
}
export interface SimState {
  segment: Segment;
  fraction: number;
  clockMin: number;
  /** 지도 평면 좌표(m) */
  x: number;
  y: number;
}

const STAY_SEC = 3.5;
const MOVE_SEC_MIN = 4;
const MOVE_SEC_MAX = 12;
const MOVE_SEC_PER_PLANNED_MIN = 0.5;
const EYE_PITCH_LIMIT = (28 * Math.PI) / 180;
const ROAD_PITCH = 0.03;
/** 장소에서 이만큼 떨어진 곳에서 올려다본다(m) */
const STAND_OFF_M: Record<string, number> = {
  eiffel: 270, louvre: 170, orsay: 130, notre: 150, arc: 110, opera: 120, montm: 150, defense: 230,
  bigben: 130, "london-eye": 160, buckingham: 130, stpauls: 140, towerbridge: 140, britmuseum: 120,
  colosseum: 150, forum: 110, trevi: 80, rpantheon: 90, stpeter: 190, spanish: 100,
  tokyotower: 250, sensoji: 110, skytree: 400, shibuya: 120, meiji: 110, imperial: 130,
  wabbey: 130, toweroflondon: 140, trafalgar: 100, tatemodern: 140, hydepark: 120, covent: 100,
  castel: 120, navona: 100, circus: 110, vittoriano: 130, borghese: 120, trastevere: 100,
  tokyost: 120, ueno: 120, akiba: 110, tsukiji: 110, rainbow: 200, asakusabay: 200,
  concorde: 100, pompidou: 110, pantheon: 110, luxem: 120, montparn: 200, grandpal: 120,
};

/** 재생은 실제 소요 시간에 비례하지 않는다: 이동 4~12초, 체류 3.5초 */
export function playbackSeconds(kind: "move" | "stay", plannedMin: number): number {
  if (kind === "stay") return STAY_SEC;
  return Math.min(MOVE_SEC_MAX, Math.max(MOVE_SEC_MIN, plannedMin * MOVE_SEC_PER_PLANNED_MIN));
}

export function buildTimeline(plan: TripPlan): Timeline {
  const segments: Segment[] = [];
  for (const day of plan.days) {
    let spot: Viewpoint | null = null;
    for (const item of day.items) {
      const p = toLocalOf(item.place);
      let standOff = STAND_OFF_M[item.place.id] ?? 150;
      let dir = { x: 0, y: 1 };
      if (item.move && spot) {
        const dx = p.x - spot.x;
        const dy = p.y - spot.y;
        const len = Math.hypot(dx, dy);
        standOff = Math.min(standOff, len * 0.6);
        dir = { x: dx / len, y: dy / len };
      }
      const view: Viewpoint = {
        x: p.x - dir.x * standOff,
        y: p.y - dir.y * standOff,
        yaw: Math.atan2(dir.x, dir.y),
        pitch: Math.min(EYE_PITCH_LIMIT, Math.atan2(item.place.realHeightM * 0.45, standOff)),
      };
      if (item.move && spot) {
        const mv = item.move;
        segments.push({
          kind: "move", day: day.day, from: mv.from, to: mv.to, mode: mv.mode,
          plannedMin: mv.mins, clockMin: mv.startMin, playSec: playbackSeconds("move", mv.mins), t0: 0,
          view: { start: spot, end: view },
        });
      }
      segments.push({
        kind: "stay", day: day.day, from: item.place, to: item.place,
        plannedMin: item.stayMin, clockMin: item.startMin, playSec: STAY_SEC, t0: 0,
        view: { start: view, end: view },
      });
      spot = view;
    }
  }
  let total = 0;
  for (const s of segments) {
    s.t0 = total;
    total += s.playSec;
  }
  // 이동 카메라는 이전 체류 지점에서 다음 체류 지점까지 진행 방향을 보며 간다.
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.kind !== "move") continue;
    const from = s.view.start;
    const to = segments[i + 1].view.start;
    const yaw = Math.atan2(to.x - from.x, to.y - from.y);
    s.view = { start: { ...from, yaw, pitch: ROAD_PITCH }, end: { ...to, yaw, pitch: ROAD_PITCH } };
  }
  return { segments, totalSec: total };
}

export function stateAt(tl: Timeline, t: number): SimState {
  const clamped = Math.min(tl.totalSec, Math.max(0, t));
  let seg = tl.segments[0];
  for (const s of tl.segments) if (s.t0 <= clamped) seg = s;
  const fraction = Math.min(1, Math.max(0, (clamped - seg.t0) / seg.playSec));
  const a = toLocalOf(seg.from);
  const b = toLocalOf(seg.to);
  return {
    segment: seg,
    fraction,
    clockMin: seg.clockMin + seg.plannedMin * fraction,
    x: a.x + (b.x - a.x) * fraction,
    y: a.y + (b.y - a.y) * fraction,
  };
}

export function advance(tl: Timeline, t: number, dtSec: number, speed: number): { t: number; ended: boolean } {
  const next = Math.min(tl.totalSec, t + dtSec * speed);
  return { t: next, ended: next >= tl.totalSec };
}
