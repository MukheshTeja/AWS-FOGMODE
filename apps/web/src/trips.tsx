import { Link } from "react-router-dom";
import {
  ArrowRight,
  BellRing,
  Footprints,
  RefreshCw,
  Trash2,
  TrainFront,
} from "lucide-react";
import {
  api,
  clock,
  stamp,
  useApp,
  type Journey,
  type WatchedTrip,
} from "./data";
import { formatDate } from "./date-field";

const WORDS: Record<string, string> = {
  Low: "On track",
  Moderate: "Keep an eye on it",
  High: "At risk",
  Critical: "Likely to miss it",
  Unknown: "Not confirmed yet",
};
const TONE: Record<string, string> = {
  Low: "good",
  Moderate: "tight",
  High: "bad",
  Critical: "bad",
  Unknown: "unknown",
};

export function ago(seconds?: number) {
  if (!seconds) return "not yet";
  const m = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  return h + (h === 1 ? " hour ago" : " hours ago");
}

function Trend({ history }: { history: WatchedTrip["history"] }) {
  const points = (history ?? []).filter((h) => h.margin != null);
  if (points.length < 2) return null;
  const values = points.map((h) => h.margin!);
  const lo = Math.min(...values, 0),
    hi = Math.max(...values, 1);
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (v: number) => 30 - ((v - lo) / (hi - lo || 1)) * 28;
  const zero = y(0);
  return (
    <figure className="trip-trend">
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="100" y1={zero} y2={zero} className="trip-trend-zero" />
        <polyline
          points={values.map((v, i) => x(i) + "," + y(v)).join(" ")}
          className="trip-trend-line"
        />
      </svg>
      <figcaption>
        Time to spare over the last {points.length} checks: {values[0]} →{" "}
        {values[values.length - 1]} min
      </figcaption>
    </figure>
  );
}

function TripCard({ t }: { t: WatchedTrip }) {
  const { run, busy } = useApp();
  const s = t.summary;
  const level = s?.level ?? "Unknown";
  const open =
    "/plan?first=" +
    t.first +
    "&second=" +
    t.second +
    "&station=" +
    t.station +
    "&day=" +
    t.firstDay +
    "&secondDay=" +
    t.secondDay;
  return (
    <article className="panel trip-card" data-tone={TONE[level] ?? "unknown"}>
      <div className="trip-head">
        <div>
          <small>
            {formatDate(t.firstDay)} · change at {t.stationName ?? t.station}
          </small>
          <h3>
            <TrainFront size={18} /> {t.first} <ArrowRight size={16} />{" "}
            {t.second}
          </h3>
        </div>
        <span className="trip-badge">{WORDS[level] ?? level}</span>
      </div>
      {s && (
        <dl className="trip-facts">
          <div>
            <dt>Chance you make it</dt>
            <dd>{s.chance == null ? "Unknown" : s.chance + "%"}</dd>
          </div>
          <div>
            <dt>Time to spare</dt>
            <dd>
              {s.margin == null
                ? "Unknown"
                : s.margin >= 0
                  ? s.margin + " min"
                  : Math.abs(s.margin) + " min short"}
            </dd>
          </div>
          <div>
            <dt>Arrive · leave</dt>
            <dd>
              {clock(s.arrival)} · {clock(s.departure)}
            </dd>
          </div>
          <div>
            <dt>
              <Footprints size={14} /> Walk
            </dt>
            <dd>{s.walk} min</dd>
          </div>
        </dl>
      )}
      <Trend history={t.history} />
      <p className="trip-source">
        {s?.live
          ? "Using live running reports."
          : "Live reports aren’t available yet, so this uses the timetable and typical delays."}{" "}
        Checked {ago(t.checkedAt)}.
        {t.error && <span role="status"> Last check failed: {t.error}</span>}
      </p>
      <div className="trip-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api("trips/" + t.id + "/check", {});
            })
          }
        >
          <RefreshCw size={16} /> Check now
        </button>
        <Link to={open}>
          Full details <ArrowRight size={15} />
        </Link>
        <button
          type="button"
          className="trip-remove"
          disabled={busy}
          aria-label={"Stop watching " + t.first + " and " + t.second}
          onClick={() =>
            run(async () => {
              await api("trips/" + t.id, undefined, "DELETE");
            })
          }
        >
          <Trash2 size={16} /> Stop watching
        </button>
      </div>
    </article>
  );
}

export function WatchedTrips({ heading = true }: { heading?: boolean }) {
  const { state } = useApp();
  const trips = state.trips ?? [];
  return (
    <section className="trips" aria-label="Watched connections">
      {heading && trips.length > 0 && <h2>Watched connections</h2>}
      {trips.map((t) => (
        <TripCard t={t} key={t.id} />
      ))}
      {!trips.length && (
        <div className="panel empty-state">
          <span className="art" aria-hidden="true">
            <BellRing strokeWidth={1.75} />
          </span>
          <h2>No watched connections yet</h2>
          <p>
            Check two booked trains, then press “Watch this connection”. We
            re-check them every 15 minutes and tell you in Notifications if your
            change gets riskier.
          </p>
          <Link to="/plan?connection=1">Check a connection →</Link>
        </div>
      )}
    </section>
  );
}

export function JourneyHistory({ journeys }: { journeys: Journey[] }) {
  const { net } = useApp();
  if (!journeys.length) return null;

  return (
    <section className="trips" aria-label="Saved journey history">
      <h2>Saved journey history</h2>
      {journeys.map((journey) => (
        <article className="panel trip-card" key={journey.id}>
          <div className="trip-head">
            <div>
              <small>{formatDate(journey.query.day)} · Simulation</small>
              <h3>
                {net.stations[journey.query.origin]?.name ??
                  journey.query.origin}
                <ArrowRight size={16} aria-hidden="true" />
                {net.stations[journey.query.destination]?.name ??
                  journey.query.destination}
              </h3>
            </div>
            <span className="trip-badge">{journey.level}</span>
          </div>
          <details>
            <summary>Update history</summary>
            {journey.history?.length ? (
              <ul>
                {journey.history
                  .slice()
                  .reverse()
                  .map((entry, index) => (
                    <li key={`${entry.at}-${index}`}>
                      {stamp(entry.at)} · {entry.scenario.kind}
                    </li>
                  ))}
              </ul>
            ) : (
              <p>No updates were recorded for this journey.</p>
            )}
          </details>
        </article>
      ))}
    </section>
  );
}
