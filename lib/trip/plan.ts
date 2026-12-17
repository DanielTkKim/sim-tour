import { CITIES, getCity } from "./cities";
import { originsFor } from "./origins";
import { MODES, placesOf, toLocalOf, type PlaceCategory, type ModeId, type Place } from "./places";

export interface TripInput {
  startDate: string;
  endDate: string;
  adults: number;
  children: number;
  placeIds: string[];
  /** 여행 도시 id (cities.ts) */
  city: string;
  /** 출발 도시 id (origins.ts) */
  origin: string;
}
export type Validation = { ok: true } | { ok: false; reason: string };

export interface Leg {
  mode: ModeId;
  mins: number;
  fareEur: number;
  from: Place;
  to: Place;
  startMin: number;
  distM: number;
}
export interface PlanItem {
  place: Place;
  startMin: number;
  stayMin: number;
  priceEur: number;
  move: Leg | null;
}
export interface PlanDay {
  day: number;
  date: string;
  items: PlanItem[];
  endMin: number;
  costEur: number;
}
export interface TripPlan {
  city: string;
  origin: string;
  adults: number;
  children: number;
  nights: number;
  days: PlanDay[];
  totalEur: number;
}

const CITY_IDS = CITIES.map((c) => c.id);

export const MAX_NIGHTS = 7;
export const MAX_PARTY = 8;
const CHILD_RATE = 0.5;
const DAY_START_MIN = 9 * 60;

const PER_DAY = 4;
const DAY_SLOTS: PlaceCategory[] = ["landmark", "museum", "restaurant", "landmark"];

/** 일수에 맞춘 추천 장소: 하루 4곳(랜드마크, 박물관, 점심 음식점, 랜드마크), 장소가 모자라면 있는 만큼 */
export function recommendPlaceIds(cityId: string, dayCount: number): string[] {
  const city = getCity(cityId);
  const rank = (id: string) => { const i = city.defaultPlaceIds.indexOf(id); return i < 0 ? 999 : i; };
  const pools = new Map<PlaceCategory, string[]>();
  for (const cat of ["landmark", "museum", "restaurant"] as PlaceCategory[]) {
    pools.set(cat, placesOf(cityId).filter((p) => p.category === cat).map((p) => p.id).sort((a, b) => rank(a) - rank(b)));
  }
  const total = Math.min(placesOf(cityId).length, Math.max(1, dayCount) * PER_DAY);
  const out: string[] = [];
  for (let d = 0; d < dayCount && out.length < total; d++) {
    for (const slot of DAY_SLOTS) {
      if (out.length >= total) break;
      const order: PlaceCategory[] = [slot, "landmark", "museum", "restaurant"];
      const cat = order.find((c) => pools.get(c)!.length > 0);
      if (cat) out.push(pools.get(cat)!.shift()!);
    }
  }
  return out;
}

export const DEFAULT_INPUT: TripInput = {
  startDate: "2026-12-20",
  endDate: "2026-12-21",
  adults: 2,
  children: 2,
  placeIds: recommendPlaceIds("paris", 2),
  city: "paris",
  origin: "icn",
};

const parseDay = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN);

export function nightsBetween(start: string, end: string): number {
  return Math.round((parseDay(end) - parseDay(start)) / 864e5);
}

export function validateTripInput(input: TripInput): Validation {
  const n = nightsBetween(input.startDate, input.endDate);
  if (Number.isNaN(n)) return { ok: false, reason: "출발일과 귀국일을 모두 입력해 주세요." };
  if (n < 1) return { ok: false, reason: "귀국일은 출발일보다 늦어야 합니다." };
  if (n > MAX_NIGHTS) return { ok: false, reason: `여행 기간은 최대 ${MAX_NIGHTS}박까지 지원합니다.` };
  if (input.adults < 1) return { ok: false, reason: "성인은 1명 이상이어야 합니다." };
  if (input.adults + input.children > MAX_PARTY) return { ok: false, reason: `총 인원은 ${MAX_PARTY}명까지입니다.` };
  if (!CITY_IDS.includes(input.city)) return { ok: false, reason: "도시를 목록에서 골라 주세요." };
  if (!originsFor(input.city).some((o) => o.id === input.origin)) return { ok: false, reason: "출발지를 목록에서 골라 주세요." };
  const known = placesOf(input.city).map((p) => p.id);
  if (input.placeIds.some((id) => !known.includes(id))) return { ok: false, reason: "선택한 도시에 없는 장소가 있습니다." };
  if (input.placeIds.length < 1) return { ok: false, reason: "방문할 장소를 1곳 이상 골라 주세요." };
  return { ok: true };
}

