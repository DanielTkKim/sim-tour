import { expect, test } from "@playwright/test";

test("홈 화면에서 여행을 입력하고 계획을 만들 수 있다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Sim Tour");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("파리 여행을 입력하세요");

  await page.getByRole("button", { name: "계획 만들기" }).click();
  await expect(page.getByRole("button", { name: /3D로 재생하기/ })).toBeVisible();
});
