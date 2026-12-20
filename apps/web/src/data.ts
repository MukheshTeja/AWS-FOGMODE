import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { migrateStorageKey } from "./storage";
export type Pref = { profile: string; extra: number; platform: string };
export type Search = Pref & {
  origin: string;
  destination: string;
  day: string;
  after: string;
  trains: string[];
  via: string[];
  sort: string;
};
export type Scenario = { kind: string; first: number; second: number };
export type Weather = {
  temp: number;
  visibility: number;
  condition: string;
  source: "Open-Meteo" | "Sample";
  time?: string;
  humidity?: number | null;
  dewPoint?: number | null;
  dewGap?: number | null;
  wind?: number | null;
  rain?: number | null;
  cloud?: number | null;
  fogHint?: "Fog likely" | "Fog possible" | null;
};
export type Stop = {
  code: string;
  eta: number | null;
  scheduled: number;
  spread: number | null;
  delay: number | null;
  weather: Weather;
  platform: string | null;
  previous?: string | null;
};
export type Train = {
  id: string;
  number: string;
  day: string;
  name: string;
  stops: Stop[];
  status: string;
  age: number;
  reliability: string;
};
export type Leg = Train & { start: Stop; end: Stop };
export type Risk = {
  chance?: number | null;
  range?: { low: number; likely: number; high: number } | null;
  score: number | null;
  level: string;
  station: string;
  buffer: number | null;
  transfer: number;
  wait: number | null;
  action: string;
  platform: string;
  uncertainty: number | null;
  changed?: string | null;
};
export type Trip = {
  legs: Leg[];
  risks: Risk[];
  weakest: number | null;
  minutes: number;
  visibility: number;
  key: string;
};
export type Route = Trip & { alternatives: Trip[] };
export type Replay = {
  tape: string;
  mode: "Simulation" | "Replay";
  title: string;
  steps: Scenario[];
  step: number;
  done: boolean;
};
export type Tape = {
  id: string;
  title: string;
  mode: "Simulation" | "Replay";
  summary: string;
  steps: number;
};
export type Journey = {
  id: string;
  query: Search;
  route: Route;
  version: number;
  level: string;
  scenario: Scenario;
  updated: number;
  due?: number | null;
  replay?: Replay | null;
  history?: { at: number; scenario: Scenario }[];
};
export type Notice = {
  id: string;
  journey: string;
  level: string;
  reason: string;
  message: string;
  at: number;
  read: boolean;
  mode?: string;
};
export type WatchedTrip = {
  id: string;
  first: string;
  second: string;
  firstDay: string;
  secondDay: string;
  station: string;
  stationName?: string;
  preferences: Pref;
  created: number;
  checkedAt?: number;
  error?: string | null;
  level?: string;
  summary?: {
    live: boolean;
    chance: number | null;
    margin: number | null;
    level: string;
    walk: number;
    platform: string;
    arrival: number;
    departure: number;
    sources: string[];
  };
  history?: { at: number; margin: number | null; chance: number | null }[];
};
export type State = {
  name: string | null;
  preferences: Pref & { alerts: boolean };
  journeys: Journey[];
  trips?: WatchedTrip[];
  alerts: Notice[];
};
export type Network = {
  demo: boolean;
  live: boolean;
  day: string;
  updated: number;
  stations: Record<string, { name: string; lat: number; lon: number }>;
  profiles: Record<string, number>;
  services: Record<
    string,
    { name: string; stops: { code: string }[]; days: number[] }
  >;
  weather: Record<string, (Weather | null)[]>;
  weatherSource: "Open-Meteo" | "Sample" | "Mixed" | "Unavailable";
  weatherUpdated: number | null;
  events: {
    title: string;
    code: string;
    category: string;
    severity: string;
    start: number;
    end: number;
  }[];
};
export type Health = {
  mode: string;
  weather: string;
  auth: "Cognito" | "Local";
  cognito: { client: string; loginOrigin: string } | null;
};
const sessionKey = "rail-relay-session";
const refreshKey = "rail-relay-refresh";
const loginKey = "rail-relay-sign-in";
export const authCallback = "/auth/callback";
let token = migrateStorageKey("fog-session", sessionKey);
migrateStorageKey("fog-refresh", refreshKey);
let pending: Promise<void> | undefined;
let health: Promise<Health> | undefined;
export function getHealth() {
  health ??= fetch((import.meta.env.VITE_API_URL || "") + "/api/health")
    .then((r) => {
      if (!r.ok) throw Error("Sign-in configuration is unavailable");
      return r.json() as Promise<Health>;
    })
    .catch((error) => {
      health = undefined;
      throw error;
    });
  return health;
}
function keep(next: string | null, refresh?: string | null) {
  token = next;
  if (next) localStorage.setItem(sessionKey, next);
  else localStorage.removeItem(sessionKey);
  if (refresh) localStorage.setItem(refreshKey, refresh);
  else if (refresh === null || !next) localStorage.removeItem(refreshKey);
}
function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export async function cognitoSignIn(
  path: "/oauth2/authorize" | "/signup" | "/forgotPassword",
) {
  const { cognito } = await getHealth();
  if (!cognito?.loginOrigin)
    throw Error("The sign-in service is unavailable. Try again.");
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  sessionStorage.setItem(loginKey, JSON.stringify({ state, verifier }));
  const url = new URL(path, cognito.loginOrigin);
  url.search = new URLSearchParams({
    client_id: cognito.client,
    redirect_uri: location.origin + authCallback,
    response_type: "code",
    scope: "openid aws.cognito.signin.user.admin",
    state,
    code_challenge: base64url(challenge),
    code_challenge_method: "S256",
  }).toString();
  location.assign(url);
}

