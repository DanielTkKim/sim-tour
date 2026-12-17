import { getCity } from "./cities";

export interface City { id: string; name: string; lat: number; lon: number; /** 출발지가 어느 도시에 있는지(여행 도시와 같으면 고를 수 없다) */ cityId?: string }

/** 출발지 후보(공항 좌표) */
export const ORIGINS: City[] = [
  { id: "icn", name: "서울(인천)", lat: 37.4602, lon: 126.4407 },
  { id: "hnd", name: "도쿄(하네다)", lat: 35.5494, lon: 139.7798, cityId: "tokyo" },
  { id: "sin", name: "싱가포르", lat: 1.3644, lon: 103.9915 },
  { id: "syd", name: "시드니", lat: -33.9399, lon: 151.1753 },
  { id: "lhr", name: "런던(히드로)", lat: 51.47, lon: -0.4543, cityId: "london" },
  { id: "jfk", name: "뉴욕(JFK)", lat: 40.6413, lon: -73.7781 },
  { id: "lax", name: "로스앤젤레스", lat: 33.9416, lon: -118.4085 },
];
export const DESTINATION: City = { id: "cdg", name: "파리", lat: 49.0097, lon: 2.5479 };

/** 도시에 도착하는 공항 */
export function destinationOf(cityId: string): City {
  const c = getCity(cityId);
  return { id: `to-${c.id}`, name: c.name, lat: c.airport.lat, lon: c.airport.lon };
}
/** 그 도시로 가는 여행에서 고를 수 있는 출발지(같은 도시는 뺀다) */
export const originsFor = (cityId: string): City[] => ORIGINS.filter((o) => o.cityId !== cityId);

const R_KM = 6371;
const CRUISE_KMH = 850;
const OVERHEAD_H = 0.5;
const rad = (d: number) => (d * Math.PI) / 180;

export function getOrigin(id: string): City {
  const c = ORIGINS.find((o) => o.id === id);
  if (!c) throw new Error(`unknown origin ${id}`);
  return c;
}

type V3 = [number, number, number];
const toVec = (c: { lat: number; lon: number }): V3 => {
  const la = rad(c.lat), lo = rad(c.lon);
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
};
const angle = (a: V3, b: V3) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

export function flightKm(from: City, to: City = DESTINATION): number {
  return angle(toVec(from), toVec(to)) * R_KM;
}
export function flightHours(from: City, to: City = DESTINATION): number {
  return flightKm(from, to) / CRUISE_KMH + OVERHEAD_H;
}

/** 두 도시 사이 대원(최단) 경로 위의 점. t는 0(출발)에서 1(도착) */
export function greatCircle(a: City, b: City, t: number): { lat: number; lon: number } {
  const va = toVec(a), vb = toVec(b);
  const w = angle(va, vb);
  const s = Math.sin(w);
  const ka = s < 1e-9 ? 1 - t : Math.sin((1 - t) * w) / s;
  const kb = s < 1e-9 ? t : Math.sin(t * w) / s;
  const v: V3 = [ka * va[0] + kb * vb[0], ka * va[1] + kb * vb[1], ka * va[2] + kb * vb[2]];
  return { lat: (Math.asin(Math.max(-1, Math.min(1, v[1]))) * 180) / Math.PI, lon: (Math.atan2(-v[2], v[0]) * 180) / Math.PI };
}
