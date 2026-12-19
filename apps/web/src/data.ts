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
  cognito: { region: string; client: string } | null;
};
const sessionKey = "rail-relay-session";
const refreshKey = "rail-relay-refresh";
let token = migrateStorageKey("fog-session", sessionKey);
migrateStorageKey("fog-refresh", refreshKey);
let pending: Promise<void> | undefined;
let health: Promise<Health> | undefined;
export function getHealth() {
  health ??= fetch((import.meta.env.VITE_API_URL || "") + "/api/health")
    .then((r) => r.json() as Promise<Health>)
    .catch(() => {
      health = undefined;
      return {
        mode: "Simulation",
        weather: "Sample",
        auth: "Local",
        cognito: null,
      } as Health;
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
// Deployed mode: the browser talks to Cognito directly, so passwords never
// pass through the Rail Relay API. InitiateAuth needs no AWS credentials.
async function cognitoAuth(params: Record<string, string>, flow: string) {
  const { cognito } = await getHealth();
  if (!cognito) throw Error("Cognito is not configured");
  const response = await fetch(
    "https://cognito-idp." + cognito.region + ".amazonaws.com/",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify({
        AuthFlow: flow,
        ClientId: cognito.client,
        AuthParameters: params,
      }),
      signal: AbortSignal.timeout(15000),
    },
  );
  const result = await response.json().catch(() => ({}));
  const tokens = result.AuthenticationResult;
  if (!response.ok || !tokens?.AccessToken)
    throw Error(
      result.ChallengeName
        ? "This account needs a step Rail Relay does not support."
        : "Check username and password",
    );
  keep(
    tokens.AccessToken,
    tokens.RefreshToken ?? localStorage.getItem(refreshKey),
  );
}
async function renew() {
  const refresh = localStorage.getItem(refreshKey);
  if (!refresh) return false;
  try {
    await cognitoAuth({ REFRESH_TOKEN: refresh }, "REFRESH_TOKEN_AUTH");
    return true;
  } catch {
    return false;
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  retry = true,
): Promise<T> {
  const response = await fetch(
    (import.meta.env.VITE_API_URL || "") + "/api/" + path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (token || ""),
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
      if (retry && (await renew())) return api<T>(path, body, method, false);
      keep(null);
      throw Error("Session expired. Reload to continue.");
    }
    throw Error(result.detail || "Could not complete request. Try again.");
  }
  return result;
}
export async function authenticate(mode: string, body?: unknown) {
  const { cognito } = await getHealth();
  if (cognito && (mode === "login" || mode === "register")) {
    const { username, password } = body as Record<string, string>;
    if (mode === "register") await api("auth/register", body, "POST");
    await cognitoAuth(
      { USERNAME: username.toLowerCase(), PASSWORD: password },
      "USER_PASSWORD_AUTH",
    );
    return;
  }
  keep(
    (await api<{ token: string }>("auth/" + mode, body, "POST")).token,
    null,
  );
}
export function signOut() {
  keep(null);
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
