import { describe, expect, it } from "vitest";

import { DEFAULT_PLACE_IDS, MODE_IDS, PLACES, getPlace, toGeo, toLocal } from "./places";
import {
  DEFAULT_INPUT,
  buildPlan,
  nightsBetween,
  pickMode,
  validateTripInput,
  type TripInput,
} from "./plan";
import { advance, buildTimeline, playbackSeconds, stateAt } from "./timeline";

const allIds = () => [...DEFAULT_PLACE_IDS];
const input = (over: Partial<TripInput> = {}): TripInput => ({
  ...DEFAULT_INPUT,
  placeIds: allIds(),
  ...over,
});

describe("장소 후보", () => {
  it("후보는 기본 8곳보다 많고, 기본 선택은 후보 안의 8곳이다", () => {
    expect(DEFAULT_PLACE_IDS).toHaveLength(8);
    expect(PLACES.filter((p) => p.city === "paris").length).toBeGreaterThan(8);
    for (const id of DEFAULT_PLACE_IDS) expect(PLACES.some((p) => p.id === id)).toBe(true);
    expect(DEFAULT_INPUT.placeIds).toEqual([...DEFAULT_PLACE_IDS]);
  });

  it("추가한 장소도 선택하면 계획에 들어간다", () => {
    const extra = PLACES.find((p) => !DEFAULT_PLACE_IDS.includes(p.id))!;
    const plan = buildPlan(input({ placeIds: ["eiffel", extra.id] }));
    const names = plan.days.flatMap((d) => d.items.map((i) => i.place.name));
    expect(names).toContain(extra.name);
  });

  it("후보 id는 서로 다르고 파리 안(에펠탑 기준 8km 이내)에 있다", () => {
    const paris = PLACES.filter((p) => p.city === "paris");
    expect(new Set(paris.map((p) => p.id)).size).toBe(paris.length);
    const e = toLocal(getPlace("eiffel").lat, getPlace("eiffel").lon);
    for (const p of paris) {
      const q = toLocal(p.lat, p.lon);
      expect(Math.hypot(q.x - e.x, q.y - e.y)).toBeLessThan(8000);
    }
  });
});

describe("장소 데이터", () => {
  it("에펠탑은 실제 좌표(48.8584, 2.2945)를 가지고 장소는 5곳 이상이다", () => {
    const eiffel = getPlace("eiffel");
    expect(eiffel.lat).toBeCloseTo(48.8584, 3);
    expect(eiffel.lon).toBeCloseTo(2.2945, 3);
    expect(PLACES.length).toBeGreaterThanOrEqual(5);
  });

  it("에펠탑에서 루브르까지 지도상 거리는 약 3.2km이고 동쪽에 있다", () => {
    const a = toLocal(getPlace("eiffel").lat, getPlace("eiffel").lon);
    const b = toLocal(getPlace("louvre").lat, getPlace("louvre").lon);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(3000);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(3400);
    expect(b.x).toBeGreaterThan(a.x);
  });

  it("지도 좌표와 위경도는 서로 되돌릴 수 있다", () => {
    const p = toLocal(48.8738, 2.295);
    const g = toGeo(p.x, p.y);
    expect(g.lat).toBeCloseTo(48.8738, 5);
    expect(g.lon).toBeCloseTo(2.295, 5);
  });
});

describe("입력 검증", () => {
  it("정상 입력은 통과한다", () => {
    expect(validateTripInput(input())).toEqual({ ok: true });
  });

  it("장소를 하나도 고르지 않으면 사유와 함께 막는다", () => {
    const v = validateTripInput(input({ placeIds: [] }));
    expect(v).toEqual({ ok: false, reason: expect.stringContaining("장소") });
  });

  it("귀국일이 출발일보다 늦지 않으면 막는다", () => {
    const v = validateTripInput(input({ endDate: "2026-12-20" }));
    expect(v).toEqual({ ok: false, reason: expect.stringContaining("귀국일") });
  });

  it("8박 이상은 막고 7박까지는 허용한다", () => {
    expect(nightsBetween("2026-12-20", "2026-12-27")).toBe(7);
    expect(validateTripInput(input({ endDate: "2026-12-27" }))).toEqual({ ok: true });
    const v = validateTripInput(input({ endDate: "2026-12-28" }));
    expect(v).toEqual({ ok: false, reason: expect.stringContaining("7박") });
  });

  it("날짜가 비어 있으면 막고, 성인이 0명이어도 막는다", () => {
    expect(validateTripInput(input({ startDate: "" })).ok).toBe(false);
    expect(validateTripInput(input({ adults: 0 }))).toEqual({
      ok: false,
      reason: expect.stringContaining("성인"),
    });
  });
});

