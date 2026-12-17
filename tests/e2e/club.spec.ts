import { test, expect } from "@playwright/test";
test("register, book, reload persistence, cancel; responsive public pages", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Бадминтон во Владивостоке" }),
  ).toBeVisible();
  await expect(page.locator("body")).toHaveJSProperty(
    "scrollWidth",
    await page.locator("body").evaluate((el) => el.clientWidth),
  );
  for (const [label, level] of [
    ["Новичкам", "Б3"],
    ["Опытным", "Б1,Б2"],
  ]) {
    const sessions = page.waitForResponse(
      (response) =>
        new URL(response.url()).searchParams.get("playerLevel") === level,
    );
    await page.getByRole("link", { name: label }).click();
    await expect(page.getByLabel("Уровень", { exact: true })).toHaveValue(
      level,
    );
    expect((await sessions).ok()).toBe(true);
    await page.goto("/");
  }
  await page.getByRole("link", { name: "Записаться на тренировку" }).click();
  await expect(
    page.getByRole("heading", { name: "Расписание тренировок" }),
  ).toBeVisible();
  await page.getByLabel("Формат", { exact: true }).selectOption("GROUP");
  await page.getByRole("button", { name: "Записаться ↗" }).first().click();
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
  await page
    .getByRole("link", { name: "Зарегистрироваться", exact: true })
    .click();
  await page.getByLabel("Ваше имя").fill("Тестовый игрок");
  const phone = "+7 999 123 45 67";
  const registrationPhone = page.getByLabel("Телефон", { exact: true });
  await expect(registrationPhone).toHaveJSProperty("required", true);
  await registrationPhone.fill(phone);
  await page
    .getByLabel("Email", { exact: true })
    .fill(`e2e-${info.project.name}-${Date.now()}@example.test`);
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("testing-strong-password");
  await page
    .getByRole("button", { name: "Зарегистрироваться", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Подтверждение записи" });
  await expect(dialog).toBeVisible();
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: 330 });
  const bounds = await dialog.boundingBox();
  expect(bounds).toBeTruthy();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(330);
  await dialog
    .getByRole("button", { name: "Подтвердить запись", exact: true })
    .click();
  await page.setViewportSize(viewport);
  await expect(page.locator(".booking-row")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".booking-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Профиль", exact: true }).click();
  const profilePhone = page.getByLabel("Телефон", { exact: true });
  await expect(profilePhone).toHaveValue(phone);
  await profilePhone.fill("+7 999 123 45 68");
  await page
    .getByRole("button", { name: "Сохранить", exact: true })
    .first()
    .click();
  await expect(page.getByText("Сохранено успешно")).toBeVisible();
  await page
    .getByRole("button", { name: "Предстоящие тренировки", exact: true })
    .click();
  page.on("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Отменить запись", exact: true })
    .click();
  await expect(page.locator(".booking-row")).toHaveCount(0);
  await page.getByRole("button", { name: "История", exact: true }).click();
  await expect(
    page.getByText("Отменено клиентом", { exact: true }),
  ).toBeVisible();
  await page.goto("/#/admin");
  await expect(
    page.getByText("Доступ к панели есть только у администратора."),
  ).toBeVisible();
  await page.goto("/#/contacts");
  await expect(
    page.getByRole("heading", { name: "Контакты клуба" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page.goto("/");
  await page.screenshot({
    path: `test-results/home-${info.project.name}.png`,
    fullPage: true,
  });
});
