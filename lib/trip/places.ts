import { getCity } from "./cities";

export type ModeId = "walk" | "bike" | "bus" | "metro" | "taxi" | "train";

export interface Place {
  id: string;
  /** 도시 id (cities.ts) */
  city: string;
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
  { id: "eiffel", city: "paris", name: "에펠탑", lat: 48.8584, lon: 2.2945, stayMin: 120, priceEur: 29, note: "전망대 · 약 2시간", realHeightM: 330 },
  { id: "louvre", city: "paris", name: "루브르 박물관", lat: 48.8606, lon: 2.3376, stayMin: 150, priceEur: 22, note: "미술관 · 약 2.5시간", realHeightM: 25 },
  { id: "orsay", city: "paris", name: "오르세 미술관", lat: 48.86, lon: 2.3266, stayMin: 90, priceEur: 16, note: "미술관 · 약 1.5시간", realHeightM: 30 },
  { id: "notre", city: "paris", name: "노트르담 일대", lat: 48.853, lon: 2.3499, stayMin: 60, priceEur: 0, note: "시테섬 · 약 1시간", realHeightM: 69 },
  { id: "arc", city: "paris", name: "개선문", lat: 48.8738, lon: 2.295, stayMin: 60, priceEur: 16, note: "전망대 · 약 1시간", realHeightM: 50 },
  { id: "opera", city: "paris", name: "오페라 가르니에", lat: 48.8719, lon: 2.3316, stayMin: 60, priceEur: 14, note: "극장 투어 · 약 1시간", realHeightM: 60 },
  { id: "montm", city: "paris", name: "몽마르트르 언덕", lat: 48.8867, lon: 2.3431, stayMin: 90, priceEur: 0, note: "산책 · 약 1.5시간", realHeightM: 83 },
  { id: "defense", city: "paris", name: "라 데팡스", lat: 48.8924, lon: 2.236, stayMin: 90, priceEur: 0, note: "신개선문 · 약 1.5시간", realHeightM: 110 },
  // 여기부터는 기본 선택에 없고 사용자가 추가하는 후보
  { id: "concorde", city: "paris", name: "콩코르드 광장", lat: 48.8656, lon: 2.3212, stayMin: 45, priceEur: 0, note: "오벨리스크 · 약 45분", realHeightM: 23 },
  { id: "pompidou", city: "paris", name: "퐁피두 센터", lat: 48.8606, lon: 2.3522, stayMin: 120, priceEur: 15, note: "현대미술 · 약 2시간", realHeightM: 42 },
  { id: "pantheon", city: "paris", name: "팡테옹", lat: 48.8462, lon: 2.3464, stayMin: 60, priceEur: 13, note: "돔 · 약 1시간", realHeightM: 83 },
  { id: "luxem", city: "paris", name: "뤽상부르 정원", lat: 48.8462, lon: 2.3372, stayMin: 75, priceEur: 0, note: "공원 · 약 1.25시간", realHeightM: 20 },
  { id: "montparn", city: "paris", name: "몽파르나스 타워", lat: 48.8421, lon: 2.322, stayMin: 60, priceEur: 20, note: "전망대 · 약 1시간", realHeightM: 210 },
  { id: "grandpal", city: "paris", name: "그랑 팔레", lat: 48.8661, lon: 2.3125, stayMin: 90, priceEur: 14, note: "전시관 · 약 1.5시간", realHeightM: 45 },
  // 런던
  { id: "bigben", city: "london", name: "빅벤", lat: 51.5007, lon: -0.1246, stayMin: 45, priceEur: 0, note: "시계탑 · 약 45분", realHeightM: 96 },
  { id: "london-eye", city: "london", name: "런던 아이", lat: 51.5033, lon: -0.1195, stayMin: 60, priceEur: 32, note: "대관람차 · 약 1시간", realHeightM: 135 },
  { id: "buckingham", city: "london", name: "버킹엄 궁전", lat: 51.5014, lon: -0.1419, stayMin: 60, priceEur: 0, note: "근위병 교대 · 약 1시간", realHeightM: 25 },
  { id: "stpauls", city: "london", name: "세인트 폴 대성당", lat: 51.5138, lon: -0.0984, stayMin: 75, priceEur: 24, note: "돔 · 약 1.25시간", realHeightM: 111 },
  { id: "towerbridge", city: "london", name: "타워 브리지", lat: 51.5055, lon: -0.0754, stayMin: 60, priceEur: 12, note: "다리 전시 · 약 1시간", realHeightM: 65 },
  { id: "britmuseum", city: "london", name: "대영박물관", lat: 51.5194, lon: -0.127, stayMin: 150, priceEur: 0, note: "박물관 · 약 2.5시간", realHeightM: 25 },
  // 로마
  { id: "colosseum", city: "rome", name: "콜로세움", lat: 41.8902, lon: 12.4922, stayMin: 120, priceEur: 18, note: "고대 원형경기장 · 약 2시간", realHeightM: 48 },
  { id: "forum", city: "rome", name: "포로 로마노", lat: 41.8925, lon: 12.4853, stayMin: 90, priceEur: 16, note: "고대 유적 · 약 1.5시간", realHeightM: 20 },
  { id: "trevi", city: "rome", name: "트레비 분수", lat: 41.9009, lon: 12.4833, stayMin: 40, priceEur: 0, note: "분수 · 약 40분", realHeightM: 26 },
  { id: "rpantheon", city: "rome", name: "판테온", lat: 41.8986, lon: 12.4769, stayMin: 45, priceEur: 5, note: "신전 · 약 45분", realHeightM: 43 },
  { id: "stpeter", city: "rome", name: "성 베드로 대성당", lat: 41.9022, lon: 12.4539, stayMin: 120, priceEur: 0, note: "바티칸 · 약 2시간", realHeightM: 136 },
  { id: "spanish", city: "rome", name: "스페인 계단", lat: 41.906, lon: 12.4828, stayMin: 40, priceEur: 0, note: "계단 광장 · 약 40분", realHeightM: 30 },
  // 도쿄
  { id: "tokyotower", city: "tokyo", name: "도쿄 타워", lat: 35.6586, lon: 139.7454, stayMin: 75, priceEur: 10, note: "전망대 · 약 1.25시간", realHeightM: 333 },
  { id: "sensoji", city: "tokyo", name: "센소지", lat: 35.7148, lon: 139.7967, stayMin: 90, priceEur: 0, note: "사찰 · 약 1.5시간", realHeightM: 30 },
  { id: "skytree", city: "tokyo", name: "도쿄 스카이트리", lat: 35.7101, lon: 139.8107, stayMin: 90, priceEur: 17, note: "전망대 · 약 1.5시간", realHeightM: 634 },
  { id: "shibuya", city: "tokyo", name: "시부야 스크램블", lat: 35.6595, lon: 139.7005, stayMin: 60, priceEur: 0, note: "교차로 · 약 1시간", realHeightM: 40 },
  { id: "meiji", city: "tokyo", name: "메이지 신궁", lat: 35.6764, lon: 139.6993, stayMin: 75, priceEur: 0, note: "신사 · 약 1.25시간", realHeightM: 12 },
  { id: "imperial", city: "tokyo", name: "고쿄 히가시교엔", lat: 35.6852, lon: 139.7528, stayMin: 60, priceEur: 0, note: "황거 정원 · 약 1시간", realHeightM: 20 },
];

