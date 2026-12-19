import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ArrowRight,
  CircleDot,
  Clock3,
  MapPin,
  Radio,
  RefreshCw,
  Route,
  Search,
  Ticket,
  TrainFront,
  Waypoints,
} from "lucide-react";
import { api, duration, mins, pref, stamp, useApp, type Risk } from "./data";
import { Action, Art, Glide, Reveal } from "./interactions";
import { Level } from "./visual";
import { bandLabel, fogColor, fogLabel, type FogStop } from "./fog-forecast";
import { DateField, formatDate } from "./date-field";

const FogMap = lazy(() => import("./fogmap"));

type Station = { name: string; code: string; state?: string };
type TrainHit = {
  trainNo: string;
  trainName: string;
  trainType?: string;
  origin?: string;
  to?: string;
};
type Match = TrainHit & {
  fromStation: string;
  toStation: string;
  fromStationName: string;
  toStationName: string;
  arrival: string;
  departure: string;
  durationMin: number | null;
  distance: number | null;
  halts: number | null;
  fromStationDayOffset: number | null;
  toStationDayOffset: number | null;
  classes: string[];
  runningDays: string[];
};
type Call = Station & {
  arrival: string | null;
  departure: string | null;
  dayOffset: number;
  arrivalDayOffset: number | null;
  haltMinutes: number | null;
  distanceKm: number | null;
  lat: number | null;
  lng: number | null;
};
type Schedule = TrainHit & {
  originCode: string;
  destinationCode: string;
  totalDistance: number | null;
  runningDays: string[];
  stations: Call[];
  convertedAt: string | null;
};
type Running = {
  trainNumber: string;
  trainName: string;
  currentLocation: string | null;
  locationStatus: string | null;
  currentDelayMin: number | null;
  lastUpdated: string | null;
  updatedAt: string | null;
  totalDistanceKm: number | null;
  totalHalts: number | null;
  stops: {
    stationName: string;
    day: number | null;
    date: string | null;
    arrives: string | null;
    departs: string | null;
    delayMin: number | null;
    status: string | null;
    distanceKm: number | null;
    platform: string | number | null;
  }[];
  service?:
    "Running" | "Cancelled" | "Diverted" | "Rescheduled" | "Not started";
  position?: string;
  ageMin?: number | null;
  stale?: boolean;
  expected?: {
    stationName: string;
    kind: "Reported" | "Expected";
    delay: number | null;
    low: number | null;
    high: number | null;
  }[];
};
type Quote = {
  fares: {
    coach: string;
    className: string;
    totalFare: number;
    breakup: Record<string, number | null>;
  }[];
  category: string;
  quota: string;
};
type Availability = {
  syncedAt: string | null;
  availability: { date: string; status: string; type: string }[];
};
type Estimate = { scheduled: number; eta: number | null; source: string };
type Connection = {
  inbound: Estimate;
  outbound: Estimate;
  risk: Risk;
  scheduledBuffer: number;
};

const params = (o: Record<string, string>) => new URLSearchParams(o).toString();
const shift = (date: string, days: number) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
const validDate = (s: string | null, fallback: string) =>
  s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s))
    ? s
    : fallback;
