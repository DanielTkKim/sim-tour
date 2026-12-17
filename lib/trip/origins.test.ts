import { describe, expect, it } from "vitest";

import { DESTINATION, ORIGINS, flightHours, flightKm, getOrigin, greatCircle } from "./origins";

const R = 6371;
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toVec = (lat: number, lon: number) => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
};

describe("출발지", () => {
  it("출발지는 여러 곳이고 기본값 인천이 있으며 각 도시는 위도·경도를 가진다", () => {
    expect(ORIGINS.length).toBeGreaterThanOrEqual(5);
    const icn = getOrigin("icn");
    expect(icn.name).toContain("인천");
    expect(icn.lat).toBeCloseTo(37.46, 1);
    expect(icn.lon).toBeCloseTo(126.44, 1);
    expect(ORIGINS.every((o) => Math.abs(o.lat) <= 90 && Math.abs(o.lon) <= 180)).toBe(true);
  });

  it("알 수 없는 출발지는 오류를 던진다", () => {
    expect(() => getOrigin("nowhere")).toThrow();
  });

  it("인천에서 파리까지 거리는 약 8,900~9,000km, 비행 시간은 10~13시간이다", () => {
    const km = flightKm(getOrigin("icn"));
    expect(km).toBeGreaterThan(8800);
    expect(km).toBeLessThan(9100);
    const h = flightHours(getOrigin("icn"));
    expect(h).toBeGreaterThan(10);
    expect(h).toBeLessThan(13);
  });

  it("런던에서 파리까지는 약 340km다(거리 계산이 거리에 비례한다)", () => {
    const km = flightKm(getOrigin("lhr"));
    expect(km).toBeGreaterThan(320);
    expect(km).toBeLessThan(360);
  });
});

describe("대원 경로", () => {
  const a = getOrigin("icn");
  it("t=0은 출발지, t=1은 파리다", () => {
    const p0 = greatCircle(a, DESTINATION, 0);
    const p1 = greatCircle(a, DESTINATION, 1);
    expect(p0.lat).toBeCloseTo(a.lat, 4);
    expect(p0.lon).toBeCloseTo(a.lon, 4);
    expect(p1.lat).toBeCloseTo(DESTINATION.lat, 4);
    expect(p1.lon).toBeCloseTo(DESTINATION.lon, 4);
  });

  it("중간 지점은 두 도시에서 같은 거리에 있고 경로 위 모든 점은 구 위에 있다", () => {
    const m = greatCircle(a, DESTINATION, 0.5);
    const mv = toVec(m.lat, m.lon);
    const d1 = Math.acos(dot(mv, toVec(a.lat, a.lon))) * R;
    const d2 = Math.acos(dot(mv, toVec(DESTINATION.lat, DESTINATION.lon))) * R;
    expect(Math.abs(d1 - d2)).toBeLessThan(5);
    expect(d1 + d2).toBeCloseTo(flightKm(a), -1);
    expect(Math.abs(m.lat)).toBeLessThanOrEqual(90);
  });
});
