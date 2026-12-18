import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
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
export type Weather = { temp: number; visibility: number; condition: string };
export type Stop = {
  code: string;
  eta: number | null;
  scheduled: number;
  spread: number | null;
  delay: number | null;
  weather: Weather;
  platform: string | null;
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
  score: number | null;
  level: string;
  station: string;
  buffer: number | null;
  transfer: number;
  wait: number | null;
  action: string;
  platform: string;
  uncertainty: number | null;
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
export type Journey = {
  id: string;
  query: Search;
  route: Route;
  version: number;
  level: string;
  scenario: Scenario;
  updated: number;
  due?: number;
};
type Notice = {
  id: string;
  journey: string;
  level: string;
  reason: string;
  message: string;
  at: number;
  read: boolean;
};
export type State = {
  name: string | null;
  preferences: Pref & { alerts: boolean };
  journeys: Journey[];
  alerts: Notice[];
};
export type Network = {
  live: boolean;
  day: string;
  updated: number;
  stations: Record<string, { name: string; lat: number; lon: number }>;
  profiles: Record<string, number>;
  services: Record<
    string,
    { name: string; stops: { code: string }[]; days: number[] }
  >;
  weather: Record<string, Weather[]>;
  events: {
    title: string;
    code: string;
    category: string;
    severity: string;
    start: number;
    end: number;
  }[];
};
let token = localStorage.getItem("fog-session");
let pending: Promise<void> | undefined;
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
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
    .catch(() => ({ detail: "Start the Fog Mode API and retry." }));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("auth/")) {
      localStorage.removeItem("fog-session");
      token = null;
      throw Error("Session expired. Reload to continue.");
    }
    throw Error(result.detail || "Could not complete request. Try again.");
  }
  return result;
}
export async function authenticate(mode: string, body?: unknown) {
  token = (await api<{ token: string }>("auth/" + mode, body, "POST")).token;
  localStorage.setItem("fog-session", token);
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
    day: "numeric",
    month: "short",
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