/** 파리에서 처음 선택돼 있는 장소(앞의 8곳). 나머지는 사용자가 추가할 수 있는 후보다 */
export const DEFAULT_PLACE_IDS: readonly string[] = getCity("paris").defaultPlaceIds;

export const placesOf = (cityId: string): Place[] => PLACES.filter((p) => p.city === cityId);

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
  train: { icon: "🚆", name: "광역철도", speedMPerMin: 900, waitMin: 12 },
};

export function getPlace(id: string): Place {
  const p = PLACES.find((x) => x.id === id);
  if (!p) throw new Error(`unknown place ${id}`);
  return p;
}

// 도시 중심(파리는 에펠탑)을 원점으로 하는 평면 좌표(m): x는 동쪽, y는 북쪽.
type Geo = { lat: number; lon: number };
const PARIS_CENTER: Geo = getCity("paris").center;
const M_PER_DEG_LAT = 110574;
const mPerDegLon = (c: Geo) => 111320 * Math.cos((c.lat * Math.PI) / 180);

export function toLocal(lat: number, lon: number, center: Geo = PARIS_CENTER): { x: number; y: number } {
  return { x: (lon - center.lon) * mPerDegLon(center), y: (lat - center.lat) * M_PER_DEG_LAT };
}
export function toGeo(x: number, y: number, center: Geo = PARIS_CENTER): { lat: number; lon: number } {
  return { lat: center.lat + y / M_PER_DEG_LAT, lon: center.lon + x / mPerDegLon(center) };
}
/** 장소가 속한 도시 기준의 평면 좌표 */
export const toLocalOf = (p: Pick<Place, "lat" | "lon" | "city">) => toLocal(p.lat, p.lon, getCity(p.city).center);
