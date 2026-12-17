import { expect, it } from "vitest";

import { formatClock, formatDate, formatDuration, formatEur } from "./format";

it("시각은 24시간제 두 자리로 보여 준다", () => {
  expect(formatClock(9 * 60)).toBe("09:00");
  expect(formatClock(13 * 60 + 5.4)).toBe("13:05");
});

it("소요 시간은 60분 미만은 분, 이상은 시간과 분으로 보여 준다", () => {
  expect(formatDuration(19)).toBe("19분");
  expect(formatDuration(120)).toBe("2시간");
  expect(formatDuration(150)).toBe("2시간 30분");
});

it("금액은 유로 기호와 소수 둘째 자리까지 보여 준다", () => {
  expect(formatEur(29)).toBe("€29");
  expect(formatEur(6.4499)).toBe("€6.45");
});

it("날짜는 월/일과 요일로 보여 준다", () => {
  expect(formatDate("2026-12-20")).toBe("12/20(일)");
});
