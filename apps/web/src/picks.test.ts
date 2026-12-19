import { describe, expect, it } from "vitest";
import { picks } from "./journey-ui";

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
