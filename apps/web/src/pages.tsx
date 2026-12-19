import { lazy, Suspense, useMemo, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  FlaskConical,
  Bell,
  BellRing,
  Check,
  CloudFog,
  Gavel,
  LogOut,
  TrainFront,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import {
  api,
  authenticate,
  getHealth,
  signOut,
  clock,
  stamp,
  useApp,
  useNetwork,
  useStationWeather,
  type Train,
} from "./data";
import { MapView, Timeline } from "./visual";
import { Preferences } from "./planner";
import { RailDesk, RailUnavailable } from "./rail";
import { Glide, Action, Reveal, Art } from "./interactions";
import { DateField, formatDate } from "./date-field";
import { bandLabel, fogColor, visibilityBand } from "./fog-forecast";
import { useBrowserAlerts } from "./notify";

const StationWeatherMap = lazy(() => import("./fogmap"));
export function Tracker() {
  const { net } = useApp(),
    { id } = useParams(),
    [url] = useSearchParams();
  const live = net.live && !id && !url.has("demo");
  const go = useNavigate();
  return (
    <div className="wrap page">
      <div className="split travel-heading">
        <div>
          <h1>Track a train</h1>
          <p>
            See its timetable, last reported stop, and weather along the route.
          </p>
        </div>
        {net.demo && net.live && (
          <Glide
            label="Tracker source"
            value={live ? 0 : 1}
            onChange={(i) => go(i ? "/train?demo=" : "/train")}
            items={["Train search", "Demo timetable"]}
          />
        )}
      </div>
      {!net.demo ? (
        net.live ? (
          <RailDesk />
        ) : (
          <RailUnavailable />
        )
      ) : live ? (
        <RailDesk />
      ) : (
        <DemoTracker key={url.toString()} />
      )}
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
            <DateField
              label="Service date"
              value={date}
              onChange={(e) => day(e.target.value)}
            />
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
const legendBands = [
  ["very_dense", "Under 50 m"],
  ["dense", "50–199 m"],
  ["moderate", "200–499 m"],
  ["shallow", "500–999 m"],
  ["clear", "1 km or more"],
  ["unknown", "Unavailable"],
] as const;
const twoDigit = (h: number) => h.toString().padStart(2, "0") + ":00";
const metres = (v: number) =>
  v >= 1000 ? (v / 1000).toFixed(1) + " km" : v + " m";

export function WeatherPage() {
  const { net, state } = useApp();
  const [url] = useSearchParams();
  const [hour, set] = useState(() =>
    Math.min(
      23,
      +new Date().toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        hour12: false,
      }) || 7,
    ),
  );
  const [code, pick] = useState(""),
    [jid, choose] = useState(url.get("journey") || ""),
    [measure, setMeasure] = useState<"visibility" | "temp">("visibility");
  const live = useStationWeather();
  const j = state.journeys.find((j) => j.id === jid);
  const useLive = !j && !!live.data?.stations.length;
  const weather = useLive ? live.data!.weather : net.weather;
  const stations = useMemo(() => {
    if (useLive)
      return live.data!.stations.map((s) => ({
        code: s.code,
        name: s.name,
        lat: s.lat,
        lng: s.lon,
        personal: s.personal,
      }));
    const codes = j
      ? [...new Set(j.route.legs.flatMap((l) => l.stops.map((s) => s.code)))]
      : Object.keys(net.stations);
    return codes.map((code) => {
      const { name, lat, lon } = net.stations[code];
      return { code, name, lat, lng: lon, personal: !!j };
    });
  }, [useLive, live.data, j, net.stations]);
  const source = useLive ? live.data!.weatherSource : net.weatherSource;
  const codes = stations.map((station) => station.code);
  const forecasts = stations.map(({ code }) => {
    const visibilityM = weather[code]?.[hour]?.visibility ?? null;
    return { visibilityM, level: visibilityBand(visibilityM) };
  });
  const selected = codes.includes(code) ? code : codes[0],
    station = stations.find((s) => s.code === selected),
    w = selected ? weather[selected]?.[hour] : undefined,
    band = visibilityBand(w?.visibility ?? null);
  const mine = stations.filter((s) => s.personal),
    major = stations.filter((s) => !s.personal);
  const row = (s: (typeof stations)[number]) => {
    const v = weather[s.code]?.[hour];
    const level = visibilityBand(v?.visibility ?? null);
    return (
      <li key={s.code}>
        <button
          type="button"
          className="station-row"
          aria-pressed={s.code === selected}
          onClick={() => pick(s.code)}
        >
          <i style={{ background: fogColor[level] }} aria-hidden="true" />
          <span className="station-row-name">
            <span>{s.name}</span>
            <small>{s.code}</small>
          </span>
          <span className="station-row-temp">{v ? v.temp + "°" : ""}</span>
          <strong>{v ? metres(v.visibility) : "—"}</strong>
        </button>
      </li>
    );
  };
  return (
    <div className="wrap page weather-page">
      <header className="travel-heading weather-heading">
        <div>
          <h1>Station weather</h1>
          <p>Hourly visibility at major stations and the ones on your trips.</p>
        </div>
        <p className="weather-source">
          <span className="badge">
            {source === "Open-Meteo"
              ? net.demo && !useLive
                ? "Open-Meteo hourly forecast for each demo station"
                : "Open-Meteo hourly forecast"
              : source === "Mixed"
                ? "Open-Meteo forecast where available, sample values elsewhere"
                : source === "Sample"
                  ? "Sample hourly station values. The live forecast is unavailable"
                  : "Open-Meteo forecasts are currently unavailable"}
          </span>
          {(useLive || net.weatherUpdated) && (
            <span className="weather-fetched">
              Fetched{" "}
              {stamp(useLive ? live.data!.updated : net.weatherUpdated!)}
            </span>
          )}
        </p>
      </header>

      {station && (
        <section className="weather-now panel" aria-live="polite">
          <div className="weather-now-place">
            <small>
              {station.personal ? "On your trips" : "Major station"} ·{" "}
              {twoDigit(hour)} IST
            </small>
            <h2>{station.name}</h2>
          </div>
          {w ? (
            <dl className="weather-now-stats">
              <div>
                <dt>Visibility</dt>
                <dd>{metres(w.visibility)}</dd>
              </div>
              <div>
                <dt>Temperature</dt>
                <dd>{w.temp}°C</dd>
              </div>
              <div>
                <dt>Conditions</dt>
                <dd>
                  <i
                    className="band-dot"
                    style={{ background: fogColor[band] }}
                    aria-hidden="true"
                  />
                  {band === "clear"
                    ? "No fog"
                    : band === "unknown"
                      ? "No forecast"
                      : bandLabel[band].replace(/ \(.*\)/, "")}
                </dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>
                  {w.source === "Open-Meteo" ? "Open-Meteo forecast" : "Sample"}
                </dd>
              </div>
            </dl>
          ) : (
            <p>Forecast unavailable for this station and hour.</p>
          )}
          {w && w.humidity != null && (
            <dl className="weather-now-more">
              <div>
                <dt>Humidity</dt>
                <dd>{w.humidity}%</dd>
              </div>
              <div>
                <dt>Dew point</dt>
                <dd>
                  {w.dewPoint}°C
                  {w.dewGap != null && (
                    <small>{w.dewGap}° below air temperature</small>
                  )}
                </dd>
              </div>
              <div>
                <dt>Wind</dt>
                <dd>{w.wind} km/h</dd>
              </div>
              <div>
                <dt>Rain</dt>
                <dd>{w.rain ? w.rain + " mm" : "None"}</dd>
              </div>
              <div>
                <dt>Cloud</dt>
                <dd>{w.cloud}%</dd>
              </div>
            </dl>
          )}
          {w?.fogHint && (
            <p
              className="weather-fog-hint"
              data-strong={w.fogHint === "Fog likely"}
            >
              <CloudFog size={18} aria-hidden="true" />
              <span>
                <strong>{w.fogHint}.</strong> The air is close to its dew point
                and the wind is light, which is when fog usually forms.
              </span>
            </p>
          )}
        </section>
      )}

      <div className="weather-grid">
        <section className="panel weather-map-panel">
          <div className="weather-map-head">
            <h2>Visibility at {twoDigit(hour)}</h2>
            {net.demo && state.journeys.length > 0 && (
              <select
                aria-label="Filter by journey"
                value={jid}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Major and my stations</option>
                {state.journeys.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.query.origin} → {t.query.destination} ·{" "}
                    {formatDate(t.query.day)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="hour-slider">
            <input
              aria-label="Forecast hour"
              type="range"
              min={0}
              max={23}
              value={hour}
              onChange={(e) => set(+e.target.value)}
            />
            <div className="hour-ticks" aria-hidden="true">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </div>
          {stations.length > 0 && (
            <Suspense
              fallback={
                <div className="map-skeleton" role="status">
                  Loading station map…
                </div>
              }
            >
              <StationWeatherMap
                stops={stations}
                forecasts={forecasts}
                selected={codes.indexOf(selected)}
                onSelect={(index) => pick(stations[index].code)}
                drawRoute={false}
              />
            </Suspense>
          )}
          <ul className="weather-map-legend" aria-label="Forecast visibility">
            {legendBands.map(([band, label]) => (
              <li key={band}>
                <i style={{ background: fogColor[band] }} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <a className="weather-imd" href="https://mausam.imd.gov.in/">
            Check IMD weather warnings ↗
          </a>
        </section>

        <aside className="weather-side">
          <section className="panel weather-hourly">
            <div className="weather-map-head">
              <h2>
                Hourly {measure === "temp" ? "temperature" : "visibility"}
              </h2>
              <select
                aria-label="Station"
                value={selected}
                onChange={(e) => pick(e.target.value)}
              >
                {stations.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div
              className="journey-filters weather-measure"
              role="group"
              aria-label="Chart"
            >
              <button
                type="button"
                aria-pressed={measure === "visibility"}
                onClick={() => setMeasure("visibility")}
              >
                Visibility
              </button>
              <button
                type="button"
                aria-pressed={measure === "temp"}
                onClick={() => setMeasure("temp")}
              >
                Temperature
              </button>
            </div>
            <div className="chart" data-measure={measure}>
              {selected &&
                weather[selected]?.map((v, h) => {
                  const temps = (weather[selected] ?? [])
                    .filter(Boolean)
                    .map((x) => x!.temp);
                  const lo = Math.min(...temps) - 2,
                    hi = Math.max(...temps);
                  const label =
                    h +
                    ":00 · " +
                    (v
                      ? measure === "temp"
                        ? v.temp + "°C"
                        : v.visibility + " m"
                      : "Unavailable");
                  return (
                    <button
                      key={h}
                      aria-pressed={h === hour}
                      title={label}
                      aria-label={label}
                      onClick={() => set(h)}
                    >
                      <span
                        style={{
                          height: v
                            ? measure === "temp"
                              ? Math.max(
                                  6,
                                  ((v.temp - lo) / (hi - lo || 1)) * 100,
                                ) + "%"
                              : Math.max(4, Math.min(100, v.visibility / 100)) +
                                "%"
                            : 0,
                          background: v
                            ? measure === "temp"
                              ? "var(--warn)"
                              : fogColor[visibilityBand(v.visibility)]
                            : undefined,
                        }}
                      />
                    </button>
                  );
                })}
            </div>
            <div className="chart-axis" aria-hidden="true">
              <small>Midnight</small>
              <small>Noon</small>
              <small>23:00</small>
            </div>
          </section>

          <section className="panel weather-stations">
            {mine.length > 0 && (
              <>
                <h3>{j ? "Stops on this journey" : "Your stations"}</h3>
                <ul>{mine.map(row)}</ul>
              </>
            )}
            {major.length > 0 && (
              <>
                <h3>{useLive ? "Major stations" : "Stations"}</h3>
                <ul>{major.map(row)}</ul>
              </>
            )}
            {useLive && mine.length === 0 && (
              <p className="weather-hint">
                Stations you search or change trains at will appear here.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
export function Disruptions() {
  const { net } = useApp();
  if (net.demo) return <DemoDisruptions />;
  const sources = [
    {
      href: "https://enquiry.indianrail.gov.in/ntes/",
      icon: TrainFront,
      title: "Railway updates on NTES",
      note: "Cancellations, diversions and running status from Indian Railways",
    },
    {
      href: "https://mausam.imd.gov.in/",
      icon: TriangleAlert,
      title: "IMD weather warnings",
      note: "Official fog and cold-wave warnings by district",
    },
  ];
  return (
    <div className="wrap page advisories">
      <header className="travel-heading">
        <h1>Service advisories</h1>
        <p>
          A verified disruption feed isn't available yet. Check these official
          sources before you travel.
        </p>
      </header>
      <ul className="advisory-list">
        {sources.map(({ href, icon: Icon, title, note }) => (
          <li key={href}>
            <a
              className="advisory-row panel"
              href={href}
              target="_blank"
              rel="noreferrer"
            >
              <span className="advisory-icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.75} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{note}</small>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </li>
        ))}
        <li>
          <Link className="advisory-row panel" to="/weather">
            <span className="advisory-icon" aria-hidden="true">
              <CloudFog size={20} strokeWidth={1.75} />
            </span>
            <span>
              <strong>Station visibility forecasts</strong>
              <small>Hourly visibility at major stations and yours</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </div>
  );
}

function DemoDisruptions() {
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
          <DateField
            label="Day"
            value={date}
            onChange={(e) => pick(e.target.value)}
          />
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
  const { net, state, run } = useApp();
  const browser = useBrowserAlerts();
  const ack = (id: string) =>
    run(async () => {
      await api("notifications/" + id, undefined, "PATCH");
    });
  const trips = new Map((state.trips ?? []).map((t) => [t.id, t]));
  return (
    <div className="wrap page narrow notifications-page">
      <header className="travel-heading split">
        <div>
          <h1>Notifications</h1>
          <p>Changes to the connections you watch, newest first.</p>
        </div>
        <button
          disabled={!state.alerts.some((a) => !a.read)}
          onClick={() => ack("all")}
        >
          <Check />
          Mark all read
        </button>
      </header>
      {browser.permission === "default" && (
        <div className="panel browser-alerts">
          <BellRing />
          <p>
            <strong>Get alerts outside this tab.</strong> Your browser can show
            a pop-up when a watched connection gets riskier.
          </p>
          <button className="primary" onClick={() => void browser.ask()}>
            Allow browser alerts
          </button>
        </div>
      )}
      {browser.permission === "denied" && (
        <p className="search-coverage">
          Browser alerts are blocked for this site. You can allow them in your
          browser’s site settings.
        </p>
      )}
      {!state.alerts.length && (
        <div className="panel empty-state">
          <span className="art" aria-hidden="true">
            <Bell strokeWidth={1.75} />
          </span>
          <h2>No notifications yet</h2>
          <p>
            {net.demo
              ? "Missed-connection and fog alerts for your journeys will show up here."
              : "Watch a connection between two booked trains and alerts about it will show up here."}
          </p>
          <Link to={net.demo ? "/plan" : "/plan?connection=1"}>
            {net.demo ? "Plan a journey →" : "Check a connection →"}
          </Link>
        </div>
      )}
      {state.alerts.map((a) => {
        const trip = trips.get(a.journey);
        return (
          <article className="panel notice" data-read={a.read} key={a.id}>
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
                <Link to={trip ? "/journeys" : "/journeys/" + a.journey}>
                  {trip
                    ? trip.first +
                      " → " +
                      trip.second +
                      " at " +
                      (trip.stationName ?? trip.station)
                    : "View journey"}
                </Link>
                {a.mode && <small className="badge">{a.mode}</small>}
              </span>
              {!a.read ? (
                <button onClick={() => ack(a.id)}>Mark read</button>
              ) : (
                <small>Read</small>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
export function Account() {
  const register = useLocation().pathname === "/register";
  const { net, run, busy, state } = useApp();
  const cognito = useQuery({ queryKey: ["health"], queryFn: getHealth }).data
    ?.cognito;
  return (
    <div className="wrap page auth-page">
      <header className="travel-heading">
        <h1>{register ? "Create account" : "Sign in"}</h1>
        <p>
          {register
            ? "Keep your stations, trips and walking preferences between visits."
            : "Pick up your stations, trips and walking preferences."}
        </p>
      </header>
      <div className="auth panel">
        <p className="auth-note">
          {cognito
            ? "Accounts are managed by Amazon Cognito. "
            : "Local development accounts. "}
          {net.demo &&
            "Use a demo username. Accounts and guest journeys are separate."}
        </p>
        {net.demo && (
          <section className="judge">
            <h2>
              <Gavel />
              Judging Rail Relay?
            </h2>
            <p>
              Open a private demo workspace with a monitored two-train journey.
              No password, separate from other visitors, deleted after 24 hours.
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
        )}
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
    </div>
  );
}
export function Settings() {
  const { net, state, run, notify, busy } = useApp();
  const [p, set] = useState(state.preferences);
  return (
    <div className="wrap page settings-page">
      <header className="travel-heading">
        <h1>Account and settings</h1>
        <p>
          {state.name
            ? "Your sign-in and the walking time Rail Relay allows at each change."
            : "Sign in, or try the what-if simulator without an account."}
        </p>
      </header>
      <section className="panel account-row">
        <span className="account-avatar" aria-hidden="true">
          {state.name?.[0]?.toUpperCase() || <UserRound size={22} />}
        </span>
        <div>
          <h2>{state.name || "Guest"}</h2>
          <small>
            {state.name
              ? "Signed in. Your stations and preferences are saved to this account."
              : "24-hour guest session. Sign in to keep your stations and preferences."}
          </small>
        </div>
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
      <section className="panel account-row whatif-entry">
        <span className="account-avatar" aria-hidden="true">
          <FlaskConical size={22} />
        </span>
        <div>
          <h2>What if a train runs late?</h2>
          <small>
            Try delays, fog and platform changes on two trains and see how your
            chance of making the change moves. No account needed.
          </small>
        </div>
        <Link className="secondary" to="/what-if">
          Open what if
        </Link>
      </section>
      {state.name && (
        <section className="panel">
          <h2>Transfer preferences</h2>
          <p>
            {net.demo
              ? "Saving recalculates walking time for all your monitored journeys."
              : "Your connection checks use these walking preferences."}
          </p>
          <Preferences p={p} set={(v) => set({ ...p, ...v })} />
          {net.demo && (
            <label className="check">
              <input
                type="checkbox"
                checked={p.alerts}
                onChange={(e) => set({ ...p, alerts: e.target.checked })}
              />
              In-app journey alerts
            </label>
          )}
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
      )}
    </div>
  );
}
