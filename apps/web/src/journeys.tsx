import { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Plus,
  Trash2,
  SlidersHorizontal,
  Radio,
  RotateCcw,
  Play,
  Square,
  Route as RouteIcon,
} from "lucide-react";
import {
  api,
  clock,
  stamp,
  mins,
  pref,
  normal,
  useApp,
  weakest,
  type Journey,
  type Route,
  type Scenario,
  type Risk,
  type Tape,
} from "./data";
import { Level, MapView, Timeline } from "./visual";
import { Preferences } from "./planner";
import { formatDate } from "./date-field";
import { JourneyHistory, WatchedTrips } from "./trips";
export function Journeys() {
  const { state, net } = useApp();
  if (!net.demo)
    return (
      <div className="wrap page">
        <header className="travel-heading split">
          <div>
            <h1>My journeys</h1>
            <p>
              Connections you watch are re-checked every 15 minutes while Fog
              Mode is running.
            </p>
          </div>
          <Link className="primary" to="/plan?connection=1">
            <Plus />
            Watch a connection
          </Link>
        </header>
        <WatchedTrips heading={false} />
        <JourneyHistory journeys={state.journeys} />
      </div>
    );
  return (
    <div className="wrap page">
      <div className="split">
        <h1>My journeys</h1>
        <Link className="primary" to="/plan">
          <Plus />
          Plan journey
        </Link>
      </div>
      {!state.journeys.length && (
        <div className="panel empty-state">
          <span className="art" aria-hidden="true">
            <RouteIcon strokeWidth={1.75} />
          </span>
          <h2>No journeys yet</h2>
          <p>Plan a trip or start a demo to see each change checked.</p>
          <Link to="/">Try a demo journey →</Link>
        </div>
      )}
      {!!state.trips?.length && <WatchedTrips />}
      {state.journeys.map((j) => (
        <Link
          className="panel split journey"
          key={j.id}
          to={"/journeys/" + j.id}
        >
          <div>
            <h3>
              {net.stations[j.query.origin].name} <ArrowRight />{" "}
              {net.stations[j.query.destination].name}
            </h3>
            <small>
              {formatDate(j.query.day)} ·{" "}
              {j.route.legs.map((l) => l.number).join(" → ")} ·{" "}
              {j.scenario.kind}
              {j.replay && !j.replay.done && " · " + j.replay.mode + " running"}
            </small>
          </div>
          <Level r={weakest(j.route)} />
          <ArrowRight />
        </Link>
      ))}
    </div>
  );
}
export function Command() {
  const { state, net } = useApp(),
    { id } = useParams();
  const j = state.journeys.find((x) => x.id === id);
  if (j && !net.demo)
    return (
      <div className="wrap page">
        <Link to="/journeys">My journeys</Link>
        <JourneyHistory journeys={[j]} />
      </div>
    );
  return j ? (
    <Monitor j={j} key={j.id + ":" + j.version} />
  ) : (
    <div className="wrap page">
      <p>Journey unavailable in this session.</p>
      <Link to="/journeys">My journeys</Link>
    </div>
  );
}
function RiskPanel({ r, route, i }: { r: Risk; route: Route; i: number }) {
  const a = route.legs[i].end,
    b = route.legs[i + 1].start;
  return (
    <section className="panel risk">
      <div className="split">
        <h3>Change at {r.station}</h3>
        <Level r={r} />
      </div>
      <p>{r.action}</p>
      {r.changed && (
        <p className="Moderate" role="status">
          Connecting train moved from platform {r.changed} to {b.platform}. We
          added 6 min for crowds and re-announcements.
        </p>
      )}
      <div className="stats">
        <div>
          <small>Arrival</small>
          {clock(a.eta)}
        </div>
        <div>
          <small>Departure</small>
          {clock(b.eta)}
        </div>
        <div>
          <small>Walk</small>
          {r.transfer} min
        </div>
        <div className={r.level}>
          <small>Buffer</small>
          {mins(r.buffer)}
        </div>
      </div>
      {r.wait != null && (
        <div className="margin">
          <div
            className={r.level}
            style={{
              width:
                Math.min(100, (100 * r.transfer) / Math.max(1, r.wait)) + "%",
            }}
          />
        </div>
      )}
      <details>
        <summary>How we calculated the risk</summary>
        <p>
          Scheduled {clock(a.scheduled)} to {clock(b.scheduled)}.{" "}
          {r.wait ?? "Unknown"} min available, including an estimated{" "}
          {r.transfer} min walk. {r.platform} platforms.
        </p>
        <p>
          Heuristic score, not a probability. Combined uncertainty{" "}
          {r.uncertainty ?? "unknown"} min. We use the latest simulated delay, a
          capped trend and visibility at upcoming stops. Always confirm with the
          station.
        </p>
      </details>
    </section>
  );
}
function Monitor({ j }: { j: Journey }) {
  const { net, state, run, busy, notify } = useApp(),
    go = useNavigate();
  const [sim, setSim] = useState(false),
    [s, set] = useState(j.scenario),
    [p, change] = useState(pref(j.query));
  const [params, update] = useState({ scenario: s, pref: p });
  useEffect(() => {
    const timer = setTimeout(() => update({ scenario: s, pref: p }), 100);
    return () => clearTimeout(timer);
  }, [s, p]);
  const path = "journeys/" + j.id;
  const preview = useQuery({
    queryKey: [path, j.version, params],
    enabled: sim,
    queryFn: () => api<Route>(path + "/simulate", params),
    placeholderData: (d) => d,
  });
  const route = (sim && preview.data) || j.route;
  const last = route.legs.at(-1)!.end;
  const codes = route.legs.flatMap((t) => t.stops.map((x) => x.code));
  function event(scenario: Scenario, auto = false) {
    run(async () => {
      const res = await api<{ queued: boolean }>(path + "/events", {
        scenario,
        version: j.version,
        auto,
      });
      notify(res.queued ? "Update queued" : "Simulation updated");
    });
  }
  const tapes = useQuery({
    queryKey: ["replays"],
    queryFn: () => api<Tape[]>("replays"),
    staleTime: Infinity,
  });
  const connected = j.route.legs.length > 1;
  const options = (tapes.data || []).filter(
    (t) =>
      connected || !["platform-change", "cancelled-connection"].includes(t.id),
  );
  const [tape, pickTape] = useState(
    connected ? "platform-change" : "fog-morning",
  );
  const playing = j.replay && !j.replay.done ? j.replay : null;
  function play() {
    run(async () => {
      const res = await api<{ queued: boolean; mode: string }>(
        path + "/replay",
        { tape, version: j.version },
      );
      notify(
        res.queued
          ? "Update queued"
          : res.mode === "Replay"
            ? "Replay started"
            : "Scenario started",
      );
    });
  }
  const risks = route.risks
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) => Number(b.i === route.weakest) - Number(a.i === route.weakest),
    );
  return (
    <div className="wrap page">
      <div className="split">
        <h1>
          {net.stations[j.query.origin].name} <ArrowRight />{" "}
          {net.stations[j.query.destination].name}
        </h1>
        <button
          className="secondary"
          onClick={() => setSim(!sim)}
          aria-pressed={sim}
        >
          <SlidersHorizontal />
          {sim ? "Close preview" : "What if?"}
        </button>
      </div>
      <p>
        {formatDate(j.query.day)} · {j.query.profile} · Scheduled arrival{" "}
        {clock(last.scheduled)} · ETA{" "}
        {route.risks.some((r) => r.buffer === null || r.buffer < 0)
          ? "uncertain · check your connection"
          : last.eta
            ? stamp(last.eta * 60) + " · " + mins(last.delay)
            : "unknown"}
      </p>
      <div className="panel controls">
        <label>
          Demo event
          <select
            disabled={busy || sim}
            value={j.scenario.kind}
            onChange={(e) => event({ ...normal, kind: e.target.value })}
          >
            {(j.route.legs.length === 1
              ? [
                  "Normal",
                  "Dense fog",
                  "Missing updates",
                  "Feed lost",
                  "Recovered",
                ]
              : [
                  "Normal",
                  "Dense fog",
                  "Both delayed",
                  "Missing updates",
                  "Feed lost",
                  "Platform change",
                  "Cancellation",
                  "Diversion",
                  "Recovered",
                ]
            ).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          className="secondary"
          disabled={busy || sim || !!playing}
          onClick={() => event(normal, true)}
        >
          <Radio />
          Auto demo
        </button>
        <button disabled={busy || sim} onClick={() => event(normal)}>
          <RotateCcw />
          Reset
        </button>
        <small>
          Updated {stamp(j.updated)} · {route.legs[0].reliability}
        </small>
      </div>
      <section
        className="panel controls replay"
        aria-label="Scenarios and replay"
      >
        {playing ? (
          <>
            <p aria-live="polite">
              <strong className="badge">{playing.mode}</strong> {playing.title}{" "}
              · step {playing.step} of {playing.steps.length}
              {playing.steps[playing.step] &&
                " · next: " + playing.steps[playing.step].kind}
            </p>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => event(j.scenario)}
            >
              <Square />
              Stop
            </button>
          </>
        ) : (
          <>
            <label>
              Scenario or replay
              <select
                disabled={busy || sim}
                value={tape}
                onChange={(e) => pickTape(e.target.value)}
              >
                {options.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.mode}: {t.title}
                  </option>
                ))}
                {(j.history?.length ?? 0) >= 2 && (
                  <option value="history">
                    Replay: this journey's recorded updates
                  </option>
                )}
              </select>
            </label>
            <button
              className="primary"
              disabled={busy || sim || !options.length}
              onClick={play}
            >
              <Play />
              Play
            </button>
            <small>
              {tape === "history"
                ? "Plays back this journey's own status updates."
                : options.find((t) => t.id === tape)?.summary}{" "}
              Each step runs through the same event pipeline as a live update.
              {j.replay?.done &&
                " Last run: " + j.replay.mode + " · " + j.replay.title + "."}
            </small>
          </>
        )}
      </section>
      {sim && (
        <section className="panel">
          <div className="split">
            <h2>What-if preview</h2>
            <button
              onClick={() => {
                set(j.scenario);
                change(pref(j.query));
              }}
            >
              Reset preview
            </button>
          </div>
          <p>
            Saved state · {j.level} · {mins(weakest(j.route)?.buffer ?? null)}{" "}
            buffer. Preview changes are temporary.
          </p>
          <div className="fields">
            {(["first", "second"] as const)
              .slice(0, route.legs.length)
              .map((k) => (
                <label key={k}>
                  {k === "first" ? "First" : "Second"} train delay · +{s[k]} min
                  <input
                    type="range"
                    min={0}
                    max={120}
                    value={s[k]}
                    onChange={(e) => set({ ...s, [k]: +e.target.value })}
                  />
                </label>
              ))}
          </div>
          <Preferences p={p} set={change} />
          {preview.error && <p role="alert">{preview.error.message}</p>}
        </section>
      )}
      <div className="columns">
        <div>
          {risks.map(({ r, i }) => (
            <RiskPanel key={i} route={route} r={r} i={i} />
          ))}
          <div className="panel">
            <h2>Journey timeline</h2>
            {route.legs.map((t) => (
              <Timeline key={t.id} train={t} />
            ))}
          </div>
        </div>
        <aside>
          {!!risks.length && (
            <section className="panel">
              <h2>Alternative trains</h2>
              <p>Switch monitoring only. Check seats separately.</p>
              {!route.alternatives.length && (
                <p>
                  No verified window in the sample timetable. Confirm times with
                  the station.
                </p>
              )}
              {route.alternatives.map((a) => {
                const cut = route.weakest! + 1,
                  l = a.legs[cut],
                  end = a.legs.at(-1)!.end;
                return (
                  <div key={a.key} className="alt">
                    <strong>
                      {l.number} · {l.name}
                    </strong>
                    <p>
                      {stamp(l.start.eta! * 60)} → {stamp(end.eta! * 60)}{" "}
                      {last.eta && "(" + mins(end.eta! - last.eta) + ")"}
                      <br />
                      {a.legs
                        .slice(cut)
                        .map((t) => t.end.code)
                        .join(" → ")}{" "}
                      · {mins(a.risks[cut - 1].buffer)} buffer ·{" "}
                      {a.risks[cut - 1].level} risk · {a.visibility} m
                      visibility
                    </p>
                    {!sim && (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api(path + "/switch", {
                              key: a.key,
                              version: j.version,
                            });
                            notify("Monitoring switched");
                          })
                        }
                      >
                        Switch monitoring <ArrowRight />
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
          <section className="panel">
            <h2>Route map</h2>
            <MapView
              codes={codes}
              highlight={route.risks.map((r) => r.station)}
            />
            <Link to={"/weather?journey=" + j.id}>Check route weather</Link>
          </section>
          <section className="panel">
            <h2>Alert history</h2>
            {state.alerts
              .filter((a) => a.journey === j.id)
              .slice(0, 5)
              .map((a) => (
                <p key={a.id}>
                  {a.reason} · {stamp(a.at)}
                </p>
              ))}
            <Link to="/notifications">All notifications</Link>
          </section>
        </aside>
      </div>
      <button
        className="Critical"
        onClick={() => {
          if (confirm("Remove this journey and its alerts?"))
            run(async () => {
              await api(path, undefined, "DELETE");
              go("/journeys");
            });
        }}
      >
        <Trash2 />
        Remove journey
      </button>
    </div>
  );
}
