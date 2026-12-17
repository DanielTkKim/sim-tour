export type ModeId = "walk" | "bike" | "bus" | "metro" | "taxi" | "train";

export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** 체류 시간(분) */
  stayMin: number;
  /** 성인 1명 입장료(유로). 어린이는 절반 */
  priceEur: number;
  note: string;
  /** 랜드마크의 실제 높이(m). 1인칭 시선과 이름표 높이에 쓴다 */
  realHeightM: number;
}

// 예시 데이터: 좌표는 실제 위치이고 체류 시간과 요금은 현실적인 범위의 더미 값이다.
export const PLACES: Place[] = [
  { id: "eiffel", name: "에펠탑", lat: 48.8584, lon: 2.2945, stayMin: 120, priceEur: 29, note: "전망대 · 약 2시간", realHeightM: 330 },
  { id: "louvre", name: "루브르 박물관", lat: 48.8606, lon: 2.3376, stayMin: 150, priceEur: 22, note: "미술관 · 약 2.5시간", realHeightM: 25 },
  { id: "orsay", name: "오르세 미술관", lat: 48.86, lon: 2.3266, stayMin: 90, priceEur: 16, note: "미술관 · 약 1.5시간", realHeightM: 30 },
  { id: "notre", name: "노트르담 일대", lat: 48.853, lon: 2.3499, stayMin: 60, priceEur: 0, note: "시테섬 · 약 1시간", realHeightM: 69 },
  { id: "arc", name: "개선문", lat: 48.8738, lon: 2.295, stayMin: 60, priceEur: 16, note: "전망대 · 약 1시간", realHeightM: 50 },
  { id: "opera", name: "오페라 가르니에", lat: 48.8719, lon: 2.3316, stayMin: 60, priceEur: 14, note: "극장 투어 · 약 1시간", realHeightM: 60 },
  { id: "montm", name: "몽마르트르 언덕", lat: 48.8867, lon: 2.3431, stayMin: 90, priceEur: 0, note: "산책 · 약 1.5시간", realHeightM: 83 },
  { id: "defense", name: "라 데팡스", lat: 48.8924, lon: 2.236, stayMin: 90, priceEur: 0, note: "신개선문 · 약 1.5시간", realHeightM: 110 },
  // 여기부터는 기본 선택에 없고 사용자가 추가하는 후보
  { id: "concorde", name: "콩코르드 광장", lat: 48.8656, lon: 2.3212, stayMin: 45, priceEur: 0, note: "오벨리스크 · 약 45분", realHeightM: 23 },
  { id: "pompidou", name: "퐁피두 센터", lat: 48.8606, lon: 2.3522, stayMin: 120, priceEur: 15, note: "현대미술 · 약 2시간", realHeightM: 42 },
  { id: "pantheon", name: "팡테옹", lat: 48.8462, lon: 2.3464, stayMin: 60, priceEur: 13, note: "돔 · 약 1시간", realHeightM: 83 },
  { id: "luxem", name: "뤽상부르 정원", lat: 48.8462, lon: 2.3372, stayMin: 75, priceEur: 0, note: "공원 · 약 1.25시간", realHeightM: 20 },
  { id: "montparn", name: "몽파르나스 타워", lat: 48.8421, lon: 2.322, stayMin: 60, priceEur: 20, note: "전망대 · 약 1시간", realHeightM: 210 },
  { id: "grandpal", name: "그랑 팔레", lat: 48.8661, lon: 2.3125, stayMin: 90, priceEur: 14, note: "전시관 · 약 1.5시간", realHeightM: 45 },
];

/** 처음 선택돼 있는 장소(앞의 8곳). 나머지는 사용자가 추가할 수 있는 후보다 */
export const DEFAULT_PLACE_IDS: readonly string[] = PLACES.slice(0, 8).map((p) => p.id);

export const MODE_IDS: ModeId[] = ["walk", "bike", "bus", "metro", "taxi", "train"];

export interface ModeInfo {
  icon: string;
  name: string;
  /** 평균 속도(m/분) */
  speedMPerMin: number;
  /** 기다리는 시간(분) */
  waitMin: number;
}
export const MODES: Record<ModeId, ModeInfo> = {
  walk: { icon: "🚶", name: "도보", speedMPerMin: 75, waitMin: 0 },
  bike: { icon: "🚲", name: "자전거", speedMPerMin: 220, waitMin: 5 },
  bus: { icon: "🚌", name: "버스", speedMPerMin: 300, waitMin: 8 },
  metro: { icon: "🚇", name: "지하철", speedMPerMin: 480, waitMin: 8 },
  taxi: { icon: "🚕", name: "택시", speedMPerMin: 420, waitMin: 3 },
  train: { icon: "🚆", name: "기차(RER)", speedMPerMin: 900, waitMin: 12 },
};

export function getPlace(id: string): Place {
  const p = PLACES.find((x) => x.id === id);
  if (!p) throw new Error(`unknown place ${id}`);
  return p;
}

// 에펠탑을 원점으로 하는 평면 좌표(m): x는 동쪽, y는 북쪽.
const ORIGIN = { lat: 48.8584, lon: 2.2945 };
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

export function toLocal(lat: number, lon: number): { x: number; y: number } {
  return { x: (lon - ORIGIN.lon) * M_PER_DEG_LON, y: (lat - ORIGIN.lat) * M_PER_DEG_LAT };
}
export function toGeo(x: number, y: number): { lat: number; lon: number } {
  return { lat: ORIGIN.lat + y / M_PER_DEG_LAT, lon: ORIGIN.lon + x / M_PER_DEG_LON };
}
