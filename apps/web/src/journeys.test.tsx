import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Command } from "./journeys";
import { renderAt, replays, respond, state } from "./test/render";

const mine = state.journeys[0];

describe("command center", () => {
  it("does not show a journey that is not in this user's state", () => {
    const fetch = respond({});
    renderAt("/journeys/someone-elses-id", "/journeys/:id", <Command />);
    expect(
      screen.getByText("Journey unavailable in this session."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Change at/)).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows the running scripted scenario and its next step", () => {
    respond({ "/api/replays": replays });
    renderAt("/journeys/" + mine.id, "/journeys/:id", <Command />);
    const player = screen.getByRole("region", { name: "Scenarios and replay" });
    expect(within(player).getByText("Simulation")).toBeInTheDocument();
    expect(player).toHaveTextContent(
      "Platform change at the interchange · step 2 of 4 · next: Platform change",
    );
    expect(within(player).getByRole("button", { name: "Stop" })).toBeEnabled();
  });

  it("explains a late platform change at the interchange", () => {
    respond({ "/api/replays": replays });
    renderAt("/journeys/" + mine.id, "/journeys/:id", <Command />);
    expect(
      screen.getByText(/Connecting train moved from platform 7 to 10/),
    ).toBeInTheDocument();
    expect(screen.getByText(/changed from 7/)).toBeInTheDocument();
  });

  it("starts a replay through the API with the journey version", async () => {
    const idle = {
      ...state,
      journeys: [{ ...mine, replay: null, due: null }],
    };
    const fetch = respond({
      "/api/replays": replays,
      "/replay": { queued: false, mode: "Replay", steps: 6 },
    });
    renderAt("/journeys/" + mine.id, "/journeys/:id", <Command />, {
      state: idle,
    });
    const select = await screen.findByLabelText("Scenario or replay");
    expect(
      await within(select).findByRole("option", {
        name: "Simulation: Connecting train cancelled",
      }),
    ).toBeInTheDocument();
    await userEvent.selectOptions(select, "winter-replay");
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    const call = fetch.mock.calls.find(([url]) =>
      String(url).endsWith("/journeys/" + mine.id + "/replay"),
    )!;
    expect(JSON.parse(call[1]!.body as string)).toEqual({
      tape: "winter-replay",
      version: mine.version,
    });
  });
});
