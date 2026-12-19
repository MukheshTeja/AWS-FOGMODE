import { describe, expect, it } from "vitest";
import { picks, recommendedJourney } from "./journey-ui";

const leg = (number: string, departure: number, arrival: number) =>
  ({ number, departure, arrival }) as never;
const change = (buffer: number, clear = true) => ({
  station: "X",
  name: "X",
  walk: 10,
  wait: buffer + 10,
  buffer,
  weather: clear
    ? ({ complete: true, adverse: false, visibilityM: 5000 } as never)
    : null,
});

describe("picks", () => {
  it("labels each standout option with a reason", () => {
    const direct = { legs: [leg("1", 0, 900)], transfer: null };
    const quick = {
      legs: [leg("2", 0, 300), leg("3", 320, 600)],
      transfer: change(10),
    };
    const roomy = {
      legs: [leg("4", 0, 300), leg("5", 400, 700)],
      transfer: change(90),
    };
    const labels = picks([direct, quick, roomy]);
    const of = (o: typeof direct | typeof quick) =>
      labels
        .get(
          o.legs
            .map((l: never) => l["number"] + ":" + l["departure"])
            .join("|"),
        )
        ?.map((l) => l.label);
    expect(of(quick)).toContain("Fastest");
    expect(of(direct)).toContain("Fewest changes");
    expect(of(roomy)).toContain("Best buffer");
    expect([...labels.values()].flat().every((l) => l.reason.length > 0)).toBe(
      true,
    );
  });

  it("labels nothing for a single option", () => {
    expect(picks([{ legs: [leg("1", 0, 10)], transfer: null }]).size).toBe(0);
  });
});

describe("recommended journey", () => {
  const direct = { legs: [leg("1", 0, 470)], transfer: null };
  const connection = (arrival: number, buffer: number, clear = true) => ({
    legs: [leg("2", 0, 170), leg("3", 170 + buffer + 10, arrival)],
    transfer: change(buffer, clear),
  });

  it("prefers a competitive direct train and a much faster suitable connection", () => {
    const comparable = connection(420, 45);
    const faster = connection(360, 45);
    expect(recommendedJourney([comparable, direct])).toBe(direct);
    expect(recommendedJourney([direct, faster])).toBe(faster);
    expect(recommendedJourney([direct])).toBe(direct);
  });

  it("does not recommend a fast route with a tight transfer or missing forecasts", () => {
    const tight = connection(290, 20);
    const noForecast = connection(300, 45, false);
    const suitable = connection(400, 45);
    expect(recommendedJourney([tight, noForecast, suitable])).toBe(suitable);
    expect(recommendedJourney([tight, noForecast])).toBeUndefined();
  });
});
