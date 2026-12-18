import { test, expect } from "@playwright/test";
test("protect a connection", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Start demo").click();
  await expect(page.getByText(/Low risk ·/).first()).toBeVisible();
  await button("What if?").click();
  await page.getByRole("slider").first().fill("60");
  await expect(page.getByText(/Critical risk ·/).first()).toBeVisible();
  await button("Close preview").click();
  await expect(page.getByText(/Low risk ·/).first()).toBeVisible();
  await page.getByLabel("Demo event").selectOption("Dense fog");
  await expect(page.getByText(/Critical risk ·/).first()).toBeVisible();
  await page.screenshot({ path: "../../docs/monitor.png", fullPage: true });
  await button("Switch monitoring").first().click();
  await expect(page.getByText("Monitoring switched").first()).toBeVisible();
  await page.getByRole("link", { name: "Notifications", exact: true }).click();
  await expect(
    page.getByText("Critical connection risk").first(),
  ).toBeVisible();
  await button("Mark all read").click();
  await expect(button("Mark all read")).toBeDisabled();
  await page.goto("/plan");
  await button("Monitor journey").first().click();
  await expect(page.getByText("Journey timeline")).toBeVisible();
  expect(errors).toEqual([]);
});
test("responsive screens and keyboard", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/");
  await page.getByRole("textbox", { name: "From" }).fill("NDLS");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Start demo" }).click();
  await page.getByText("Journey timeline").waitFor();
  const monitor = new URL(page.url()).pathname;
  for (const width of [1440, 1920, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
    for (const path of [
      "/",
      "/plan",
      "/journeys",
      monitor,
      "/train/10101",
      "/weather",
      "/disruptions",
      "/notifications",
      "/settings",
      "/login",
      "/register",
    ]) {
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      if (path === "/plan")
        await page.getByText("Monitor journey").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        )
      )
        failures.push(path + " " + width);
      if (path === "/" && [1440, 390].includes(width))
        await page.screenshot({
          path: "../../docs/home-" + width + ".png",
          fullPage: true,
        });
    }
  }
  await page.getByRole("button", { name: "Navigation", exact: true }).click();
  await page.getByText("Weather", { exact: true }).click();
  await expect(page.getByText("Weather radar")).toBeVisible();
  await page.getByLabel("Toggle theme").click();
  await page.screenshot({ path: "test-results/weather.png", fullPage: true });
  expect(failures).toEqual([]);
});