async function exchange(params: Record<string, string>) {
  const { cognito } = await getHealth();
  if (!cognito?.loginOrigin)
    throw Error("The sign-in service is unavailable. Try again.");
  const response = await fetch(new URL("/oauth2/token", cognito.loginOrigin), {
    method: "POST",
    body: new URLSearchParams({ ...params, client_id: cognito.client }),
    signal: AbortSignal.timeout(15000),
  });
  const tokens = response.ok && (await response.json());
  if (!tokens?.access_token) throw Error("Sign-in expired. Please try again.");
  return tokens as { access_token: string; refresh_token?: string };
}

export async function completeSignIn(params: URLSearchParams) {
  const pendingLogin = JSON.parse(sessionStorage.getItem(loginKey) ?? "null");
  sessionStorage.removeItem(loginKey);
  const code = params.get("code");
  if (
    !pendingLogin?.verifier ||
    params.get("state") !== pendingLogin.state ||
    !code
  )
    throw Error("This sign-in request expired. Please start again.");
  const tokens = await exchange({
    grant_type: "authorization_code",
    code,
    code_verifier: pendingLogin.verifier,
    redirect_uri: location.origin + authCallback,
  });
  keep(tokens.access_token, tokens.refresh_token ?? null);
}

let renewing: Promise<boolean> | undefined;
function renew() {
  const refresh = localStorage.getItem(refreshKey);
  if (!refresh) return Promise.resolve(false);
  renewing ??= exchange({ grant_type: "refresh_token", refresh_token: refresh })
    .then((tokens) => {
      if (localStorage.getItem(refreshKey) !== refresh) return false;
      keep(tokens.access_token, tokens.refresh_token ?? refresh);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      renewing = undefined;
    });
  return renewing;
}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  retry = true,
): Promise<T> {
  const requestToken = token;
  const requestRefresh = localStorage.getItem(refreshKey);
  const response = await fetch(
    (import.meta.env.VITE_API_URL || "") + "/api/" + path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (requestToken || ""),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    },
  );
  const result = await response
    .json()
    .catch(() => ({ detail: "Start the Rail Relay API and retry." }));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("auth/")) {
      if (
        retry &&
        requestRefresh &&
        requestRefresh === localStorage.getItem(refreshKey)
      ) {
        if (token !== requestToken || (await renew())) {
          return api<T>(path, body, method, false);
        }
      }
      if (token === requestToken) keep(null);
      throw Error("Session expired. Reload to continue.");
    }
    throw Error(result.detail || "Could not complete request. Try again.");
  }
  return result;
}
export async function authenticate(mode: string, body?: unknown) {
  keep(
    (await api<{ token: string }>("auth/" + mode, body, "POST")).token,
    null,
  );
}
export async function signOut() {
  const { cognito } = await getHealth();
  await api("session", undefined, "DELETE");
  keep(null);
  if (cognito?.loginOrigin) {
    const url = new URL("/logout", cognito.loginOrigin);
    url.search = new URLSearchParams({
      client_id: cognito.client,
      logout_uri: location.origin + "/",
    }).toString();
    location.assign(url);
    return;
  }
  location.assign("/");
}
export async function loadState() {
  if (!token) {
    pending ??= authenticate("guest").finally(() => {
      pending = undefined;
    });
    await pending;
  }
  return api<State>("state");
}
export function useNetwork(day = "") {
  return useQuery({
    queryKey: ["network", day],
    queryFn: () =>
      api<Network>("network" + (day ? "?day=" + encodeURIComponent(day) : "")),
    staleTime: 60000,
  });
}
export type StationWeather = {
  day: string;
  stations: {
    code: string;
    name: string;
    lat: number;
    lon: number;
    personal: boolean;
  }[];
  weather: Record<string, (Weather | null)[]>;
  weatherSource: Network["weatherSource"];
  updated: number;
};
export function useStationWeather(day = "") {
  return useQuery({
    queryKey: ["station-weather", day],
    queryFn: () =>
      api<StationWeather>(
        "weather/stations" + (day ? "?day=" + encodeURIComponent(day) : ""),
      ),
    staleTime: 60000,
  });
}
/** Remember stations the traveller searched or changes at, for their weather page. */
export function rememberStations(stations: { code: string; name: string }[]) {
  const valid = stations.filter(
    (s) => /^[A-Z0-9]{1,6}$/.test(s.code) && s.name.trim().length >= 2,
  );
  if (valid.length)
    api("places", {
      stations: valid
        .slice(0, 3)
        .map((s) => ({ code: s.code, name: s.name.trim().slice(0, 60) })),
    }).catch(() => undefined);
}
export const Context = createContext<{
  net: Network;
  state: State;
  run: (fn: () => Promise<void>) => void;
  busy: boolean;
  notify: (msg: string) => void;
}>(null!);
export const useApp = () => useContext(Context);
export const clock = (m: number | null) =>
  m == null
    ? "—"
    : new Date(m * 60000).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      });
export const stamp = (s: number) =>
  new Date(s * 1000).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const duration = (m: number) =>
  Math.floor(m / 60) + "h " + (m % 60) + "m";
export const mins = (v: number | null) =>
  v == null ? "Unknown" : (v > 0 ? "+" : "") + v + " min";
export const defaults = (day: string): Search => ({
  origin: "NDLS",
  destination: "LKO",
  day,
  after: "00:00",
  sort: "Balanced",
  trains: [],
  via: [],
  profile: "Standard",
  extra: 0,
  platform: "Reported",
});
export const normal = { kind: "Normal", first: 0, second: 0 };
export const pref = ({ profile, platform, extra }: Pref) => ({
  profile,
  platform,
  extra,
});
export const weakest = (r: Trip) =>
  r.weakest === null ? null : r.risks[r.weakest];
