import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  CircleDot,
  MapPin,
  Search,
  TrainFront,
  Waypoints,
  Radio,
  Ticket,
  ArrowRight,
  Play,
  ShieldCheck,
  CloudFog,
  Route as RouteIcon,
  Plus,
  X,
} from "lucide-react";
import {
  api,
  defaults,
  clock,
  stamp,
  duration,
  mins,
  pref,
  useApp,
  weakest,
  type Search as Criteria,
  type Trip,
  type Pref,
  type Journey,
} from "./data";
import { RailDesk, RailSearch, RailUnavailable } from "./rail";
import { DateField } from "./date-field";
import { Action, Art, Glide, Reveal } from "./interactions";
import { MapView } from "./visual";
function Station({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
}) {
  const { net } = useApp();
  const [text, edit] = useState(""),
    [active, focus] = useState(false);
  const matches = Object.entries(net.stations).filter(([k, v]) =>
    (k + " " + v.name).toLowerCase().includes(text.trim().toLowerCase()),
  );
  return (
    <div
      className="choose"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          focus(false);
          edit("");
        }
      }}
    >
      <label>
        {label === "From" ? <CircleDot /> : <MapPin />}
        <span>
          {label}
          <input
            autoComplete="off"
            aria-label={label}
            value={active ? text : net.stations[value]?.name || ""}
            placeholder={net.stations[value]?.name || "Station or code"}
            onFocus={() => focus(true)}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur();
              if (e.key === "Enter") {
                e.preventDefault();
                if (text.trim() && matches.length) set(matches[0][0]);
                e.currentTarget.blur();
              }
            }}
          />
        </span>
        <b>{value}</b>
      </label>
      {active && (
        <div className="dropdown">
          {matches.map(([k, v]) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                set(k);
                focus(false);
                edit("");
              }}
            >
              {v.name}
              <small>{k}</small>
            </button>
          ))}
          {!matches.length && <p>No matching demo station</p>}
        </div>
      )}
    </div>
  );
}
export function Preferences({ p, set }: { p: Pref; set: (v: Pref) => void }) {
  const { net } = useApp();
  return (
    <div className="fields">
      <label>
        Passenger
        <select
          value={p.profile}
          onChange={(e) => set({ ...p, profile: e.target.value })}
        >
          {Object.keys(net.profiles).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Platforms
        <select
          value={p.platform}
          onChange={(e) => set({ ...p, platform: e.target.value })}
        >
          {["Reported", "Same", "Different", "Unknown"].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Extra walking time (min)
        <input
          type="number"
          min={0}
          max={90}
          value={p.extra}
          onChange={(e) =>
            set({ ...p, extra: Math.max(0, Math.min(90, +e.target.value)) })
          }
        />
      </label>
    </div>
  );
}
function Finder({
  initial,
  home = false,
}: {
  initial: Criteria;
  home?: boolean;
}) {
  const [q, update] = useState(initial),
    navigate = useNavigate();
  const { net } = useApp();
  function set(part: Partial<Criteria>) {
    update({ ...q, ...part });
  }
  const booked = q.trains.length > 0;
  return (
    <form
      className="panel finder"
      onSubmit={(e) => {
        e.preventDefault();
        navigate("/plan?" + params(q));
      }}
    >
      <div className="finderHead">
        <Glide
          label="Journey type"
          value={booked ? 1 : 0}
          onChange={(i) =>
            set(
              i
                ? { trains: ["10101", "10202"], via: ["CNB"] }
                : { trains: [], via: [] },
            )
          }
          items={[
            <>
              <RouteIcon />
              Plan a journey
            </>,
            <>
              <Ticket />
              Monitor a booking
            </>,
          ]}
        />
        <span className="feed">
          <Waypoints />
          Demo timetable
        </span>
      </div>
      <div className="searchbar">
        <Station
          label="From"
          value={q.origin}
          set={(origin) => set({ origin })}
        />
        <button
          type="button"
          className="swap"
          aria-label="Swap stations"
          onClick={() => set({ origin: q.destination, destination: q.origin })}
        >
          <ArrowLeftRight />
        </button>
        <Station
          label="To"
          value={q.destination}
          set={(destination) => set({ destination })}
        />
        <DateField
          label="Journey date"
          min={net.day}
          max="2099-12-31"
          value={q.day}
          onChange={(e) => set({ day: e.target.value })}
          required
        />
        <button className="primary">
          <Search />
          {booked ? "Check trains" : "Search journeys"}
        </button>
      </div>
      {booked && (
        <>
          <p>Use demo train numbers only. No ticket or PNR required.</p>
          <datalist id="services">
            {Object.entries(net.services).map(([id, s]) => (
              <option key={id} value={id}>
                {s.name}
              </option>
            ))}
          </datalist>
          {q.trains.map((n, i) => (
            <div className="fields" key={i}>
              <label>
                Train {i + 1}
                <input
                  required
                  list="services"
                  pattern="[0-9]{5}"
                  value={n}
                  onChange={(e) =>
                    set({
                      trains: q.trains.map((t, k) =>
                        i === k ? e.target.value : t,
                      ),
                    })
                  }
                />
              </label>
              {i < q.via.length && (
                <label>
                  Change at
                  <select
                    value={q.via[i]}
                    onChange={(e) =>
                      set({
                        via: q.via.map((s, k) =>
                          k === i ? e.target.value : s,
                        ),
                      })
                    }
                  >
                    {Object.entries(net.stations).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.name} ({k})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          ))}
          <div className="actions">
            {q.trains.length < 4 && (
              <button
                type="button"
                onClick={() =>
                  set({ trains: [...q.trains, ""], via: [...q.via, "LKO"] })
                }
              >
                <Plus />
                Add train
              </button>
            )}
            {q.trains.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  set({
                    trains: q.trains.slice(0, -1),
                    via: q.via.slice(0, -1),
                  })
                }
              >
                <X />
                Remove last
              </button>
            )}
          </div>
        </>
      )}
      {(!home || booked) && (
        <details open={booked}>
          <summary>Departure time and transfer preferences</summary>
          <label>
            Depart after (IST)
            <input
              type="time"
              required
              value={q.after}
              onChange={(e) => set({ after: e.target.value })}
            />
          </label>
          <Preferences p={pref(q)} set={set} />
        </details>
      )}
    </form>
  );
}
function params(q: Criteria) {
  return new URLSearchParams({
    ...q,
    extra: String(q.extra),
    trains: q.trains.join(","),
    via: q.via.join(","),
  }).toString();
}
function useSave() {
  const { run } = useApp(),
    go = useNavigate();
  return (query: Criteria, key: string) =>
    run(async () => {
      const j = await api<Journey>("journeys", { query, key });
      go("/journeys/" + j.id);
    });
}
export function Home() {
  const { net, state, busy } = useApp(),
    save = useSave();
  const q = defaults(net.day);
  const demo = useQuery({
    queryKey: ["demo", net.day],
    queryFn: () => api<Trip[]>("search", q),
    staleTime: 60000,
    enabled: net.demo,
  });
  const trip = demo.data?.[0];
  const weather = net.weather.CNB?.[7];
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="kicker">
            <div className="signal">
              <span />
              <span />
              <span />
            </div>{" "}
            Railway intelligence
          </div>
          <h1>
            Stay ahead of
            <br />
            <span>railway delays.</span>
          </h1>
          <p>
            Predict delays, check connection risks and find your next train
            before you miss it.
          </p>
        </div>
      </section>
      <div className="wrap home">
        {net.live ? (
          <RailSearch home />
        ) : net.demo ? (
          <Finder initial={{ ...q, ...pref(state.preferences) }} home />
        ) : (
          <RailUnavailable />
        )}
        <div className="shortcut">
          <Link to={net.demo && net.live ? "/plan" : "/train"}>
            <TrainFront />
            {net.demo
              ? net.live
                ? "Plan a demo journey"
                : "Explore demo trains"
              : "Track a train"}
            <ArrowRight />
          </Link>
          <Link
            to={
              net.demo
                ? "/plan?trains=10101%2C10202&via=CNB"
                : "/plan?connection=1"
            }
          >
            <Ticket />
            {net.demo ? "Monitor a demo booking" : "Check a connection"}
          </Link>
          {net.demo && (
            <Link to="/journeys">
              <Radio />
              {state.journeys.length
                ? state.journeys.length + " monitored"
                : "My journeys"}
            </Link>
          )}
        </div>
        {net.demo && (
          <section className="demo">
            <div className="split">
              <h2>Try a demo journey</h2>
              <span className="source">
                <CloudFog /> Simulated data
              </span>
            </div>
            {trip ? (
              <div className="ticket panel">
                <Art kind="train" />
                <div className="mini">
                  <strong>New Delhi</strong>
                  <small>NDLS · {clock(trip.legs[0].start.scheduled)}</small>
                </div>
                <div className="track">
                  <span>Kanpur Central</span>
                  <div>
                    <i />
                  </div>
                  <small>1 transfer</small>
                </div>
                <div className="mini">
                  <strong>Lucknow</strong>
                  <small>LKO · {clock(trip.legs.at(-1)!.end.scheduled)}</small>
                </div>
                <div className="protection">
                  <ShieldCheck />
                  <div>
                    <strong>{weakest(trip)?.buffer} min buffer</strong>
                    <small>Connection margin</small>
                  </div>
                </div>
                <Action
                  className="secondary"
                  pending={busy}
                  onClick={() => save(q, trip.key)}
                >
                  <Play />
                  Start demo
                </Action>
              </div>
            ) : demo.isError ? (
              <button onClick={() => demo.refetch()}>Retry demo</button>
            ) : (
              <div className="skeleton" />
            )}
            <p>
              Try a fog delay to see how much time remains after the platform
              walk and compare later trains.
            </p>
          </section>
        )}
        <div className="stationBriefs">
          <Link className="brief" to="/weather">
            <Art kind="fog" />
            <div>
              <small>
                Kanpur Central at 07:00
                {weather?.source === "Sample" && " · Sample"}
              </small>
              <h3>
                {weather
                  ? weather.condition + " · " + weather.visibility + " m"
                  : "Forecast unavailable"}
              </h3>
              Check visibility <ArrowRight />
            </div>
          </Link>
          <Link className="brief" to="/disruptions">
            <Art kind="alert" />
            <div>
              <small>
                {net.demo
                  ? "Demo · Station notices"
                  : "Railway and weather advisories"}
              </small>
              <h3>{net.events[0]?.title || "Check official updates"}</h3>View
              disruptions <ArrowRight />
            </div>
          </Link>
        </div>
      </div>
    </>
  );
}
export function Planner() {
  const { net } = useApp();
  if (net.demo) return <DemoPlanner />;
  return (
    <div className="wrap page">
      <h1>Journey planner</h1>
      {net.live ? <RailDesk planner /> : <RailUnavailable />}
    </div>
  );
}

function DemoPlanner() {
  const [url] = useSearchParams(),
    { net, state, busy } = useApp(),
    save = useSave();
  const initial = { ...defaults(net.day), ...pref(state.preferences) };
  const q: Criteria = {
    ...initial,
    ...Object.fromEntries(url),
    extra: Number(url.get("extra") ?? initial.extra),
    trains: (url.get("trains") ?? "").split(",").filter((t) => t.trim() !== ""),
    via: (url.get("via") ?? "").split(",").filter((v) => v.trim() !== ""),
  };
  const result = useQuery({
    queryKey: ["routes", q],
    queryFn: () => api<Trip[]>("search", q),
    retry: false,
  });
  const go = useNavigate();
  return (
    <div className="wrap page">
      <h1>Journey planner</h1>
      <Finder key={url.toString()} initial={q} />
      <div className="split">
        <h2>{result.data?.length ?? 0} journeys</h2>
        <select
          aria-label="Rank journeys"
          value={q.sort}
          onChange={(e) =>
            go("/plan?" + params({ ...q, sort: e.target.value }))
          }
        >
          {[
            "Balanced",
            "Fastest",
            "Most reliable",
            "Fewest transfers",
            "Best buffer",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <p>
        {
          {
            Balanced:
              "Earlier arrivals with fewer transfers, lower risk and less fog rank first.",
            Fastest: "Shortest travel time first.",
            "Most reliable": "Lower transfer risk and better visibility first.",
            "Fewest transfers": "Direct services first.",
            "Best buffer": "Largest minimum transfer margin first.",
          }[q.sort]
        }
      </p>
      <Reveal loading={result.isPending}>
        {result.isPending ? (
          <div className="skeleton" role="status">
            Checking schedules…
          </div>
        ) : result.error ? (
          <p role="alert">{result.error.message}</p>
        ) : !result.data.length ? (
          <p>
            No matching sample service. Check dates, train order and walking
            time. <Link to="/plan">Reset search</Link>
          </p>
        ) : (
          result.data.map((r, i) => (
            <article key={r.key} className="panel">
              <div className="split">
                <h3>
                  {stamp(r.legs[0].start.scheduled * 60)} <ArrowRight />{" "}
                  {stamp(r.legs.at(-1)!.end.eta! * 60)}
                </h3>
                <strong>
                  {duration(r.minutes)} ·{" "}
                  {r.risks.length ? r.risks.length + " transfer(s)" : "Direct"}
                </strong>
              </div>
              {r.legs.map((l, k) => (
                <div key={l.id}>
                  <Link to={"/train/" + l.number + "?day=" + l.day}>
                    {l.number} · {l.name}
                  </Link>
                  　{l.start.code} → {l.end.code}
                  {r.risks[k] && (
                    <p>
                      {r.risks[k].station} · {r.risks[k].wait} min stop ·{" "}
                      {r.risks[k].transfer} min walk · {mins(r.risks[k].buffer)}{" "}
                      buffer · {r.risks[k].level} risk
                    </p>
                  )}
                </div>
              ))}
              <p>
                Scheduled arrival {clock(r.legs.at(-1)!.end.scheduled)} ·
                Minimum visibility {r.visibility} m · Fresh simulation
              </p>
              <div className="split">
                <details>
                  <summary>Route preview</summary>
                  <MapView
                    codes={r.legs.flatMap((l) => l.stops.map((s) => s.code))}
                  />
                </details>
                <button
                  disabled={busy}
                  className={i ? "secondary" : "primary"}
                  onClick={() => save(q, r.key)}
                >
                  Monitor journey <ArrowRight />
                </button>
              </div>
            </article>
          ))
        )}
      </Reveal>
    </div>
  );
}
