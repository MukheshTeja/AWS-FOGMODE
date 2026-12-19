import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { WeatherPage } from "./pages";
import { network, renderAt } from "./test/render";
import type { Network, Weather } from "./data";

function live(net: Network): Network {
  const weather = Object.fromEntries(
    Object.entries(net.weather).map(([code, hours]) => [
      code,
      hours.map(
        (w): Weather | null =>
          w && {
            ...w,
            visibility: 180,
            source: "Open-Meteo",
          },
      ),
    ]),
  );
  return { ...net, weather, weatherSource: "Open-Meteo", weatherUpdated: 1 };
}

describe("weather radar", () => {
  it("labels the sample fallback", () => {
    renderAt("/weather", "/weather", <WeatherPage />);
    expect(
      screen.getByText(/Sample hourly station values/),
    ).toBeInTheDocument();
  });

  it("labels the live Open-Meteo forecast", () => {
    renderAt("/weather", "/weather", <WeatherPage />, { net: live(network) });
    expect(
      screen.getByText(/Open-Meteo hourly forecast for each demo station/),
    ).toBeInTheDocument();
    expect(screen.getByText("Open-Meteo forecast")).toBeInTheDocument();
    expect(screen.getAllByText("180 m").length).toBeGreaterThan(0);
  });
});
