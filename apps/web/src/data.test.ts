import { beforeEach, describe, expect, it, vi } from "vitest";

const health = (cognito: unknown) => ({
  mode: "Simulation and replay",
  weather: "Sample",
  auth: cognito ? "Cognito" : "Local",
  cognito,
});
const loginOrigin = "https://auth.example.com";
const cognito = { client: "client-1", loginOrigin };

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

  it("completes a Cognito authorization-code sign-in with PKCE", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url) =>
        String(url).endsWith("/api/health")
          ? reply(health(cognito))
          : reply({ access_token: "a.b.c", refresh_token: "refresh-1" }),
      );
    sessionStorage.setItem(
      "rail-relay-sign-in",
      JSON.stringify({ state: "attempt-1", verifier: "verifier-1" }),
    );
    const { completeSignIn } = await import("./data");
    await completeSignIn(
      new URLSearchParams({ code: "auth-code", state: "attempt-1" }),
    );
    const [url, init] = fetch.mock.calls.find(([u]) =>
      String(u).includes("/oauth2/token"),
    )!;
    expect(String(url)).toBe(loginOrigin + "/oauth2/token");
    expect(Object.fromEntries(init!.body as URLSearchParams)).toEqual({
      grant_type: "authorization_code",
      client_id: "client-1",
      code: "auth-code",
      code_verifier: "verifier-1",
      redirect_uri: location.origin + "/auth/callback",
    });
    expect(localStorage.getItem("rail-relay-session")).toBe("a.b.c");
    expect(localStorage.getItem("rail-relay-refresh")).toBe("refresh-1");
    expect(sessionStorage.getItem("rail-relay-sign-in")).toBeNull();
  });

  it("rejects a callback with a mismatched state before any exchange", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    sessionStorage.setItem(
      "rail-relay-sign-in",
      JSON.stringify({ state: "attempt-1", verifier: "verifier-1" }),
    );
    const { completeSignIn } = await import("./data");
    await expect(
      completeSignIn(
        new URLSearchParams({ code: "auth-code", state: "other" }),
      ),
    ).rejects.toThrow("sign-in request expired");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("migrates an existing Cognito session and refreshes it once", async () => {
    localStorage.setItem("fog-session", "old.token.x");
    localStorage.setItem("fog-refresh", "refresh-1");
    let state = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.endsWith("/api/health")) return reply(health(cognito));
      if (u.includes("/oauth2/token"))
        return reply({ access_token: "new.token.y" });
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
