import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TripApp } from "@/components/trip/trip-app";

afterEach(() => vi.useRealTimers());

describe("TripApp 입력 → 계획 흐름", () => {
  it("입력 화면에서 시작하고 계획 단계 버튼은 비활성입니다", () => {
    render(<TripApp />);
    expect(screen.getByRole("heading", { name: "파리 여행을 입력하세요" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "2 계획" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("장소를 모두 해제하면 사유를 보여 주고 계획을 만들지 않습니다", () => {
    render(<TripApp />);
    for (const box of screen.getAllByRole("checkbox")) {
      if (box.getAttribute("aria-checked") === "true") fireEvent.click(box);
    }
    fireEvent.click(screen.getByRole("button", { name: "계획 만들기" }));
    expect(screen.getAllByText(/장소/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /3D로 재생/ })).toBeNull();
  });

  it("계획 만들기를 누르면 일정과 재생 버튼이 나타납니다", async () => {
    vi.useFakeTimers();
    render(<TripApp />);
    fireEvent.click(screen.getByRole("button", { name: "계획 만들기" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(screen.getByRole("button", { name: /3D로 재생하기/ })).toBeTruthy();
    expect(screen.getByText(/예시 데이터/)).toBeTruthy();
    expect(screen.getByText("Day 1")).toBeTruthy();
  });
});
