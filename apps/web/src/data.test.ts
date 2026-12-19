import { beforeEach, describe, expect, it, vi } from "vitest";

const health = (cognito: unknown) => ({
  mode: "Simulation and replay",
  weather: "Sample",
  auth: cognito ? "Cognito" : "Local",
  cognito,
});

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe("authentication", () => {
  beforeEach(() => vi.resetModules());

  it("keeps local sessions in development", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url) =>
        String(url).endsWith("/api/health")
          ? reply(health(null))
          : reply({ token: "local-token" }),
      );
    const { authenticate } = await import("./data");
    await authenticate("login", { username: "Demo", password: "long-pass-1" });
    expect(localStorage.getItem("rail-relay-session")).toBe("local-token");
    expect(fetch.mock.calls.some(([u]) => String(u).includes("cognito"))).toBe(
      false,
    );
  });

  it("signs in to Cognito directly in deployed mode", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url) =>
        String(url).endsWith("/api/health")
          ? reply(health({ region: "ap-south-1", client: "client-1" }))
          : reply({
              AuthenticationResult: {
                AccessToken: "a.b.c",
                RefreshToken: "refresh-1",
              },
            }),
      );
    const { authenticate } = await import("./data");
    await authenticate("login", { username: "Judge", password: "long-pass-1" });
    const [url, init] = fetch.mock.calls.find(([u]) =>
      String(u).includes("cognito-idp"),
    )!;
    expect(url).toBe("https://cognito-idp.ap-south-1.amazonaws.com/");
    expect((init!.headers as Record<string, string>)["X-Amz-Target"]).toBe(
      "AWSCognitoIdentityProviderService.InitiateAuth",
    );
    expect(JSON.parse(init!.body as string)).toEqual({
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: "client-1",
      AuthParameters: { USERNAME: "judge", PASSWORD: "long-pass-1" },
    });
    expect(localStorage.getItem("rail-relay-session")).toBe("a.b.c");
    expect(localStorage.getItem("rail-relay-refresh")).toBe("refresh-1");
    // No password is sent to the Rail Relay API.
    expect(
      fetch.mock.calls.some(([u]) => String(u).includes("/api/auth")),
    ).toBe(false);
  });

  it("migrates an existing Cognito session and refreshes it once", async () => {
    localStorage.setItem("fog-session", "old.token.x");
    localStorage.setItem("fog-refresh", "refresh-1");
    let state = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.endsWith("/api/health"))
        return reply(health({ region: "ap-south-1", client: "client-1" }));
      if (u.includes("cognito-idp"))
        return reply({ AuthenticationResult: { AccessToken: "new.token.y" } });
      const auth = (init!.headers as Record<string, string>).Authorization;
      state++;
      return auth === "Bearer new.token.y"
        ? reply({ ok: true })
        : reply({ detail: "Session expired" }, 401);
    });
    const { api } = await import("./data");
    await expect(api("state")).resolves.toEqual({ ok: true });
    expect(state).toBe(2);
    expect(localStorage.getItem("rail-relay-session")).toBe("new.token.y");
    expect(localStorage.getItem("rail-relay-refresh")).toBe("refresh-1");
    expect(localStorage.getItem("fog-session")).toBeNull();
    expect(localStorage.getItem("fog-refresh")).toBeNull();
  });
});