const numberPattern = /^[0-9]{5}$/;
const options = {
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  staleTime: 110000,
  gcTime: 120000,
};
function useRail<T>(path: string, enabled = true) {
  return useQuery({
    ...options,
    queryKey: ["rail", path],
    queryFn: () => api<T>(path),
    enabled,
  });
}
function Source() {
  return (
    <span className="feed">
      <Radio />
      irctc.dev
    </span>
  );
}
export function StationField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Station;
  onChange: (s: Station) => void;
}) {
  const [text, type] = useState(""),
    [term, submit] = useState(""),
    [open, show] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => submit(text.trim()), 550);
    return () => clearTimeout(t);
  }, [text]);
  const matches = useRail<Station[]>(
    "rail/stations?q=" + encodeURIComponent(term),
    open && term.length >= 2,
  );
  function select(s: Station) {
    onChange(s);
    type("");
    submit("");
    show(false);
  }
  const query = text.trim();
  const showSuggestions = open && query.length >= 2;
  const rows = query === term ? matches.data || [] : [];
  const waiting = query !== term || matches.isFetching;
  return (
    <div
      className="choose"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          show(false);
          type("");
          submit("");
        }
      }}
    >
      <label>
        {label === "From" ? <CircleDot /> : <MapPin />}
        <span>
          {label}
          <input
            ref={input}
            aria-label={label}
            autoComplete="off"
            spellCheck={false}
            value={open ? text : value.name}
            placeholder={value.name || "Name or code"}
            maxLength={48}
            onFocus={() => show(true)}
            onChange={(e) => {
              type(e.target.value);
              show(true);
              onChange({ code: "", name: "" });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur();
              if (e.key === "Enter" && showSuggestions) {
                e.preventDefault();
                const exact = rows.find(
                  (s) =>
                    s.code.toLowerCase() === query.toLowerCase() ||
                    s.name.toLowerCase() === query.toLowerCase(),
                );
                const found =
                  exact ?? (rows.length === 1 ? rows[0] : undefined);
                if (found) {
                  select(found);
                  e.currentTarget.blur();
                }
              }
            }}
          />
        </span>
        {value.code && <b>{value.code}</b>}
      </label>
      {showSuggestions && (
        <div className="dropdown">
          {rows.map((s, i) => (
            <button type="button" key={s.code + i} onClick={() => select(s)}>
              {s.name}
              <small>{s.code}</small>
            </button>
          ))}
          {!rows.length && (
            <>
              <p role="status">
                {waiting
                  ? "Searching stations…"
                  : matches.error?.message ||
                    "No matching stations. Try a different name or code."}
              </p>
              {!waiting && matches.isError && (
                <button
                  type="button"
                  onClick={() => {
                    input.current?.focus();
                    void matches.refetch();
                  }}
                >
                  Retry station search
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function RailSearch({
  home = false,
  planner = false,
  trackOnly = false,
  pending = false,
  failed = false,
  refresh,
}: {
  home?: boolean;
  planner?: boolean;
  trackOnly?: boolean;
  pending?: boolean;
  failed?: boolean;
  refresh?: () => void;
}) {
  const { net } = useApp(),
    go = useNavigate(),
    [url] = useSearchParams();
  const { id } = useParams();
  const [tab, mode] = useState(
    trackOnly
      ? 1
      : url.has("first") || url.has("connection")
        ? 2
        : url.has("find") || id
          ? 1
          : 0,
  );
  const [day, date] = useState(validDate(url.get("day"), net.day));
  const [secondDay, setSecondDay] = useState(
    validDate(url.get("secondDay"), day),
  );
  const init = (k: string, code: string) => {
    const c = url.get(k) || code;
    return { name: net.stations[c]?.name || c, code: c };
  };
  const [a, from] = useState(init("origin", "NDLS")),
    [b, to] = useState(init("destination", "LKO"));
  const [error, warn] = useState("");
  function route(fields: Record<string, string>) {
    const query = params(fields);
    if (!home && query === url.toString()) refresh?.();
    else
      go(
        (tab !== 1 && (planner || (home && !net.demo)) ? "/plan?" : "/train?") +
          query,
      );
  }
  return (
    <form
      className={"finder panel railForm" + (trackOnly ? " track-only" : "")}
      onSubmit={(e) => {
        e.preventDefault();
        warn("");
        const data = new FormData(e.currentTarget);
        if (tab === 0) {
          if (!a.code || !b.code || a.code === b.code) {
            warn("Select two different stations from the search results.");
            return;
          }
          route({ origin: a.code, destination: b.code, day });
        } else if (tab === 1)
          route({ find: String(data.get("find")).trim(), day });
        else
          route({
            first: String(data.get("first")),
            second: String(data.get("second")),
            station: String(data.get("station")).toUpperCase().trim(),
            day,
            secondDay: String(data.get("secondDay")),
          });
      }}
    >
      <div className="finderHead">
        <Glide
          value={tab}
          onChange={(k) => {
            mode(k);
            warn("");
          }}
          label="Train lookup"
          items={[
            <>
              <Route />
              Find trains
            </>,
            <>
              <TrainFront />
              Track train
            </>,
            <>
              <Waypoints />
              Connection
            </>,
          ]}
        />
        <Source />
      </div>
      <div
        className={
          tab === 2
            ? "fields transferForm"
            : "searchbar " + (tab === 1 ? "byNumber" : "")
        }
      >
        {tab === 0 ? (
          <>
            <StationField label="From" value={a} onChange={from} />
            <button
              type="button"
              className="swap"
              aria-label="Swap stations"
              onClick={() => {
                from(b);
                to(a);
              }}
            >
              <ArrowLeftRight />
            </button>
            <StationField label="To" value={b} onChange={to} />
          </>
        ) : tab === 1 ? (
          <label className="date trainName">
            <TrainFront />
            <span>
              Train name or number
              <input
                name="find"
                autoComplete="off"
                required
                minLength={2}
                maxLength={48}
                placeholder="12557 or Sapt Kranti"
                defaultValue={url.get("find") || id || ""}
              />
            </span>
          </label>
        ) : (
          <>
            <label>
              First train
              <input
                name="first"
                pattern="[0-9]{5}"
                inputMode="numeric"
                required
                defaultValue={url.get("first") || ""}
                placeholder="5 digits"
              />
            </label>
            <label>
              Second train
              <input
                name="second"
                pattern="[0-9]{5}"
                required
                defaultValue={url.get("second") || ""}
                inputMode="numeric"
                placeholder="5 digits"
              />
            </label>
            <label>
              Change at
              <input
                name="station"
                required
                pattern="[a-zA-Z0-9]{1,6}"
                defaultValue={url.get("station") || ""}
                placeholder="Station code"
              />
            </label>
          </>
        )}
        <DateField
          label={
            ["Boarding date", "Train start date", "First train starts"][tab]
          }
          value={day}
          min={shift(net.day, -3)}
          max={shift(net.day, 120)}
          onChange={(e) => date(e.target.value)}
          required
        />
        {tab === 2 && (
          <DateField
            name="secondDay"
            label="Second train starts"
            value={secondDay}
            min={shift(net.day, -3)}
            max={shift(net.day, 120)}
            onChange={(e) => setSecondDay(e.target.value)}
            required
          />
        )}
        <Action pending={pending} failed={failed}>
          <Search />
          {["Search trains", "Find train", "Check transfer"][tab]}
        </Action>
      </div>
      {error && (
        <p className="Critical" role="alert">
          {error}
        </p>
      )}
      {tab === 2 && (
        <small>
          Use each train’s origin date. Connection checks use your saved walking
          preferences.
        </small>
      )}
    </form>
  );
}

function RunDays({ days }: { days: string[] }) {
  return (
    <div className="week" aria-label={"Runs " + days.join(", ")}>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
        <span key={d} title={d} data-on={days.includes(d)}>
          {d.slice(0, 2)}
        </span>
      ))}
    </div>
  );
}

function Between({ rows, day }: { rows: Match[]; day: string }) {
  const [sort, set] = useState("Departure");
  const list = [...rows].sort((a, b) =>
    sort === "Duration"
      ? (a.durationMin ?? Infinity) - (b.durationMin ?? Infinity)
      : (a.departure || "").localeCompare(b.departure || ""),
  );
  return (
    <>
      <div className="split">
        <h2>{rows.length} scheduled trains</h2>
        <select
          aria-label="Sort services"
          value={sort}
          onChange={(e) => set(e.target.value)}
        >
          <option>Departure</option>
          <option>Duration</option>
        </select>
      </div>
      <p>
        Timetable for {formatDate(day)}. Check running status before departure.
      </p>
      {list.map((r, i) => (
        <article className="railRow panel" key={r.trainNo + i}>
          <div>
            <strong className="number">{r.trainNo}</strong>
            <h3>{r.trainName}</h3>
            <small>
              {r.trainType} · {r.distance ?? "—"} km · {r.halts ?? "—"} halts
            </small>
          </div>
          <div className="railTimes">
            <div>
              <strong>{r.departure || "—"}</strong>
              <small>{r.fromStation}</small>
            </div>
            <div className="track">
              {r.durationMin == null ? "—" : duration(r.durationMin)}
              <div>
                <i />
              </div>
              {r.toStationDayOffset != null &&
              r.fromStationDayOffset != null &&
              r.toStationDayOffset > r.fromStationDayOffset
                ? "Next day"
                : "Scheduled"}
            </div>
            <div>
              <strong>{r.arrival || "—"}</strong>
              <small>{r.toStation}</small>
            </div>
          </div>
          <RunDays days={r.runningDays} />
          <Link
            className="secondary"
            to={
              "/train?" +
              params({
                find: r.trainNo,
                day: shift(day, -(r.fromStationDayOffset || 0)),
                from: r.fromStation,
                to: r.toStation,
              })
            }
          >
            View train <ArrowRight />
          </Link>
        </article>
      ))}
      {!list.length && (
        <p>
          No direct service was returned. Try a different date or station code.
        </p>
      )}
    </>
  );
}

function RoutePlot({ number, day }: { number: string; day: string }) {
  const [selected, select] = useState(0);
  const fog = useRail<{ stops: FogStop[]; source: string; imd: string }>(
    "rail/" + number + "/fog?" + params({ day }),
  );
  if (fog.isLoading)
    return <section className="plot">Loading fog outlook…</section>;
  if (fog.error)
    return (
      <section className="plot" role="alert">
        {fog.error.message}
      </section>
    );
  const stops = fog.data?.stops ?? [];
  if (stops.length < 2) return null;
  const current = stops[Math.min(selected, stops.length - 1)];
  return (
    <section className="plot">
      <div>
        <h3>Fog outlook along the route</h3>
        <p>
          Forecast visibility at each stop around its scheduled time. The dashed
          line joins stations and is approximate, not surveyed track.
        </p>
        <label>
          Station
          <select value={selected} onChange={(e) => select(+e.target.value)}>
            {stops.map((s, i) => (
              <option key={i} value={i}>
                {s.code} · {s.name} · {fogLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <small style={{ color: fogColor[current.level] }}>
          {bandLabel[current.level]} · {fogLabel(current)} ·{" "}
          {formatDate(current.time.slice(0, 10))} {current.time.slice(11)} IST
        </small>
        <small>
          {fog.data?.source} · Not an official warning. Weather data by{" "}
          <a href="https://open-meteo.com/">Open-Meteo</a> (
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
          ). Check{" "}
          <a href={fog.data?.imd} target="_blank" rel="noreferrer">
            IMD district warnings
          </a>
          .
        </small>
      </div>
      <Suspense fallback={<p role="status">Loading route map…</p>}>
        <FogMap
          stops={stops}
          forecasts={stops}
          selected={selected}
          onSelect={select}
        />
      </Suspense>
    </section>
  );
}
function ScheduleList({ train, day }: { train: Schedule; day: string }) {
  return (
    <div className="panel board">
      <h2>Scheduled route</h2>
      <RoutePlot number={train.trainNo} day={day} />
      <div className="railStop head">
        <span>Station</span>
        <span>Arrival</span>
        <span>Departure</span>
        <span>Halt</span>
        <span>Distance</span>
      </div>
      {train.stations.map((s, i) => (
        <div className="railStop" key={s.code + i}>
          <div>
            <strong>{s.name}</strong>
            <small>
              {s.code} ·{" "}
              {formatDate(shift(day, s.arrivalDayOffset ?? s.dayOffset))}
            </small>
          </div>
          <span>{s.arrival || "—"}</span>
          <span>
            {s.departure || "—"}
            {s.arrivalDayOffset != null &&
              s.dayOffset > s.arrivalDayOffset &&
              " +1d"}
          </span>
          <small>{s.haltMinutes ? s.haltMinutes + " min" : "—"}</small>
          <small>{s.distanceKm ?? "—"} km</small>
        </div>
      ))}
      {train.convertedAt && (
        <small>
          Timetable version dated {formatDate(train.convertedAt.slice(0, 10))} ·
          Verify service changes.
        </small>
      )}
    </div>
  );
}

function DelayChart({ rows }: { rows: NonNullable<Running["expected"]> }) {
  const shown = rows.filter((r) => r.delay != null);
  if (shown.length < 2) return null;
  const top = Math.max(15, ...shown.map((r) => r.high ?? r.delay ?? 0));
  const w = 100 / rows.length;
  const y = (v: number) => 100 - (Math.max(0, v) / top) * 100;
  return (
    <figure className="delay-chart">
      <figcaption>
        <strong>Delay along the route</strong>
        <span>
          <i className="dot-reported" /> Reported <i className="dot-expected" />{" "}
          Expected range
        </span>
      </figcaption>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        role="img"
        aria-label="Reported and expected delay at each stop"
      >
        {rows.map((r, i) =>
          r.delay == null ? null : r.kind === "Reported" ? (
            <rect
              key={i}
              className="bar-reported"
              x={i * w + w * 0.2}
              width={w * 0.6}
              y={y(r.delay)}
              height={100 - y(r.delay)}
            >
              <title>
                {r.stationName}: {r.delay} min late
              </title>
            </rect>
          ) : (
            <g key={i}>
              <rect
                className="bar-range"
                x={i * w + w * 0.2}
                width={w * 0.6}
                y={y(r.high ?? r.delay)}
                height={Math.max(1, y(r.low ?? r.delay) - y(r.high ?? r.delay))}
              />
              <rect
                className="bar-likely"
                x={i * w + w * 0.2}
                width={w * 0.6}
                y={y(r.delay) - 0.8}
                height={1.6}
              />
              <title>
                {r.stationName}: about {r.delay} min late ({r.low}–{r.high})
              </title>
            </g>
          ),
        )}
      </svg>
      <div className="delay-chart-axis" aria-hidden="true">
        <small>{rows[0].stationName}</small>
        <small>{rows[rows.length - 1].stationName}</small>
      </div>
      <small className="delay-chart-note">
        Expected delays are estimates from the latest report, not official
        predictions. The range widens further down the line.
      </small>
    </figure>
  );
}

function RunningList({ data: r }: { data: Running }) {
  const updated = r.updatedAt ? Date.parse(r.updatedAt) : NaN;
  const old = Number.isFinite(updated) && Date.now() - updated > 3600000;
  const current = r.stops.findIndex((s) => s.status === "current");
  return (
    <section className="panel board">
      <div className="split">
        <h2>Running status</h2>
        <Source />
      </div>
      <div className="report">
        <div>
          <small>{r.locationStatus || "Reported location"}</small>
          <h2>{r.currentLocation || "Unknown"}</h2>
        </div>
        <div>
          <small>Delay</small>
          <h2
            className={
              r.currentDelayMin == null
                ? ""
                : r.currentDelayMin > 0
                  ? "High"
                  : "Low"
            }
          >
            {mins(r.currentDelayMin)}
          </h2>
        </div>
        <div>
          <small>Last update</small>
          {r.lastUpdated || r.updatedAt || "Unavailable"}
        </div>
      </div>
      {r.service && !["Running", "Not started"].includes(r.service) && (
        <p className="service-alert" role="alert">
          <strong>{r.service}.</strong>{" "}
          {r.service === "Cancelled"
            ? "The railway reports this train as cancelled. Look for another train and confirm on NTES."
            : r.service === "Diverted"
              ? "This train is running on a different route. Some stops may be skipped."
              : "This train will start later than its timetable."}
        </p>
      )}
      {(old || r.stale) && (
        <p className="Moderate">
          This report is more than an hour old, so positions and delays may have
          changed.
        </p>
      )}
      {r.position && r.position !== "Reported at a station" && (
        <p className="search-coverage">{r.position}.</p>
      )}
      {r.expected && <DelayChart rows={r.expected} />}
      {current >= 0 && (
        <progress
          aria-label="Reported route progress"
          max={r.stops.length}
          value={current + 1}
        />
      )}
      <p>
        Reported and upcoming times · {r.stops.length} entries ·{" "}
        {r.totalDistanceKm ?? "—"} km. Running reports can include extra stops.
      </p>
      <div className="railStop head">
        <span>Station</span>
        <span>Arrival</span>
        <span>Departure</span>
        <span>Delay</span>
        <span>Distance</span>
      </div>
      {r.stops.map((s, i) => (
        <div
          key={i}
          className={"railStop " + (s.status === "current" ? "here" : "")}
        >
          <div>
            <strong>{s.stationName}</strong>
            <small>
              {s.date || "—"} · {s.status || "Unknown"}
              {s.platform != null && " · PF " + s.platform}
            </small>
          </div>
          <span>{s.arrives || "—"}</span>
          <span>{s.departs || "—"}</span>
          {r.expected?.[i]?.kind === "Expected" &&
          r.expected[i].delay != null ? (
            <small className="expected-delay" title="Estimate">
              ≈ {mins(r.expected[i].delay)}
              <span>
                {r.expected[i].low}–{r.expected[i].high} min
              </span>
            </small>
          ) : (
            <small className={s.delayMin && s.delayMin > 0 ? "High" : ""}>
              {mins(s.delayMin)}
            </small>
          )}
          <small>{s.distanceKm ?? "—"} km</small>
        </div>
      ))}
    </section>
  );
}

function Fares({ train, day }: { train: Schedule; day: string }) {
  const [url] = useSearchParams(),
    { net } = useApp();
  const stops = train.stations;
  const [from, setFrom] = useState(() =>
    Math.max(
      0,
      stops.slice(0, -1).findIndex((s) => s.code === url.get("from")),
    ),
  );
  const [to, setTo] = useState(() => {
    const i = stops.findIndex((s) => s.code === url.get("to"));
    return i > from ? i : stops.length - 1;
  });
  const [request, ask] = useState(""),
    [coach, pick] = useState("");
  const segment = params({
    origin: stops[from].code,
    destination: stops[to].code,
  });
  const boarding = shift(day, stops[from].dayOffset);
  const earliest = shift(net.day, 1);
  const [date, change] = useState(boarding < earliest ? earliest : boarding);
  const fares = useRail<Quote>(
    "rail/" + train.trainNo + "/fares?" + segment,
    request === segment,
  );
  const seats = useRail<Availability>(
    "rail/" +
      train.trainNo +
      "/seats?" +
      segment +
      "&" +
      params({ coach, day: date }),
    !!coach && !!date,
  );
  function reset(i: number) {
    ask("");
    pick("");
    const d = shift(day, stops[i].dayOffset);
    change(d < earliest ? earliest : d);
  }
  return (
    <section className="panel">
      <h2>Fares & availability</h2>
      <div className="fields">
        <label>
          Board at
          <select
            value={from}
            onChange={(e) => {
              const i = +e.target.value;
              setFrom(i);
              if (to <= i) setTo(stops.length - 1);
              reset(i);
            }}
          >
            {stops.slice(0, -1).map((s, i) => (
              <option key={i} value={i}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Get off at
          <select
            value={to}
            onChange={(e) => {
              setTo(+e.target.value);
              reset(from);
            }}
          >
            {stops.map(
              (s, i) =>
                i > from && (
                  <option key={i} value={i}>
                    {s.code} · {s.name}
                  </option>
                ),
            )}
          </select>
        </label>
        <Action
          pending={fares.isFetching}
          failed={fares.isError}
          onClick={() => (request === segment ? fares.refetch() : ask(segment))}
        >
          <Ticket />
          Check fares
        </Action>
      </div>
      <p>
        General quota · Provider quotes can change. Confirm prices and seats
        with the railway.
      </p>
      {request === segment && (
        <Reveal loading={fares.isLoading}>
          {fares.error ? (
            <p role="alert">{fares.error.message}</p>
          ) : (
            fares.data && (
              <>
                <div className="fields">
                  <DateField
                    label="Future boarding date"
                    value={date}
                    min={earliest}
                    required
                    onChange={(e) => {
                      change(e.target.value);
                      pick("");
                    }}
                  />
                </div>
                {fares.data.fares.length === 0 && (
                  <p>No fares available for this segment.</p>
                )}
                {fares.data.fares.map((f) => (
                  <div key={f.coach} className="split alt">
                    <div>
                      <strong>
                        {f.coach} · {f.className} · ₹{f.totalFare}
                      </strong>
                      <details>
                        <summary>Fare breakdown</summary>
                        {Object.entries(f.breakup).map(
                          ([k, v]) =>
                            v != null && (
                              <small key={k}>
                                {k.replace(/([A-Z])/g, " $1")} ₹{v}
                              </small>
                            ),
                        )}
                      </details>
                    </div>
                    <Action
                      className="secondary"
                      pending={coach === f.coach && seats.isFetching}
                      failed={seats.isError}
                      disabled={!date || date < earliest}
                      onClick={() =>
                        coach === f.coach ? seats.refetch() : pick(f.coach)
                      }
                    >
                      Check {f.coach} seats
                    </Action>
                  </div>
                ))}
                {coach && (
                  <Reveal loading={seats.isLoading}>
                    <h3>{coach} · Seat availability</h3>
                    {seats.error ? (
                      <p role="alert">{seats.error.message}</p>
                    ) : (
                      seats.data && (
                        <>
                          {seats.data.syncedAt && (
                            <p>
                              Synced{" "}
                              {stamp(Date.parse(seats.data.syncedAt) / 1000)}{" "}
                              IST
                            </p>
                          )}
                          {!seats.data.availability.length && (
                            <p>No availability returned.</p>
                          )}
                          {seats.data.availability.map((s) => (
                            <div className="alt split" key={s.date}>
                              {formatDate(s.date)}
                              <strong
                                className={
                                  s.type === "AVAILABLE" ? "Low" : "Moderate"
                                }
                              >
                                {s.status}
                              </strong>
                            </div>
                          ))}
                        </>
                      )
                    )}
                  </Reveal>
                )}
              </>
            )
          )}
        </Reveal>
      )}
    </section>
  );
}

function Details({ train, day }: { train: Schedule; day: string }) {
  const { net } = useApp();
  const [tab, change] = useState(0);
  const allowed = day <= net.day && day >= shift(net.day, -3);
  const live = useRail<Running>(
    "live/" + train.trainNo + "?day=" + day,
    tab === 1 && allowed,
  );
  const weekday = new Date(day + "T00:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  return (
    <>
      <section className="panel trainProfile">
        <Art kind="train" />
        <div>
          <span className="number">{train.trainNo}</span> {train.trainType}
          <h2>{train.trainName}</h2>
          <strong>
            {train.originCode} → {train.destinationCode} ·{" "}
            {train.totalDistance ?? "—"} km · {train.stations.length} stops
          </strong>
          <small>
            Start date {formatDate(day)} · {weekday}
          </small>
        </div>
        <RunDays days={train.runningDays} />
      </section>
      {!!train.runningDays.length && !train.runningDays.includes(weekday) && (
        <p role="alert" className="Moderate">
          No scheduled departure on this weekday. Choose another start date.
        </p>
      )}
      <div className="sectionTabs">
        <Glide
          label="Train information"
          value={tab}
          onChange={change}
          items={[
            <>
              <Clock3 />
              Schedule
            </>,
            <>
              <Radio />
              Running
            </>,
            <>
              <Ticket />
              Fares & seats
            </>,
          ]}
        />
      </div>
      {tab === 0 ? (
        <ScheduleList train={train} day={day} />
      ) : tab === 2 ? (
        <Fares train={train} day={day} />
      ) : !allowed ? (
        <p>
          Use a train start date from today or the previous three days for
          running status.
        </p>
      ) : (
        <>
          <Action
            className="secondary refresh"
            pending={live.isFetching}
            failed={live.isError}
            onClick={() => live.refetch()}
          >
            <RefreshCw />
            Refresh report
          </Action>
          <small>Reports are cached for two minutes.</small>
          <Reveal loading={live.isLoading}>
            {live.error ? (
              <p role="alert">{live.error.message}</p>
            ) : (
              live.data && <RunningList data={live.data} />
            )}
          </Reveal>
        </>
      )}
    </>
  );
}

function Comparison({ data: c }: { data: Connection }) {
  const { state } = useApp();
  return (
    <section className="panel risk">
      <div className="split">
        <h2>Transfer at {c.risk.station}</h2>
        <Level r={c.risk} />
      </div>
      <p>{c.risk.action}</p>
      <div className="stats">
        <div>
          <small>Schedule buffer</small>
          {mins(c.scheduledBuffer)}
        </div>
        <div>
          <small>Estimated walk</small>
          {c.risk.transfer} min
        </div>
        <div className={c.risk.level}>
          <small>Live buffer</small>
          {mins(c.risk.buffer)}
        </div>
      </div>
      {[c.inbound, c.outbound].map((s, i) => (
        <div className="split alt" key={i}>
          <div>
            <strong>
              {i ? "Departure" : "Arrival"} · {stamp(s.scheduled * 60)}
            </strong>
            <small>Scheduled</small>
          </div>
          <div>
            {s.eta == null ? "Live time unavailable" : stamp(s.eta * 60)}
            <small>{s.source}</small>
          </div>
        </div>
      ))}
      <p>
        One-time check · {state.preferences.profile} · {c.risk.platform}{" "}
        platforms. The walk and risk score are heuristic. Unprofiled stations
        use 18 minutes across platforms or 25 when unknown, plus your allowance.
      </p>
      <Link to="/settings">Adjust walking preferences</Link>
    </section>
  );
}

export function RailUnavailable() {
  return (
    <div className="panel">
      <h2>Train information unavailable</h2>
      <p>
        A connected railway provider is required to search timetables and
        running reports.
      </p>
      <a href="https://enquiry.indianrail.gov.in/ntes/">
        Check trains on NTES ↗
      </a>
    </div>
  );
}

export function RailDesk({ planner = false }: { planner?: boolean }) {
  const [url] = useSearchParams(),
    { net, state } = useApp();
  const { id } = useParams();
  const number = url.get("find")?.trim() || id || "",
    day = validDate(url.get("day"), net.day);
  const origin = url.get("origin") || "",
    destination = url.get("destination") || "";
  const query = {
    first: url.get("first"),
    second: url.get("second"),
    station: url.get("station"),
    firstDay: day,
    secondDay: url.get("secondDay"),
    preferences: pref(state.preferences),
  };
  const pair = useQuery({
    ...options,
    queryKey: ["comparison", query],
    queryFn: () => api<Connection>("rail/connection", query),
    enabled: !!query.first,
  });
  const schedule = useRail<Schedule>(
    "rail/" + encodeURIComponent(number) + "/schedule",
    !query.first && !origin && numberPattern.test(number),
  );
  const names = useRail<TrainHit[]>(
    "rail/names?q=" + encodeURIComponent(number),
    !query.first && !origin && !!number && !numberPattern.test(number),
  );
  const trains = useRail<Match[]>(
    "rail/between?" + params({ origin, destination, day }),
    !query.first && !!origin && !!destination,
  );
  const result = query.first
    ? pair
    : origin
      ? trains
      : number
        ? numberPattern.test(number)
          ? schedule
          : names
        : null;
  return (
    <>
      <RailSearch
        key={url.toString()}
        planner={planner}
        trackOnly={!net.demo && !origin && !query.first}
        pending={!!result?.isFetching}
        failed={result?.isError}
        refresh={() => result?.refetch()}
      />
      {!result ? (
        <div className="panel trainProfile">
          <Art kind="train" />
          <div>
            <h2>Follow a train from its first stop</h2>
            <p>
              Enter a train name or number to see its timetable and latest
              running report.
            </p>
          </div>
        </div>
      ) : (
        <Reveal loading={result.isLoading} lines={5}>
          {result.error ? (
            <div className="panel" role="alert">
              {result.error.message}{" "}
              <button onClick={() => result.refetch()}>Retry</button>
            </div>
          ) : pair.data ? (
            <Comparison data={pair.data} />
          ) : trains.data ? (
            <Between rows={trains.data} day={day} />
          ) : schedule.data ? (
            <Details
              key={schedule.data.trainNo + day}
              train={schedule.data}
              day={day}
            />
          ) : (
            names.data && (
              <>
                <h2>{names.data.length} matching trains</h2>
                {!names.data.length && (
                  <p>Try a different name or train number.</p>
                )}
                {names.data.map((t) => (
                  <Link
                    className="panel split journey"
                    key={t.trainNo}
                    to={"/train?" + params({ find: t.trainNo, day })}
                  >
                    <span className="number">{t.trainNo}</span>
                    <strong>{t.trainName}</strong>
                    <span>
                      {t.origin} → {t.to}
                    </span>
                    <ArrowRight />
                  </Link>
                ))}
              </>
            )
          )}
        </Reveal>
      )}
      <p className="providerNote">
        Times in IST. Confirm travel on{" "}
        <a href="https://enquiry.indianrail.gov.in/ntes/">NTES</a>.
      </p>
    </>
  );
}
