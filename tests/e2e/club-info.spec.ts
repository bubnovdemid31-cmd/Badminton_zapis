import { test, expect } from "@playwright/test";
test("confirmed rates, capacities and weekly coaches are visible", async ({
  page,
}) => {
  await page.goto("/#/trainings");
  const rows = page.locator(".club-prices .format-card");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "СК «Молодежный»" })).toContainText(
    /650\s*₽/,
  );
  await expect(rows.filter({ hasText: "СК «Молодежный»" })).toContainText(
    "До 26 человек",
  );
  await expect(rows.filter({ hasText: "Динамо Арена" })).toContainText(
    /750\s*₽/,
  );
  await expect(
    page.getByRole("link", { name: /Одежда и аксессуары/ }),
  ).toHaveCount(0);
  await page.goto("/#/schedule");
  const format = page.getByLabel("Формат", { exact: true });
  await expect(format).toBeVisible();
  await expect(format.locator('option[value="KIDS"]')).toHaveCount(0);
  const calendar = page.getByRole("group", { name: "Дата тренировки" });
  await expect(calendar.getByRole("button")).toHaveCount(7);
  const date = calendar.getByRole("button", { disabled: false }).first();
  await date.click();
  await expect(date).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Все дни" }).click();
  await expect(date).toHaveAttribute("aria-pressed", "false");
  const days = page.locator(".weekly-day");
  await expect(days).toHaveCount(6);
  await expect(days.filter({ hasText: "Четверг" })).toHaveCount(0);
  const monday = days.filter({ hasText: "Понедельник" });
  await expect(monday.locator(".weekly-trainer")).toHaveText([
    "Полина",
    "Дарья",
  ]);
  await expect(monday).toContainText("20:00–21:30");
  const saturday = days.filter({ hasText: "Суббота" });
  await expect(saturday.locator(".weekly-trainer")).toHaveText([
    "Полина",
    "Полина",
  ]);
  await expect(saturday).toContainText("Б3");
  await expect(page.locator("body")).toHaveJSProperty(
    "scrollWidth",
    await page.locator("body").evaluate((el) => el.clientWidth),
  );
});

test("coach names, biographies and links fit without overlapping", async ({
  page,
}) => {
  await page.goto("/#/coaches");
  const coaches = page.locator(".coach");
  await expect(coaches).toHaveCount(4);
  await expect(coaches.getByRole("heading")).toHaveText([
    "Дарья",
    "Полина",
    "Георгий",
    "Полина",
  ]);
  const portraits = coaches.locator("img");
  await expect(portraits).toHaveCount(4);
  for (const [index, path] of [
    "/trainers/darya.webp",
    "/trainers/polina-t.webp",
    "/trainers/georgiy.webp",
    "/trainers/polina-d.webp",
  ].entries()) {
    const portrait = portraits.nth(index);
    await expect(portrait).toHaveAttribute("src", path);
    await portrait.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        portrait.evaluate((element: HTMLImageElement) => element.naturalWidth),
      )
      .toBeGreaterThan(0);
  }
  for (const width of [320, 390, 600, 800, 825, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const coach of await coaches.all()) {
      const name = await coach.getByRole("heading").boundingBox();
      const bio = await coach.locator("p").boundingBox();
      const links = coach.locator(".coach-links");
      const contacts = await links.boundingBox();
      const photo = await coach.locator(".coach-portrait").boundingBox();
      expect(name && bio && contacts && photo).toBeTruthy();
      if (!name || !bio || !contacts || !photo) continue;
      expect(name.y + name.height).toBeLessThanOrEqual(bio.y);
      expect(photo.x + photo.width).toBeLessThanOrEqual(name.x);
      expect(photo.y + photo.height).toBeLessThanOrEqual(contacts.y);
      if (width <= 600) {
        expect(photo.y + photo.height).toBeLessThanOrEqual(bio.y);
        expect(bio.y + bio.height).toBeLessThanOrEqual(contacts.y);
      } else {
        expect(contacts.x + contacts.width).toBeLessThanOrEqual(bio.x);
      }
      await expect(links.getByRole("link")).toHaveCount(2);
      await expect(
        coach.getByRole("link", { name: "Тренировки тренера" }),
      ).toHaveAttribute("href", /^#\/schedule\?trainer=/);
    }
    expect(
      await page
        .locator("body")
        .evaluate((body) => body.scrollWidth - body.clientWidth),
    ).toBe(0);
  }
  await page.goto("/#/contacts");
  const administrator = page.locator(".contact-card");
  await expect(
    administrator.getByText("Полина", { exact: true }),
  ).toBeVisible();
  await expect(
    administrator.getByRole("link", { name: "+7 966 285 46 08" }),
  ).toHaveAttribute("href", "tel:+79662854608");
});
