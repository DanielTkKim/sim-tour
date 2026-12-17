import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { CITIES } from "./cities";
import { DEFAULT_INPUT, buildPlan, recommendPlaceIds, withDates, type TripInput } from "./plan";
import { PLACES, placesOf, type PlaceCategory } from "./places";
import { heightOf, standOffOf } from "./world";

const input = (city: string, nights: number, placeIds: string[]): TripInput => ({
  ...DEFAULT_INPUT,
  city,
  origin: "icn",
  startDate: "2026-12-10",
  endDate: new Date(Date.parse("2026-12-10T00:00:00Z") + nights * 864e5).toISOString().slice(0, 10),
  placeIds,
});
const count = (city: string, cat: PlaceCategory) => placesOf(city).filter((p) => p.category === cat).length;

describe("장소 종류", () => {
  it("모든 도시에 음식점 5곳 이상, 박물관 5곳 이상, 랜드마크 5곳 이상이 있다", () => {
    for (const c of CITIES) {
      expect(count(c.id, "restaurant"), c.id).toBeGreaterThanOrEqual(5);
      expect(count(c.id, "museum"), c.id).toBeGreaterThanOrEqual(5);
      expect(count(c.id, "landmark"), c.id).toBeGreaterThanOrEqual(5);
    }
  });

  it("모든 장소의 3D 모델 파일이 있고 장면용 크기가 양수다", () => {
    for (const p of PLACES) {
      const file = resolve(process.cwd(), "public/models", `${p.model ?? p.id}.glb`);
      expect(existsSync(file), p.id).toBe(true);
      expect(standOffOf(p), p.id).toBeGreaterThan(0);
      expect(heightOf(p), p.id).toBeGreaterThan(0);
    }
  });
});

describe("일수별 추천 장소", () => {
  it("하루에 4곳씩, 장소가 부족하면 있는 만큼만 추천하고 중복과 다른 도시 장소가 없다", () => {
    for (const c of CITIES) {
      const pool = placesOf(c.id).length;
      for (let days = 1; days <= 8; days++) {
        const ids = recommendPlaceIds(c.id, days);
        expect(ids.length, `${c.id} ${days}일`).toBe(Math.min(pool, days * 4));
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.every((id) => placesOf(c.id).some((p) => p.id === id))).toBe(true);
      }
    }
  });

  it("하루마다 음식점이 1곳 이상 들어간다", () => {
    for (const c of CITIES) {
      const ids = recommendPlaceIds(c.id, 5);
      for (let d = 0; d < 5; d++) {
        const day = ids.slice(d * 4, d * 4 + 4).map((id) => PLACES.find((p) => p.id === id)!);
        expect(day.some((p) => p.category === "restaurant"), `${c.id} day${d + 1}`).toBe(true);
      }
    }
  });

  it("6박 7일을 추천대로 계획하면 7일 모두 일정이 있다", () => {
    for (const c of CITIES) {
      const plan = buildPlan(input(c.id, 6, recommendPlaceIds(c.id, 7)));
      expect(plan.days).toHaveLength(7);
      for (const d of plan.days) expect(d.items.length, `${c.id} day${d.day}`).toBeGreaterThanOrEqual(1);
    }
  });

  it("고른 장소가 일수보다 많으면 날마다 고르게 나눈다(차이 1곳 이하)", () => {
    const ids = recommendPlaceIds("paris", 7);
    const plan = buildPlan(input("paris", 6, ids));
    const sizes = plan.days.map((d) => d.items.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(ids.length);
  });

  it("선택 순서대로 일정에 들어간다", () => {
    const plan = buildPlan(input("paris", 1, ["arc", "eiffel"]));
    expect(plan.days.flatMap((d) => d.items.map((i) => i.place.id))).toEqual(["arc", "eiffel"]);
  });
});

describe("날짜를 바꿀 때 추천 갱신", () => {
  it("추천 그대로면 새 일수에 맞춰 추천 장소가 다시 만들어진다", () => {
    const next = withDates(DEFAULT_INPUT, { endDate: "2026-12-26" });
    expect(next.endDate).toBe("2026-12-26");
    expect(next.placeIds).toEqual(recommendPlaceIds("paris", 7));
  });

  it("사용자가 장소를 바꿨으면 날짜를 바꿔도 장소는 그대로다", () => {
    const edited = { ...DEFAULT_INPUT, placeIds: DEFAULT_INPUT.placeIds.slice(1) };
    expect(withDates(edited, { endDate: "2026-12-26" }).placeIds).toEqual(edited.placeIds);
  });

  it("기간이 올바르지 않으면 장소는 그대로 둔다", () => {
    expect(withDates(DEFAULT_INPUT, { endDate: "" }).placeIds).toEqual(DEFAULT_INPUT.placeIds);
  });
});
