export interface CityInfo {
  id: string;
  name: string;
  /** 평면 좌표의 원점 */
  center: { lat: number; lon: number };
  /** 비행기가 도착하는 공항 */
  airport: { lat: number; lon: number };
  /** 시내를 흐르는 강의 대략적인 흐름(위도, 경도). 단순화한 값이다 */
  river: [number, number][];
  riverName: string;
  /** 실제 지도 모드에서 원점이 되는 타원체 높이(m). 지면이 대략 y=0에 오도록 맞춘다 */
  groundM: number;
  /** 처음 선택돼 있는 장소 */
  defaultPlaceIds: readonly string[];
}

export const CITIES: CityInfo[] = [
  {
    id: "paris", groundM: 79, name: "파리",
    center: { lat: 48.8584, lon: 2.2945 },
    airport: { lat: 49.0097, lon: 2.5479 },
    riverName: "센강",
    river: [[48.870, 2.222], [48.857, 2.255], [48.8625, 2.285], [48.8615, 2.31], [48.8625, 2.335], [48.8575, 2.347], [48.851, 2.362], [48.842, 2.38]],
    defaultPlaceIds: ["eiffel", "louvre", "orsay", "notre", "arc", "opera", "montm", "defense"],
  },
  {
    id: "london", groundM: 57, name: "런던",
    center: { lat: 51.505, lon: -0.11 },
    airport: { lat: 51.47, lon: -0.4543 },
    riverName: "템스강",
    river: [[51.4875, -0.16], [51.4935, -0.135], [51.5, -0.12], [51.5075, -0.115], [51.5085, -0.095], [51.5065, -0.075], [51.5035, -0.05], [51.4985, -0.025]],
    defaultPlaceIds: ["bigben", "london-eye", "buckingham", "stpauls", "towerbridge", "britmuseum"],
  },
  {
    id: "rome", groundM: 63, name: "로마",
    center: { lat: 41.896, lon: 12.48 },
    airport: { lat: 41.8003, lon: 12.2389 },
    riverName: "테베레강",
    river: [[41.925, 12.465], [41.912, 12.462], [41.903, 12.465], [41.8985, 12.472], [41.89, 12.477], [41.88, 12.476], [41.868, 12.47]],
    defaultPlaceIds: ["colosseum", "forum", "trevi", "rpantheon", "stpeter", "spanish"],
  },
  {
    id: "tokyo", groundM: 47, name: "도쿄",
    center: { lat: 35.68, lon: 139.76 },
    airport: { lat: 35.5494, lon: 139.7798 },
    riverName: "스미다강",
    river: [[35.74, 139.81], [35.718, 139.8], [35.7, 139.795], [35.685, 139.79], [35.668, 139.785], [35.655, 139.775]],
    defaultPlaceIds: ["tokyotower", "sensoji", "skytree", "shibuya", "meiji", "imperial"],
  },
];

export function getCity(id: string): CityInfo {
  const c = CITIES.find((x) => x.id === id);
  if (!c) throw new Error(`unknown city ${id}`);
  return c;
}