describe("이동 수단 고르기", () => {
  it("준비된 장소 쌍은 그 수단을 쓴다", () => {
    expect(pickMode("eiffel", "louvre", 3170)).toBe("bus");
    expect(pickMode("montm", "defense", 7870)).toBe("train");
  });

  it("준비된 쌍이 없으면 거리 구간으로 정한다", () => {
    expect(pickMode("a", "b", 800)).toBe("walk");
    expect(pickMode("a", "b", 1700)).toBe("bike");
    expect(pickMode("a", "b", 2500)).toBe("bus");
    expect(pickMode("a", "b", 3300)).toBe("metro");
    expect(pickMode("a", "b", 3900)).toBe("taxi");
    expect(pickMode("a", "b", 6000)).toBe("train");
  });
});

describe("계획 만들기", () => {
  it("입력한 날짜 수만큼 일자별 계획이 나오고 고른 장소가 모두 들어 있다", () => {
    const plan = buildPlan(input({ endDate: "2026-12-22" }));
    expect(plan.nights).toBe(2);
    expect(plan.days).toHaveLength(3);
    const visited = plan.days.flatMap((d) => d.items.map((i) => i.place.id));
    expect([...visited].sort()).toEqual(allIds().sort());
  });

  it("장소가 날짜보다 적으면 남는 날은 비어 있고 계획은 그래도 날짜 수만큼이다", () => {
    const plan = buildPlan(input({ endDate: "2026-12-23", placeIds: ["eiffel", "louvre"] }));
    expect(plan.days).toHaveLength(4);
    expect(plan.days.filter((d) => d.items.length === 0).length).toBeGreaterThan(0);
    expect(plan.days.flatMap((d) => d.items)).toHaveLength(2);
  });

  it("같은 입력은 같은 계획을 만든다", () => {
    expect(buildPlan(input())).toEqual(buildPlan(input()));
  });

  it("하루는 오전 9시에 시작하고 이동·체류 시각이 이어진다", () => {
    const day = buildPlan(input()).days[0];
    expect(day.items[0].startMin).toBe(9 * 60);
    for (let i = 1; i < day.items.length; i++) {
      const prev = day.items[i - 1];
      const cur = day.items[i];
      expect(cur.move).not.toBeNull();
      expect(cur.move!.startMin).toBe(prev.startMin + prev.stayMin);
      expect(cur.startMin).toBe(cur.move!.startMin + cur.move!.mins);
    }
  });

  it("기본 선택(8곳, 1박 2일)에서 여섯 이동 수단이 모두 나온다", () => {
    const plan = buildPlan(input());
    const modes = new Set(plan.days.flatMap((d) => d.items.map((i) => i.move?.mode)));
    for (const m of MODE_IDS) expect(modes.has(m)).toBe(true);
  });

  it("어린이는 입장료가 절반이고 인원이 늘면 비용 합계가 늘어난다", () => {
    const base = buildPlan(input({ placeIds: ["eiffel"], adults: 1, children: 0 }));
    const withChild = buildPlan(input({ placeIds: ["eiffel"], adults: 1, children: 1 }));
    const twoAdults = buildPlan(input({ placeIds: ["eiffel"], adults: 2, children: 0 }));
    expect(base.days[0].items[0].priceEur).toBe(29);
    expect(withChild.days[0].items[0].priceEur).toBe(29 + 14.5);
    expect(twoAdults.totalEur).toBe(base.totalEur * 2);
  });

  it("이동 요금은 인원에 비례하고 택시는 차량 단위다", () => {
    const solo = buildPlan(input({ adults: 1, children: 0 }));
    const four = buildPlan(input({ adults: 2, children: 2 }));
    const leg = (p: typeof solo, mode: string) =>
      p.days.flatMap((d) => d.items).find((i) => i.move?.mode === mode)!.move!.fareEur;
    expect(leg(four, "bus")).toBeCloseTo(leg(solo, "bus") * 3, 5); // 성인 2 + 어린이 2×0.5
    expect(leg(four, "taxi")).toBeCloseTo(leg(solo, "taxi"), 5); // 4명까지 한 대
    expect(leg(four, "walk")).toBe(0);
  });

  it("총비용은 일자별 비용의 합이다", () => {
    const plan = buildPlan(input());
    expect(plan.totalEur).toBeCloseTo(plan.days.reduce((a, d) => a + d.costEur, 0), 5);
  });
});

