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
  await page.getByRole("link", { name: /unread notifications/i }).click();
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
  await page
    .getByRole("navigation", { name: "Phone navigation" })
    .getByRole("link", { name: "Weather" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Station weather" }),
  ).toBeVisible();
  await page.getByLabel("Toggle theme").click();
  await page.screenshot({ path: "test-results/weather.png", fullPage: true });
  expect(failures).toEqual([]);
});

test("lookup, animation states and overnight service", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.route("**/api/network", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), live: true },
    });
  });
  const stations = [
    {
      code: "AAA",
      name: "North station",
      departure: "22:10",
      dayOffset: 0,
      distanceKm: 0,
      lat: 27,
      lng: 77,
    },
    {
      code: "BBB",
      name: "South station",
      arrival: "06:10",
      dayOffset: 1,
      distanceKm: 400,
      lat: 25,
      lng: 78,
    },
  ];
  await page.route("**/api/rail/**", async (route) => {
    const p = new URL(route.request().url()).pathname;
    await new Promise((r) => setTimeout(r, 430));
    const service = {
      trainNo: "55555",
      trainName: "Demo Limited",
      trainType: "Express",
      runningDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    };
    const json = p.endsWith("schedule")
      ? {
          ...service,
          stations,
          originCode: "AAA",
          destinationCode: "BBB",
          totalDistance: 400,
        }
      : p.endsWith("fares")
        ? {
            fares: [
              {
                coach: "3A",
                className: "Test class",
                totalFare: 500,
                breakup: { baseFare: 500 },
              },
            ],
          }
        : p.endsWith("seats")
          ? {
              availability: [
                {
                  date: "2030-12-13",
                  status: "Available 4",
                  type: "AVAILABLE",
                },
              ],
            }
          : p.endsWith("between")
            ? [
                {
                  ...service,
                  fromStation: "AAA",
                  toStation: "BBB",
                  departure: "22:10",
                  arrival: "06:10",
                  durationMin: 480,
                  fromStationDayOffset: 0,
                  toStationDayOffset: 1,
                },
              ]
            : [];
    await route.fulfill({ json });
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page).toHaveTitle("Rail Relay · Railway connection protection");
  await expect(
    page.getByRole("link", { name: "Rail Relay", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start demo" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "../../docs/rail-search.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "../../docs/rail-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await btn("Track train").click();
  await expect(page.locator(".glider")).toHaveAttribute(
    "data-direction",
    "right",
  );
  await btn("Find trains").click();
  await page.locator(".railForm .primary").click();
  await expect(page.locator(".progressBtn[data-step=wait]")).toBeVisible();
  await expect(page.locator(".ghost")).toBeVisible();
  await expect(page.getByText("Next day")).toBeVisible();
  await expect(page.locator(".progressBtn .draw")).toBeVisible();
  await page.getByText("View train").click();
  await expect(page.getByText("Scheduled route")).toBeVisible();
  await btn("Fares & seats").click();
  await btn("Check fares").click();
  await btn("Check 3A seats").click();
  await expect(page.getByText("Available 4")).toBeVisible();
  await expect(btn("Toggle theme")).toHaveAttribute("aria-pressed", "false");
  await btn("Toggle theme").click();
  await expect(btn("Toggle theme")).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() =>
      document.documentElement.style.getPropertyValue("--wipe-r"),
    ),
  ).toMatch(/px/);
  await btn("Search trains").first().click();
  await expect(page.getByLabel("Quick train search")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Quick train search")).toHaveCount(0);
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      )
      .toBeLessThan(2);
  }
  expect(failures).toEqual([]);
});
test("station names require a verified search result", async ({ page }) => {
  await page.route("**/api/network", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), live: true },
    });
  });
  let searches = 0;
  await page.route("**/api/rail/stations?*", async (route) => {
    expect(new URL(route.request().url()).searchParams.get("q")).toBe("surat");
    searches += 1;
    await route.fulfill(
      searches === 1
        ? {
            status: 502,
            json: { detail: "Station lookup temporarily unavailable." },
          }
        : {
            json: [
              { code: "ST", name: "Surat" },
              { code: "UDN", name: "Udhna Jn" },
            ],
          },
    );
  });
  await page.route("**/api/rail/between?*", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/");
  const from = page.getByRole("textbox", { name: "From", exact: true });
  await from.fill("surat");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Station lookup temporarily unavailable." }),
  ).toBeVisible();
  await from.press("Enter");
  await expect(from).toHaveValue("surat");
  await expect(
    page.getByRole("button", { name: "Use code SURAT" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Retry station search" }).click();
  await expect(page.getByRole("button", { name: "Surat ST" })).toBeVisible();
  await expect(from).toBeFocused();
  await from.press("Enter");
  await expect(from).toHaveValue("Surat");
  await page
    .locator(".railForm")
    .getByRole("button", { name: "Search trains", exact: true })
    .click();
  await expect(page).toHaveURL(/\/train\?origin=ST&destination=LKO/);
});
test("judge demo plays a cancelled connection through the pipeline", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/login");
  await page.getByRole("button", { name: "Start judge demo" }).click();
  await page.waitForURL("**/journeys");
  await page.getByRole("link", { name: /New Delhi.*Lucknow/ }).click();
  await expect(page.getByText("Journey timeline")).toBeVisible();
  await page
    .getByLabel("Scenario or replay")
    .selectOption("cancelled-connection");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const player = page.getByRole("region", { name: "Scenarios and replay" });
  await expect(player).toContainText("Connecting train cancelled");
  // The local scheduler advances one step every few seconds.
  await expect(page.getByText("Cancellation reported").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByText(/Critical risk ·/).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Switch monitoring/ }).first(),
  ).toBeVisible();
  await expect(player).toContainText("Last run: Simulation");
  await page.getByRole("link", { name: "Account and settings" }).click();
  await expect(page.getByText("Judge demo")).toBeVisible();
  expect(errors).toEqual([]);
});
