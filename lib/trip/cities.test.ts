import { describe, expect, it } from "vitest";

import { CITIES, getCity } from "./cities";
import { destinationOf, flightKm, getOrigin, originsFor } from "./origins";
import { DEFAULT_INPUT, buildPlan, validateTripInput, type TripInput } from "./plan";
import { PLACES, placesOf, toLocal } from "./places";
import { LANDMARK_HEIGHT, STAND_OFF } from "./world";

const input = (city: string, over: Partial<TripInput> = {}): TripInput => ({
  ...DEFAULT_INPUT,
  city,
  origin: "icn",
  placeIds: [...getCity(city).defaultPlaceIds],
  ...over,
});

describe("도시", () => {
  it("파리, 런던, 로마, 도쿄 4개 도시가 있다", () => {
    expect(CITIES.map((c) => c.id)).toEqual(["paris", "london", "rome", "tokyo"]);
  });

  it("각 도시는 장소 5곳 이상을 가지고, 기본 선택은 그 도시 장소이며, 장소는 중심에서 15km 안에 있다", () => {
    for (const c of CITIES) {
      const list = placesOf(c.id);
      expect(list.length, c.id).toBeGreaterThanOrEqual(5);
      for (const id of c.defaultPlaceIds) expect(list.some((p) => p.id === id), `${c.id}:${id}`).toBe(true);
      for (const p of list) {
        const q = toLocal(p.lat, p.lon, c.center);
        expect(Math.hypot(q.x, q.y), p.id).toBeLessThan(15000);
      }
    }
  });

  it("모든 도시에 기본 선택 외에 추가할 수 있는 후보가 4곳 이상 있다", () => {
    for (const c of CITIES) {
      const extra = placesOf(c.id).filter((p) => !c.defaultPlaceIds.includes(p.id));
      expect(extra.length, c.id).toBeGreaterThanOrEqual(4);
    }
  });

  it("장소 id는 도시를 가로질러 겹치지 않고 모두 장면용 크기 정보가 있다", () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    for (const p of PLACES) {
      expect(STAND_OFF[p.id], p.id).toBeGreaterThan(0);
      expect(LANDMARK_HEIGHT[p.id], p.id).toBeGreaterThan(0);
    }
  });

  it("런던 계획에는 런던 장소만 들어가고 계획에 도시가 기록된다", () => {
    const plan = buildPlan(input("london"));
    expect(plan.city).toBe("london");
    const ids = plan.days.flatMap((d) => d.items.map((i) => i.place.id));
    expect(ids.sort()).toEqual([...getCity("london").defaultPlaceIds].sort());
    expect(plan.days.flatMap((d) => d.items).every((i) => i.place.city === "london")).toBe(true);
  });

  it("다른 도시의 장소를 고르면 계획을 만들 수 없다", () => {
    const v = validateTripInput(input("rome", { placeIds: ["eiffel"] }));
    expect(v.ok).toBe(false);
  });

  it("도착 도시와 같은 출발지는 고를 수 없고 목록에서도 빠진다", () => {
    expect(validateTripInput(input("tokyo", { origin: "hnd" })).ok).toBe(false);
    expect(originsFor("tokyo").some((o) => o.id === "hnd")).toBe(false);
    expect(originsFor("london").some((o) => o.id === "lhr")).toBe(false);
    expect(originsFor("paris").some((o) => o.id === "hnd")).toBe(true);
  });

  it("인천에서 도쿄는 약 1,200km, 런던은 약 8,900km다", () => {
    const icn = getOrigin("icn");
    expect(flightKm(icn, destinationOf("tokyo"))).toBeGreaterThan(1100);
    expect(flightKm(icn, destinationOf("tokyo"))).toBeLessThan(1400);
    expect(flightKm(icn, destinationOf("london"))).toBeGreaterThan(8500);
    expect(flightKm(icn, destinationOf("london"))).toBeLessThan(9300);
  });
});
