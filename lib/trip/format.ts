export function formatClock(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min}분`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
}

export function formatEur(v: number): string {
  return `€${(Math.round(v * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}`;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
/** "2026-12-20" → "12/20(일)" */
export function formatDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}
