import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell, Check, Gavel, LogOut, UserRound } from "lucide-react";
import {
  api,
  authenticate,
  getHealth,
  signOut,
  clock,
  stamp,
  useApp,
  useNetwork,
  type Train,
} from "./data";
import { MapView, Timeline } from "./visual";
import { Preferences } from "./planner";
import { RailDesk } from "./rail";
import { Glide, Action, Reveal, Art } from "./interactions";
export function Tracker() {
  const { net } = useApp(),
    { id } = useParams(),
    [url] = useSearchParams();
  const live = net.live && !id && !url.has("demo");
  const go = useNavigate();
  return (
    <div className="wrap page">
      <div className="split">
        <h1>Train tracker</h1>
        {net.live && (
          <Glide
            label="Tracker source"
            value={live ? 0 : 1}
            onChange={(i) => go(i ? "/train?demo=" : "/train")}
            items={["Railway lookup", "Demo timetable"]}
          />
        )}
      </div>
      {live ? <RailDesk /> : <DemoTracker key={url.toString()} />}
    </div>
  );
}
function DemoTracker() {
  const { net } = useApp(),
    { id } = useParams(),
    [url] = useSearchParams();
  const [number, set] = useState(id || "10101"),
    [date, day] = useState(url.get("day") || net.day),
    [query, filter] = useState(url.get("demo") || "");
  const train = useQuery({
    queryKey: ["train", number, date],
    queryFn: () =>
      api<Train>(
        "train/" +
          encodeURIComponent(number) +
          "?day=" +
          encodeURIComponent(date),
      ),
    retry: false,
  });
  return (
    <Reveal loading={train.isLoading}>
      <div className="columns">
        <div className="panel">
          <h2>Demo timetable</h2>
          <div className="fields">
            <label>
              Search demo trains
              <input
                value={query}
                placeholder="Name or number"
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            <label>
              Service date
              <input
                type="date"
                value={date}
                onChange={(e) => day(e.target.value)}
              />
            </label>
          </div>
          {train.data ? (
            <>
              <Timeline train={train.data} />
              <MapView codes={train.data.stops.map((s) => s.code)} />
            </>
          ) : (
            <p>{train.error?.message || "Loading train…"}</p>
          )}
        </div>
        <aside className="panel choices">
          <h2>Services</h2>
          {Object.entries(net.services)
            .filter(([n, v]) =>
              (n + v.name).toLowerCase().includes(query.toLowerCase()),
            )
            .map(([n, v]) => (
              <button
                key={n}
                aria-pressed={n === number}
                onClick={() => set(n)}
              >
                {n} · {v.name}
              </button>
            ))}
          {!Object.entries(net.services).some(([n, v]) =>
            (n + v.name).toLowerCase().includes(query.toLowerCase()),
          ) && <p>No matching demo trains</p>}
        </aside>
      </div>
    </Reveal>
  );
}
export function WeatherPage() {
  const { net, state } = useApp();
  const [url] = useSearchParams();
  const [hour, set] = useState(7),
    [code, pick] = useState("CNB"),
    [jid, choose] = useState(url.get("journey") || "");
  const j = state.journeys.find((j) => j.id === jid);
  const codes = j
    ? Array.from(
        new Set(j.route.legs.flatMap((l) => l.stops.map((s) => s.code))),
      )
    : Object.keys(net.stations);
  const selected = codes.includes(code) ? code : codes[0],
    w = net.weather[selected][hour];
  return (
    <div className="wrap page">
      <h1 className="artTitle">
        <Art kind="fog" />
        Weather radar
      </h1>
      <p>
        {net.weatherSource === "Open-Meteo"
          ? "Open-Meteo hourly forecast for each demo station"
          : net.weatherSource === "Mixed"
            ? "Open-Meteo forecast where available, sample values elsewhere"
            : "Sample hourly station values. The live forecast is unavailable"}
        {net.weatherUpdated && " · fetched " + stamp(net.weatherUpdated)}. No
        satellite imagery. Journey stops use the forecast at each estimated
        arrival.
      </p>
      <div className="columns">
        <section className="panel">
          <div className="split">
            <h2>Visibility · {hour.toString().padStart(2, "0")}:00</h2>
            <select
              aria-label="Filter by journey"
              value={jid}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All stations</option>
              {state.journeys.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.query.origin} → {t.query.destination} · {t.query.day}
                </option>
              ))}
            </select>
          </div>
          <input
            aria-label="Forecast hour"
            type="range"
            min={0}
            max={23}
            value={hour}
            onChange={(e) => set(+e.target.value)}
          />
          <MapView key={jid} codes={codes} hour={hour} />
          <p>
            <span className="Critical">Fog below 500 m</span> ·{" "}
            <span className="Moderate">Mist below 1500 m</span> ·{" "}
            <span className="Low">Fair from 1500 m</span>
          </p>
          <a href="https://mausam.imd.gov.in/">Check IMD weather warnings ↗</a>
        </section>
        <section className="panel">
          <label>
            Hourly visibility
            <select value={selected} onChange={(e) => pick(e.target.value)}>
              {codes.map((c) => (
                <option key={c} value={c}>
                  {net.stations[c].name}
                </option>
              ))}
            </select>
          </label>
          <h2>
            {w.temp}°C · {w.condition}
          </h2>
          <p>
            {w.visibility} m visibility ·{" "}
            <span className="badge">
              {w.source === "Open-Meteo" ? "Open-Meteo forecast" : "Sample"}
            </span>
          </p>
          <div className="chart">
            {net.weather[selected].map((v, h) => (
              <button
                key={h}
                aria-pressed={h === hour}
                title={h + ":00 · " + v.visibility + " m"}
                aria-label={h + ":00 · " + v.visibility + " m"}
                onClick={() => set(h)}
              >
                <span
                  style={{ height: Math.min(100, v.visibility / 100) + "%" }}
                />
              </button>
            ))}
          </div>
          <div className="split">
            <small>Midnight</small>
            <small>Noon</small>
            <small>23:00</small>
          </div>
          {codes.map((c) => (
            <div key={c} className="split alt">
              {net.stations[c].name}
              <strong>{net.weather[c][hour].visibility} m</strong>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
export function Disruptions() {
  const { net, state } = useApp();
  const [severity, set] = useState("All"),
    [station, filter] = useState(""),
    [category, select] = useState("All"),
    [date, pick] = useState(net.day);
  const network = useNetwork(date);
  const events = (network.data?.events || []).filter(
    (e) =>
      (category === "All" || e.category === category) &&
      (severity === "All" || e.severity === severity) &&
      (net.stations[e.code].name + e.code)
        .toLowerCase()
        .includes(station.toLowerCase()),
  );
  return (
    <div className="wrap page">
      <h1 className="artTitle">
        <Art kind="alert" />
        Disruption center
      </h1>
      <div className="panel">
        <div className="fields">
          <label>
            Station
            <input
              value={station}
              placeholder="Name or code"
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <label>
            Day
            <input
              type="date"
              value={date}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <label>
            Severity
            <select value={severity} onChange={(e) => set(e.target.value)}>
              {["All", "Low", "Moderate", "High"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={category} onChange={(e) => select(e.target.value)}>
              {["All", "Weather", "Maintenance"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="columns">
        <div className="panel">
          <h2>Station notices</h2>
          {!events.length && (
            <p>{network.error?.message || "No matching notices"}</p>
          )}
          {events.map((e) => (
            <div key={e.title} className="alt">
              <strong className={e.severity}>
                {e.severity} · {e.category}
              </strong>
              <h3>{e.title}</h3>
              <p>
                {e.code} · {clock(e.start)} – {clock(e.end)} ·{" "}
                {e.end < Date.now() / 60000
                  ? "Resolved"
                  : e.start > Date.now() / 60000
                    ? "Upcoming"
                    : "Active"}
              </p>
              {state.journeys
                .filter((j) =>
                  j.route.legs.some((l) =>
                    l.stops.some(
                      (s) =>
                        s.code === e.code &&
                        (s.eta ?? s.scheduled) >= e.start &&
                        (s.eta ?? s.scheduled) <= e.end,
                    ),
                  ),
                )
                .map((j) => (
                  <Link key={j.id} to={"/journeys/" + j.id}>
                    Affected journey · {j.query.origin} →{" "}
                    {j.query.destination}{" "}
                  </Link>
                ))}
            </div>
          ))}
          <small>
            Demo notices · {network.data && stamp(network.data.updated)}
          </small>
        </div>
        <aside className="panel">
          <MapView
            codes={Object.keys(net.stations)}
            hour={8}
            highlight={events.map((e) => e.code)}
          />
          <p>Orange markers indicate matching notices.</p>
        </aside>
      </div>
    </div>
  );
}
export function Notifications() {
  const { state, run } = useApp();
  const ack = (id: string) =>
    run(async () => {
      await api("notifications/" + id, undefined, "PATCH");
    });
  return (
    <div className="wrap page narrow">
      <div className="split">
        <h1>Notifications</h1>
        <button
          disabled={!state.alerts.some((a) => !a.read)}
          onClick={() => ack("all")}
        >
          <Check />
          Mark all read
        </button>
      </div>
      {!state.alerts.length && (
        <p>
          No notifications yet. <Link to="/plan">Plan a journey</Link>
        </p>
      )}
      {state.alerts.map((a) => (
        <article className="panel" key={a.id}>
          <div className="split">
            <h3 className={a.level}>
              <Bell />
              {a.reason}
            </h3>
            <small>{stamp(a.at)}</small>
          </div>
          <p>{a.message}</p>
          <div className="split">
            <span>
              <Link to={"/journeys/" + a.journey}>View journey</Link>
              {a.mode && <small className="badge">{a.mode}</small>}
            </span>
            {!a.read ? (
              <button onClick={() => ack(a.id)}>Mark read</button>
            ) : (
              <small>Read</small>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
export function Account() {
  const register = useLocation().pathname === "/register";
  const { run, busy, state } = useApp();
  const cognito = useQuery({ queryKey: ["health"], queryFn: getHealth }).data
    ?.cognito;
  return (
    <div className="wrap page auth panel">
      <h1>{register ? "Create account" : "Sign in"}</h1>
      <p>
        {cognito
          ? "Accounts are managed by Amazon Cognito. "
          : "Local development accounts. "}
        Use a demo username. Accounts and guest journeys are separate.
      </p>
      <section className="judge">
        <h2>
          <Gavel />
          Judging Fog Mode?
        </h2>
        <p>
          Open a private demo workspace with a monitored two-train journey. No
          password, separate from other visitors, deleted after 24 hours.
        </p>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await authenticate("demo");
              location.assign("/journeys");
            })
          }
        >
          Start judge demo
        </button>
      </section>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            await authenticate(register ? "register" : "login", body);
            location.assign("/settings");
          });
        }}
      >
        <label>
          Username
          <input
            name="username"
            autoComplete="username"
            pattern="[a-zA-Z0-9._\-]{3,32}"
            required
          />
        </label>
        <label>
          Password · 10 characters minimum
          <input
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            type="password"
            minLength={10}
            maxLength={100}
            required
          />
        </label>
        {!state.name && !!state.journeys.length && (
          <p>Signing in will end access to these guest journeys.</p>
        )}
        <button disabled={busy} className="primary">
          {register ? "Register" : "Sign in"}
        </button>
      </form>
      <Link to={register ? "/login" : "/register"}>
        {register ? "Already registered? Sign in" : "Create an account"}
      </Link>
    </div>
  );
}
export function Settings() {
  const { state, run, notify, busy } = useApp();
  const [p, set] = useState(state.preferences);
  return (
    <div className="wrap page narrow">
      <h1>Account and settings</h1>
      <section className="panel split">
        <h2>
          <UserRound />
          {state.name || "Guest · 24-hour session"}
        </h2>
        {state.name ? (
          <button
            onClick={() =>
              run(async () => {
                await api("session", undefined, "DELETE");
                signOut();
                location.assign("/");
              })
            }
          >
            <LogOut />
            Sign out
          </button>
        ) : (
          <Link className="secondary" to="/login">
            Sign in
          </Link>
        )}
      </section>
      <section className="panel">
        <h2>Transfer preferences</h2>
        <p>Saving recalculates walking time for all your monitored journeys.</p>
        <Preferences p={p} set={(v) => set({ ...p, ...v })} />
        <label className="check">
          <input
            type="checkbox"
            checked={p.alerts}
            onChange={(e) => set({ ...p, alerts: e.target.checked })}
          />
          In-app journey alerts
        </label>
        <Action
          pending={busy}
          failed={
            state.preferences.extra !== p.extra ||
            state.preferences.profile !== p.profile ||
            state.preferences.platform !== p.platform ||
            state.preferences.alerts !== p.alerts
          }
          onClick={() =>
            run(async () => {
              await api("preferences", p, "PATCH");
              notify("Preferences saved");
            })
          }
        >
          Save preferences
        </Action>
      </section>
    </div>
  );
}