describe("재생 타임라인", () => {
  const plan = buildPlan(input());
  const tl = buildTimeline(plan);

  it("구간 순서가 계획과 같고 이동 구간이 계획의 이동과 수단·소요 시간으로 일치한다", () => {
    const stays = tl.segments.filter((s) => s.kind === "stay").map((s) => s.to.id);
    expect(stays).toEqual(plan.days.flatMap((d) => d.items.map((i) => i.place.id)));
    const moves = tl.segments.filter((s) => s.kind === "move");
    const legs = plan.days.flatMap((d) => d.items.flatMap((i) => (i.move ? [i.move] : [])));
    expect(moves.map((m) => [m.mode, m.plannedMin])).toEqual(legs.map((l) => [l.mode, l.mins]));
  });

  it("재생 시간은 이동 4~12초, 체류 3.5초다", () => {
    expect(playbackSeconds("stay", 120)).toBe(3.5);
    expect(playbackSeconds("move", 3)).toBe(4);
    expect(playbackSeconds("move", 10)).toBe(5);
    expect(playbackSeconds("move", 60)).toBe(12);
    expect(tl.totalSec).toBeCloseTo(tl.segments.reduce((a, s) => a + s.playSec, 0), 5);
  });

  it("이동 구간 중간에서 위치는 출발지와 도착지 사이이고 시각은 계획 시각을 따른다", () => {
    const s = tl.segments.find((x) => x.kind === "move")!;
    const st = stateAt(tl, s.t0 + s.playSec / 2);
    expect(st.segment).toBe(s);
    expect(st.fraction).toBeCloseTo(0.5, 5);
    expect(st.clockMin).toBeCloseTo(s.clockMin + s.plannedMin / 2, 5);
    const a = toLocal(s.from.lat, s.from.lon);
    const b = toLocal(s.to.lat, s.to.lon);
    expect(st.x).toBeCloseTo((a.x + b.x) / 2, 3);
    expect(st.y).toBeCloseTo((a.y + b.y) / 2, 3);
  });

  it("체류 구간에서는 그 장소에 머문다", () => {
    const s = tl.segments.find((x) => x.kind === "stay")!;
    const st = stateAt(tl, s.t0 + 1);
    const p = toLocal(s.to.lat, s.to.lon);
    expect([st.x, st.y]).toEqual([p.x, p.y]);
  });

  it("범위를 벗어난 시각은 처음과 끝으로 잘라 낸다", () => {
    expect(stateAt(tl, -5).segment).toBe(tl.segments[0]);
    expect(stateAt(tl, tl.totalSec + 99).segment).toBe(tl.segments.at(-1));
  });

  it("재생은 배속만큼 빨리 진행하고 끝에서 멈춘다", () => {
    expect(advance(tl, 0, 1, 1)).toEqual({ t: 1, ended: false });
    expect(advance(tl, 0, 1, 4)).toEqual({ t: 4, ended: false });
    expect(advance(tl, tl.totalSec - 0.5, 1, 1)).toEqual({ t: tl.totalSec, ended: true });
  });

  it("1인칭 카메라는 체류 시 랜드마크 앞에서 장소를 바라본다 (에펠탑 약 270m 앞)", () => {
    const stay = tl.segments.find((s) => s.kind === "stay" && s.to.id === "eiffel")!;
    const p = toLocal(stay.to.lat, stay.to.lon);
    const v = stay.view.start;
    expect(Math.hypot(v.x - p.x, v.y - p.y)).toBeCloseTo(270, 0);
    const toPlace = Math.atan2(p.x - v.x, p.y - v.y);
    expect(Math.cos(v.yaw - toPlace)).toBeCloseTo(1, 5);
    expect(v.pitch).toBeGreaterThan(0.3); // 330m 탑을 올려다봄
  });

  it("1인칭 이동 카메라는 이전 체류 지점에서 도착 장소 앞까지 가고 진행 방향을 본다", () => {
    const move = tl.segments.find((s) => s.kind === "move")!;
    const i = tl.segments.indexOf(move);
    const prevEnd = tl.segments[i - 1].view.end;
    const nextStart = tl.segments[i + 1].view.start;
    expect([move.view.start.x, move.view.start.y]).toEqual([prevEnd.x, prevEnd.y]);
    expect([move.view.end.x, move.view.end.y]).toEqual([nextStart.x, nextStart.y]);
    const dx = move.view.end.x - move.view.start.x;
    const dy = move.view.end.y - move.view.start.y;
    expect(Math.cos(move.view.start.yaw - Math.atan2(dx, dy))).toBeCloseTo(1, 5);
  });
});

describe("출발지와 인원 입력", () => {
  it("알 수 없는 출발지는 사유와 함께 거부한다", () => {
    const r = validateTripInput(input({ origin: "nowhere" }));
    expect(r.ok).toBe(false);
  });

  it("계획은 입력한 출발지와 인원을 그대로 담는다", () => {
    const plan = buildPlan(input({ origin: "jfk", adults: 3, children: 1 }));
    expect(plan.origin).toBe("jfk");
    expect(plan.adults).toBe(3);
    expect(plan.children).toBe(1);
  });
});