// 준비된 장소 쌍(예시 데이터)이 있으면 그 수단을, 없으면 거리 구간으로 정한다.
const PAIR_MODE: Record<string, ModeId> = {
  "eiffel>louvre": "bus",
  "louvre>orsay": "walk",
  "orsay>notre": "bike",
  "arc>opera": "metro",
  "opera>montm": "taxi",
  "montm>defense": "train",
};

export function pickMode(fromId: string, toId: string, distM: number): ModeId {
  const prepared = PAIR_MODE[`${fromId}>${toId}`];
  if (prepared) return prepared;
  if (distM < 1300) return "walk";
  if (distM < 2000) return "bike";
  if (distM < 3000) return "bus";
  if (distM < 3600) return "metro";
  if (distM < 4400) return "taxi";
  return "train";
}

function fareEur(mode: ModeId, adults: number, children: number, km: number): number {
  const riders = adults + CHILD_RATE * children;
  switch (mode) {
    case "walk": return 0;
    case "bike": return 1.9 * riders;
    case "bus":
    case "metro": return 2.15 * riders;
    case "train": return 4.5 * riders;
    case "taxi": return Math.ceil((adults + children) / 4) * (7 + 2.1 * km);
  }
}

const addDays = (date: string, days: number) =>
  new Date(parseDay(date) + days * 864e5).toISOString().slice(0, 10);

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** 날짜를 바꾼다. 장소가 아직 추천 그대로이면 새 일수에 맞춰 추천을 다시 만든다 */
export function withDates(input: TripInput, patch: Partial<Pick<TripInput, "startDate" | "endDate">>): TripInput {
  const next = { ...input, ...patch };
  const before = nightsBetween(input.startDate, input.endDate);
  const after = nightsBetween(next.startDate, next.endDate);
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_NIGHTS;
  if (valid(before) && valid(after) && before !== after && sameSet(input.placeIds, recommendPlaceIds(input.city, before + 1))) {
    next.placeIds = recommendPlaceIds(input.city, after + 1);
  }
  return next;
}

export function buildPlan(input: TripInput): TripPlan {
  const nights = nightsBetween(input.startDate, input.endDate);
  const dayCount = nights + 1;
  const cityPlaces = placesOf(input.city);
  // 고른 순서대로 일정에 넣고, 날마다 고르게 나눈다(앞쪽 날이 1곳씩 더 가질 수 있다)
  const chosen = [...new Set(input.placeIds)].map((id) => cityPlaces.find((p) => p.id === id)).filter((p): p is Place => !!p);
  const base = Math.floor(chosen.length / dayCount);
  const extra = chosen.length % dayCount;

  const days: PlanDay[] = [];
  for (let d = 0; d < dayCount; d++) {
    const items: PlanItem[] = [];
    let clock = DAY_START_MIN;
    let cost = 0;
    let prev: Place | null = null;
    const from = d * base + Math.min(d, extra);
    const to = from + base + (d < extra ? 1 : 0);
    for (const place of chosen.slice(from, to)) {
      let move: Leg | null = null;
      if (prev) {
        const a = toLocalOf(prev);
        const b = toLocalOf(place);
        const distM = Math.hypot(b.x - a.x, b.y - a.y);
        const mode = pickMode(prev.id, place.id, distM);
        const info = MODES[mode];
        const mins = Math.round(info.waitMin + distM / info.speedMPerMin);
        const fare = fareEur(mode, input.adults, input.children, distM / 1000);
        move = { mode, mins, fareEur: fare, from: prev, to: place, startMin: clock, distM };
        clock += mins;
        cost += fare;
      }
      const price = place.priceEur * (input.adults + CHILD_RATE * input.children);
      items.push({ place, startMin: clock, stayMin: place.stayMin, priceEur: price, move });
      clock += place.stayMin;
      cost += price;
      prev = place;
    }
    days.push({ day: d + 1, date: addDays(input.startDate, d), items, endMin: clock, costEur: cost });
  }
  return { city: input.city, origin: input.origin, adults: input.adults, children: input.children, nights, days, totalEur: days.reduce((a, d) => a + d.costEur, 0) };
}
