import { describe, expect, it } from "vitest";

import { DEFAULT_INPUT, buildPlan } from "./plan";
import { getPlace } from "./places";
import { buildTimeline, stateAt } from "./timeline";
import { REAL_M_PER_WORLD, buildStops, poseAt, toWorld } from "./world";

const timeline = buildTimeline(buildPlan(DEFAULT_INPUT));
const stops = buildStops(timeline);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("장면 좌표", () => {
  it("에펠탑은 원점이고 북쪽이 -z입니다", () => {
    const e = toWorld(getPlace("eiffel"));
    expect(e.x).toBeCloseTo(0);
    expect(e.z).toBeCloseTo(0);
    expect(toWorld(getPlace("montm")).z).toBeLessThan(0);
    expect(toWorld(getPlace("louvre")).x).toBeGreaterThan(0);
  });

  it("에펠탑에서 루브르까지 거리는 실제 약 3.2km를 줄인 비율입니다", () => {
    const d = dist(toWorld(getPlace("eiffel")), toWorld(getPlace("louvre")));
    expect(d * REAL_M_PER_WORLD).toBeGreaterThan(3100);
    expect(d * REAL_M_PER_WORLD).toBeLessThan(3400);
  });
});

describe("구간별 위치와 방향", () => {
  it("구간마다 시작·끝 지점이 하나씩 있고 이동은 앞뒤 체류 지점을 잇습니다", () => {
    expect(stops).toHaveLength(timeline.segments.length);
    timeline.segments.forEach((seg, i) => {
      if (seg.kind !== "move") return;
      expect(stops[i].from).toEqual(stops[i - 1].to);
      expect(stops[i].to).toEqual(stops[i + 1].from);
    });
  });

  it("체류 중에는 랜드마크 앞에서 랜드마크를 바라봅니다", () => {
    timeline.segments.forEach((seg, i) => {
      if (seg.kind !== "stay") return;
      const place = toWorld(seg.to);
      const s = stops[i].from;
      const toward = { x: place.x - s.x, z: place.z - s.z };
      expect(Math.hypot(toward.x, toward.z)).toBeGreaterThan(10);
      // heading은 (sin yaw, cos yaw)가 랜드마크 방향과 같다
      expect(Math.sin(s.yaw) * toward.x + Math.cos(s.yaw) * toward.z).toBeGreaterThan(0.99 * Math.hypot(toward.x, toward.z));
    });
  });

  it("재생 시점의 위치가 구간 안에서 시작에서 끝으로 움직입니다", () => {
    const i = timeline.segments.findIndex((s) => s.kind === "move");
    const seg = timeline.segments[i];
    const a = poseAt(timeline, stops, stateAt(timeline, seg.t0));
    const b = poseAt(timeline, stops, stateAt(timeline, seg.t0 + seg.playSec / 2));
    const c = poseAt(timeline, stops, stateAt(timeline, seg.t0 + seg.playSec - 0.001));
    expect(dist(a, stops[i].from)).toBeLessThan(0.01);
    expect(dist(b, stops[i].from)).toBeGreaterThan(1);
    expect(dist(c, stops[i].to)).toBeLessThan(0.1);
    expect(a.moving).toBe(true);
  });
});

describe("동행자 배치", () => {
  it("일행 수만큼 자리를 주고 어린이는 작다", async () => {
    const { partyMembers } = await import("./world");
    const m = partyMembers(2, 2);
    expect(m).toHaveLength(4);
    expect(m.filter((x) => x.child)).toHaveLength(2);
    expect(m[0]).toMatchObject({ lead: true, child: false });
    expect(m[0].side).toBe(0);
    expect(m[0].back).toBe(0);
  });

  it("나 혼자면 동행자가 없고, 최대 8명까지 서로 다른 자리를 가진다", async () => {
    const { partyMembers } = await import("./world");
    expect(partyMembers(1, 0)).toHaveLength(1);
    const m = partyMembers(5, 3);
    expect(m).toHaveLength(8);
    const keys = new Set(m.map((x) => `${x.side.toFixed(2)}|${x.back.toFixed(2)}`));
    expect(keys.size).toBe(8);
    expect(m.slice(1).every((x) => x.back > 0 && Math.abs(x.side) > 0)).toBe(true);
  });
});

describe("장소 후보의 장면 정보", () => {
  it("모든 후보에 장면용 크기 정보가 있다", async () => {
    const { PLACES } = await import("./places");
    const { STAND_OFF, LANDMARK_HEIGHT } = await import("./world");
    for (const p of PLACES) {
      expect(STAND_OFF[p.id], p.id).toBeGreaterThan(0);
      expect(LANDMARK_HEIGHT[p.id], p.id).toBeGreaterThan(0);
    }
  });
});
