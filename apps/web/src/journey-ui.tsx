import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDownUp,
  ArrowRight,
  BellRing,
  FlaskConical,
  CalendarClock,
  ChevronDown,
  CloudFog,
  Footprints,
  Ticket,
  TrainFront,
} from "lucide-react";
import {
  api,
  clock,
  duration,
  mins,
  pref,
  rememberStations,
  stamp,
  useApp,
  useStationWeather,
  type Pref,
  type Risk,
} from "./data";
import { DateField, formatDate } from "./date-field";
import { bandLabel, type FogStop } from "./fog-forecast";
import { BlurFade } from "./brand-effects";
import { StationField } from "./rail";

type Forecast = {
  visibilityM: number;
  level: FogStop["level"];
  hour: string;
  temperatureC?: number | null;
  complete?: boolean;
  adverse?: string | null;
};
type Leg = {
  number: string;
  name: string;
  origin: string;
  originName: string;
  destination: string;
  destinationName: string;
  departure: number;
  arrival: number;
  startDay: string | null;
};
type Transfer = {
  station: string;
  name: string;
  walk: number;
  walkNote?: string;
  wait: number;
  buffer: number;
  weather: Forecast | null;
};
type Option = {
  legs: Leg[];
  transfers?: Transfer[];
  transfer: Transfer | null;
};
type Rush = { name: string; date: string; note: string; advice: string };
type JourneyOptions = {
  journeys: Option[];
  checkedInterchanges: string[];
  limited: boolean;
  rush?: Rush[];
};
type Estimate = {
  scheduled: number;
  eta: number | null;
  source: string;
  platform: string | number | null;
};
type ConnectionCheck = {
  inbound: Estimate;
  outbound: Estimate;
  stationName: string;
  scheduledBuffer: number;
  weather: Forecast | null;
  risk: Risk;
  rush?: Rush[];
  estimate: {
    chance: number;
    low: number;
    likely: number;
    high: number;
  } | null;
};
type WatchRequest = {
  first: string;
  second: string;
  firstDay: string;
  secondDay: string;
  station: string;
  preferences: Pref;
};

const searchOptions = {
  retry: false,
  staleTime: 110000,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
};
const travelProfiles = [
  ["Standard", "No extra walking time"],
  ["Heavy luggage", "Carrying luggage"],
  ["Family with children", "Travelling with children"],
  ["Elderly traveller", "Prefer more walking time"],
  ["Mobility assistance", "Need mobility assistance"],
];
const fieldDate = (value: string | null, fallback: string) =>
  value &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value))
    ? value
    : fallback;

function JourneyForm({
  booked,
  pending,
  onRetry,
}: {
  booked: boolean;
  pending: boolean;
  onRetry: () => void;
}) {
  const { net, state } = useApp();
  const reducedMotion = useReducedMotion();
  const [url] = useSearchParams();
  const go = useNavigate();
  const initialStation = (key: string, fallback = "") => {
    const code = url.get(key) ?? fallback;
    return {
      code,
      name: url.get(key + "Name") || net.stations[code]?.name || code,
    };
  };
  const [origin, from] = useState(() => initialStation("origin", "NDLS"));
  const [destination, to] = useState(() =>
    initialStation("destination", "LKO"),
  );
  const [interchange, setInterchange] = useState(() =>
    initialStation("station"),
  );
  const [day, setDay] = useState(fieldDate(url.get("day"), net.day));
  const [secondDay, setSecondDay] = useState(
    fieldDate(url.get("secondDay"), day),
  );
  const [profile, setProfile] = useState(
    url.get("profile") || state.preferences.profile,
  );
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    const next = new URLSearchParams({ day });
    if (booked) {
      if (!interchange.code) {
        setError("Choose the transfer station from the suggestions.");
        return;
      }
      next.set("connection", "1");
      next.set("profile", profile);
      next.set("first", String(form.get("first")).trim());
      next.set("second", String(form.get("second")).trim());
      next.set("secondDay", secondDay);
      next.set("station", interchange.code);
      next.set("stationName", interchange.name);
      rememberStations([interchange]);
    } else {
      if (
        !origin.code ||
        !destination.code ||
        origin.code === destination.code
      ) {
        setError("Choose two different stations from the suggestions.");
        return;
      }
      for (const [key, station] of [
        ["origin", origin],
        ["destination", destination],
      ] as const) {
        next.set(key, station.code);
        next.set(key + "Name", station.name);
      }
      rememberStations([origin, destination]);
    }
    if (next.toString() === url.toString()) onRetry();
    else go("/plan?" + next);
  }

  return (
    <form
      className="journey-form"
      onSubmit={submit}
      aria-label="Plan a train journey"
    >
      <div className="journey-form-body" data-booked={booked}>
        <motion.div
          key={booked ? "booked" : "route"}
          className="journey-form-fields"
          initial={reducedMotion ? false : { opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.19 }}
        >
          {booked ? (
            <>
              <div className="booked-pair">
                <label className="booked-number">
                  First train{" "}
                  <input
                    name="first"
                    inputMode="numeric"
                    pattern="[0-9]{5}"
                    placeholder="Train number"
                    defaultValue={url.get("first") || ""}
                    required
                  />
                </label>
                <DateField
                  label="First train starts"
                  value={day}
                  onChange={(event) => setDay(event.target.value)}
                  required
                />
                <label className="booked-number">
                  Second train{" "}
                  <input
                    name="second"
                    inputMode="numeric"
                    pattern="[0-9]{5}"
                    placeholder="Train number"
                    defaultValue={url.get("second") || ""}
                    required
                  />
                </label>
                <DateField
                  label="Second train starts"
                  value={secondDay}
                  onChange={(event) => setSecondDay(event.target.value)}
                  required
                />
              </div>
              <StationField
                label="Change at"
                value={interchange}
                onChange={setInterchange}
              />
              <small className="field-hint">
                Use the dates the trains leave their first stations.
              </small>
            </>
          ) : (
            <>
              <div className="journey-stations">
                <StationField label="From" value={origin} onChange={from} />
                <button
                  type="button"
                  className="journey-swap"
                  aria-label="Swap stations"
                  onClick={() => {
                    from(destination);
                    to(origin);
                  }}
                >
                  <ArrowDownUp size={17} />
                </button>
                <StationField label="To" value={destination} onChange={to} />
              </div>
              <DateField
                label="Travel date"
                value={day}
                min={net.day}
                onChange={(event) => setDay(event.target.value)}
                required
              />
            </>
          )}
        </motion.div>
        {booked && (
          <details className="journey-prefs">
            <summary>
              <Footprints size={16} /> Walking needs <ChevronDown size={15} />
            </summary>
            <label>
              Allow extra time for
              <select
                value={profile}
                onChange={(event) => setProfile(event.target.value)}
              >
                {travelProfiles.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </details>
        )}
        {error && (
          <p role="alert" className="journey-error">
            {error}
          </p>
        )}
        {!net.live && (
          <p className="journey-error">
            Train schedules are unavailable right now.
          </p>
        )}
        <button
          className="primary journey-submit"
          type="submit"
          aria-busy={pending}
          disabled={!net.live || pending}
        >
          {pending ? "Searching…" : booked ? "Check connection" : "Find trains"}{" "}
          {pending ? <CalendarClock size={18} /> : <ArrowRight size={18} />}
        </button>
      </div>
    </form>
  );
}

function WeatherLine({ weather }: { weather: Forecast | null }) {
  return (
    <div className="transfer-weather" data-adverse={!!weather?.adverse}>
      <CloudFog size={20} />
      <div>
        <strong>
          {weather
            ? weather.adverse || bandLabel[weather.level]
            : "Visibility forecast unavailable"}
        </strong>
        {weather && (
          <>
            <small>
              {weather.visibilityM.toLocaleString("en-IN")} m{" "}
              {weather.complete === undefined
                ? "visibility"
                : "lowest forecast visibility"}{" "}
              at {weather.hour.slice(-5)} IST
              {weather.temperatureC != null && ` · ${weather.temperatureC}°C`}
            </small>
            {weather.complete === false && (
              <small>Some hours unavailable</small>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function changesOf(option: Option) {
  return option.transfers ?? (option.transfer ? [option.transfer] : []);
}

const keyOf = (option: Option) =>
  option.legs.map((leg) => leg.number + ":" + leg.departure).join("|");

const changeLabel = (count: number) =>
  count === 0 ? "Direct" : count === 1 ? "1 change" : `${count} changes`;

const arrivalOf = (option: Option) => option.legs[option.legs.length - 1].arrival;
const journeyMinutes = (option: Option) =>
  arrivalOf(option) - option.legs[0].departure;
const tightest = (option: Option) =>
  Math.min(...changesOf(option).map((change) => change.buffer), Infinity);
const goodTransferWeather = (option: Option) =>
  changesOf(option).every(
    ({ weather }) =>
      weather?.complete && !weather.adverse && weather.visibilityM >= 1000,
  );

export function recommendedJourney(options: Option[]) {
  const score = (option: Option) =>
    journeyMinutes(option) + 60 * changesOf(option).length;
  const suitable = options.filter(
    (option) => goodTransferWeather(option) && tightest(option) >= 30,
  );
  suitable.sort(
    (a, b) =>
      score(a) - score(b) ||
      changesOf(a).length - changesOf(b).length ||
      arrivalOf(a) - arrivalOf(b),
  );
  return suitable[0];
}

/** Label the standout options, each with a one-line reason. */
export function picks(options: Option[]) {
  const labels = new Map<string, { label: string; reason: string }[]>();
  const add = (o: Option | undefined, label: string, reason: string) => {
    if (!o) return;
    const k = keyOf(o);
    labels.set(k, [...(labels.get(k) ?? []), { label, reason }]);
  };
  if (options.length < 2) return labels;
  const by = <T,>(f: (o: Option) => T, better: (a: T, b: T) => boolean) =>
    options.reduce((best, o) => (better(f(o), f(best)) ? o : best));
  const fastest = by(journeyMinutes, (a, b) => a < b);
  add(
    fastest,
    "Fastest",
    duration(journeyMinutes(fastest)) + " from start to finish",
  );
  const fewest = by(
    (o) => changesOf(o).length * 1e7 + o.legs[o.legs.length - 1].arrival,
    (a, b) => a < b,
  );
  if (options.some((o) => changesOf(o).length > changesOf(fewest).length))
    add(
      fewest,
      "Fewest changes",
      changesOf(fewest).length
        ? changeLabel(changesOf(fewest).length)
        : "No change needed",
    );
  const withChange = options.filter((o) => changesOf(o).length);
  if (withChange.length) {
    const roomy = withChange.reduce((best, o) =>
      tightest(o) > tightest(best) ? o : best,
    );
    add(
      roomy,
      "Best buffer",
      duration(tightest(roomy)) + " to spare at the tightest change",
    );
  }
  const reliable = withChange.find(
    (o) => goodTransferWeather(o) && tightest(o) >= 30,
  );
  add(
    reliable,
    "Most reliable",
    "Good visibility forecast and at least 30 min to spare at every change",
  );
  return labels;
}

function RushNotice({ rush }: { rush?: Rush[] }) {
  if (!rush?.length) return null;
  return (
    <div className="rush-notice" role="note">
      <CalendarClock size={18} aria-hidden="true" />
      <p>
        <strong>
          {rush.map((r) => r.name).join(" and ")} around this date.
        </strong>{" "}
        {rush[0].advice}
        {rush.some((r) => r.note) &&
          " " +
            rush
              .map((r) => r.note)
              .filter(Boolean)
              .join(" ")}
      </p>
    </div>
  );
}

function TransferDetails({ transfer }: { transfer: Transfer }) {
  return (
    <div className="journey-leg-change transfer-strip">
      <div className="transfer-station">
        <small>Change at</small>
        <strong>{transfer.name}</strong>
        <small>{duration(transfer.wait)} between trains</small>
      </div>
      <div className="transfer-measure">
        <small>
          <Footprints size={14} /> Estimated platform walk
        </small>
        <strong>{transfer.walk} min</strong>
        {transfer.walkNote && (
          <small className="walk-note">{transfer.walkNote}</small>
        )}
      </div>
      <div
        className={
          "transfer-measure transfer-buffer" +
          (transfer.buffer < 30 ? " tight" : "")
        }
      >
        <small>Time left after walking</small>
        <strong>
          {transfer.buffer < 60
            ? `${transfer.buffer} min`
            : duration(transfer.buffer)}
        </strong>
      </div>
      <WeatherLine weather={transfer.weather} />
    </div>
  );
}

function JourneyResult({
  option,
  recommended,
  labels = [],
}: {
  option: Option;
  recommended: boolean;
  labels?: { label: string; reason: string }[];
}) {
  const first = option.legs[0],
    last = option.legs[option.legs.length - 1];
  const changes = changesOf(option);
  return (
    <article
      className="journey-result"
      data-direct={changes.length === 0}
      data-recommended={recommended}
    >
      {recommended && (
        <p className="best-journey">
          <strong>Recommended</strong>{" "}
          {changes.length === 0
            ? "Direct train with no change to make"
            : `${changeLabel(changes.length)} with good visibility and at least 30 min after walking at each transfer`}
        </p>
      )}
      {labels.length > 0 && (
        <ul className="journey-picks">
          {labels.map((l) => (
            <li key={l.label} title={l.reason}>
              <strong>{l.label}</strong> <span>{l.reason}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="journey-result-head">
        <div>
          <h3>
            {clock(first.departure)} <ArrowRight size={17} />{" "}
            {clock(last.arrival)}
          </h3>
          <small>
            {duration(last.arrival - first.departure)} ·{" "}
            {changeLabel(changes.length)}
          </small>
        </div>
      </div>
      {option.legs.map((leg, index) => (
        <div className="journey-leg" key={leg.number + leg.departure}>
          <TrainFront size={18} />
          <div>
            <strong>{leg.name}</strong>
            <small>
              {leg.originName} → {leg.destinationName}
            </small>
            {changes.length > 0 && (
              <small>
                {stamp(leg.departure * 60)} → {stamp(leg.arrival * 60)}
              </small>
            )}
          </div>
          <Link
            to={
              "/train?find=" +
              leg.number +
              (leg.startDay ? "&day=" + leg.startDay : "")
            }
          >
            {leg.number}
          </Link>
          {changes[index] && <TransferDetails transfer={changes[index]} />}
        </div>
      ))}
      <small className="result-note">
        Timetable checked · Arrives {stamp(last.arrival * 60)} IST
      </small>
    </article>
  );
}

function SearchResults({
  result,
  day,
}: {
  result: JourneyOptions;
  day: string;
}) {
  const [filter, setFilter] = useState("all");
  const recommended = recommendedJourney(result.journeys);
  const ordered = recommended
    ? [
        recommended,
        ...result.journeys.filter((option) => option !== recommended),
      ]
    : result.journeys;
  const groups = [
    { key: "all", label: "All", options: ordered },
    ...[0, 1, 2, 3].map((count) => ({
      key: String(count),
      label: changeLabel(count),
      options: ordered.filter(
        (option) => changesOf(option).length === count,
      ),
    })),
  ].filter((group) => group.key === "all" || group.options.length);
  const active =
    groups.find((group) => group.key === filter && group.options.length) ??
    groups[0];
  const labels = picks(result.journeys);
  return (
    <>
      <div className="results-heading" role="status">
        <div>
          <h2>
            {result.journeys.length
              ? "Journey options"
              : result.limited
                ? "Some routes couldn’t be checked"
                : "No journey found"}
          </h2>
          <span>{formatDate(day)} · Scheduled times in IST</span>
        </div>
        {groups.length > 2 && (
          <div
            className="journey-filters"
            role="group"
            aria-label="Filter train options"
          >
            {groups.map((group) => (
              <button
                key={group.key}
                type="button"
                aria-pressed={group.key === active.key}
                onClick={() => setFilter(group.key)}
              >
                {group.label} <span>{group.options.length}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <RushNotice rush={result.rush} />
      {result.journeys.length > 0 && (
        <p className="search-coverage">
          Every leg below has a matching timetable. Check seat availability
          separately for each train.
        </p>
      )}
      {result.limited && result.journeys.length > 0 && (
        <p className="search-coverage" role="status">
          The timetable service didn’t answer for every route, so some options
          may be missing.
        </p>
      )}
      {active.options.map((option) => (
        <JourneyResult
          key={keyOf(option)}
          option={option}
          recommended={option === recommended}
          labels={labels.get(keyOf(option))}
        />
      ))}
      {!result.journeys.length && (
        <p className="search-coverage">
          {result.limited
            ? "The timetable service didn’t answer for some routes. Wait a minute, then search again."
            : "No complete itinerary came back from the direct and connecting routes checked, including routes with up to four trains. Try another date or a nearby junction."}
        </p>
      )}
    </>
  );
}

function WatchButton({ request }: { request: WatchRequest }) {
  const { run, busy, state } = useApp();
  const saved = state.trips?.find(
    (t) =>
      t.first === request.first &&
      t.second === request.second &&
      t.firstDay === request.firstDay &&
      t.station === request.station,
  );
  if (saved)
    return (
      <Link className="watch-link" to="/journeys">
        <BellRing size={16} /> Watching this connection · See My journeys
      </Link>
    );
  return (
    <button
      type="button"
      className="primary watch-button"
      disabled={busy}
      onClick={() =>
        run(async () => {
          await api("trips", request);
        })
      }
    >
      <BellRing size={17} /> Watch this connection
    </button>
  );
}

const hhmm = (minute: number) => clock(minute);

function CheckResult({
  check,
  request,
}: {
  check: ConnectionCheck;
  request: WatchRequest;
}) {
  const { risk } = check;
  const live = risk.buffer != null;
  const odds = live ? risk.chance : check.estimate?.chance;
  const margin = live ? risk.buffer! : check.scheduledBuffer;
  const verdict =
    margin < 0
      ? live
        ? "Connection at risk"
        : "Too little time on the timetable"
      : margin <= 5
        ? "A tight connection"
        : "Time to make the change";
  return (
    <article className="journey-result connection-result">
      <div className="journey-result-head">
        <div>
          <small>
            {check.stationName} ·{" "}
            {live ? "Recent running reports" : "Timetable estimate"}
          </small>
          <h2>{verdict}</h2>
        </div>
        <span
          className={"journey-result-status" + (margin <= 5 ? " tight" : "")}
        >
          {mins(margin)} after walking
        </span>
      </div>
      <div className="connection-breakdown">
        <div>
          <small>Arrival</small>
          <strong>{clock(check.inbound.eta ?? check.inbound.scheduled)}</strong>
          <small>{check.inbound.source}</small>
        </div>
        <div>
          <small>Estimated walk</small>
          <strong>{risk.transfer} min</strong>
          <small>
            {risk.platform === "Unknown"
              ? "Platforms unconfirmed"
              : risk.platform + " platform"}
          </small>
        </div>
        <div>
          <small>Departure</small>
          <strong>
            {clock(check.outbound.eta ?? check.outbound.scheduled)}
          </strong>
          <small>{check.outbound.source}</small>
        </div>
      </div>
      {odds != null && (
        <div
          className="connection-odds"
          data-tone={odds >= 85 ? "good" : odds >= 55 ? "tight" : "bad"}
        >
          <div
            className="whatif-ring"
            style={{ ["--p" as string]: odds }}
            role="img"
            aria-label={odds + " percent chance of making the change"}
          >
            <span>{odds}%</span>
          </div>
          <p>
            <strong>About {odds}% chance you make this change.</strong>{" "}
            {live
              ? "Based on the latest running reports and your walking time."
              : "Live reports aren’t available, so this uses typical delays for long-distance trains."}
          </p>
        </div>
      )}
      {!live && (
        <p>
          Live timing could not be verified for both trains. Confirm their times
          and platforms before travelling.
        </p>
      )}
      <WeatherLine weather={check.weather} />
      <RushNotice rush={check.rush} />
      <div className="connection-actions">
        <WatchButton request={request} />
        <Link
          className="watch-link"
          to={
            "/what-if?arrival=" +
            hhmm(check.inbound.scheduled) +
            "&departure=" +
            hhmm(check.outbound.scheduled)
          }
        >
          <FlaskConical size={16} /> Try what-if with these times
        </Link>
      </div>
      <small className="result-note">
        Watching checks the trains every 15 minutes and puts alerts in
        Notifications.
      </small>
    </article>
  );
}

export function LivePlanner() {
  const { net, state } = useApp();
  const [url] = useSearchParams();
  const first = url.get("first");
  const booked = url.has("connection") || !!first;
  const origin = url.get("origin"),
    destination = url.get("destination");
  const day = fieldDate(url.get("day"), net.day);
  const preferences: Pref = {
    ...pref(state.preferences),
    profile: url.get("profile") || state.preferences.profile,
  };
  const search = useQuery({
    ...searchOptions,
    queryKey: ["journey-options", origin, destination, day, preferences],
    queryFn: () =>
      api<JourneyOptions>(
        "rail/journeys",
        { origin, destination, day, preferences },
        "POST",
      ),
    enabled: net.live && !!origin && !!destination && !booked,
  });
  const watchRequest: WatchRequest = {
    first: first ?? "",
    second: url.get("second") ?? "",
    firstDay: day,
    secondDay: url.get("secondDay") ?? day,
    station: url.get("station") ?? "",
    preferences,
  };
  const connection = useQuery({
    ...searchOptions,
    queryKey: ["journey-check", url.toString(), preferences],
    queryFn: () =>
      api<ConnectionCheck>("rail/connection", watchRequest, "POST"),
    enabled: net.live && !!first,
  });
  const result = booked ? connection : search;
  const resultsPanel = useRef<HTMLElement>(null);
  const lastShown = useRef("");
  const queryString = url.toString();
  useEffect(() => {
    if (!result.data || result.isFetching || lastShown.current === queryString)
      return;
    lastShown.current = queryString;
    if (matchMedia("(max-width: 740px)").matches) {
      resultsPanel.current?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
    }
  }, [queryString, result.data, result.isFetching]);
  return (
    <section className="wrap travel-page">
      <header className="travel-heading journey-heading">
        <div>
          <h1>{booked ? "Check a connection" : "Plan your journey"}</h1>
          <p>
            {booked
              ? "See the time you have to change between two booked trains."
              : "Enter your route and date. We’ll find trains and check walking time and visibility at each change."}
          </p>
        </div>
        <Link
          className="journey-mode-link"
          to={booked ? "/plan" : "/plan?connection=1"}
        >
          {booked ? <TrainFront size={17} /> : <Ticket size={17} />}
          {booked ? "Find trains" : "Already booked?"} <ArrowRight size={15} />
        </Link>
      </header>
      <div className="travel-workspace">
        <JourneyForm
          key={url.toString()}
          booked={booked}
          pending={result.isFetching}
          onRetry={() => void result.refetch()}
        />
        <section
          ref={resultsPanel}
          className="workspace-results"
          aria-label="Journey results"
        >
          {result.isFetching && (
            <div className="travel-empty" role="status">
              <CalendarClock />
              <h2>Checking your journey</h2>
              <p>
                Checking direct trains and connections with up to four trains.
              </p>
            </div>
          )}
          {!result.isFetching && result.error && (
            <div className="travel-empty" role="alert">
              <h2>Couldn’t complete the check</h2>
              <p>{result.error.message}</p>
              <button type="button" onClick={() => void result.refetch()}>
                Try again
              </button>
            </div>
          )}
          {!result.isFetching &&
            !result.error &&
            (booked ? (
              connection.data && (
                <CheckResult check={connection.data} request={watchRequest} />
              )
            ) : search.data ? (
              <SearchResults key={queryString} result={search.data} day={day} />
            ) : null)}
        </section>
      </div>
    </section>
  );
}

export function LiveHome() {
  const { net } = useApp();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(net.updated * 1000)),
  );
  const mine = useStationWeather();
  const first = mine.data?.stations[0];
  const spot = first
    ? { name: first.name, w: mine.data!.weather[first.code]?.[hour] }
    : { name: "Kanpur Central", w: net.weather.CNB?.[hour] };
  const cnb = spot.w;
  const [visual, setVisual] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (
      !visual ||
      !matchMedia(
        "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
      ).matches
    )
      return;
    function move(event: PointerEvent) {
      const box = visual!.getBoundingClientRect();
      visual!.style.setProperty(
        "--lift-x",
        String((event.clientX - box.left) / box.width - 0.5),
      );
      visual!.style.setProperty(
        "--lift-y",
        String((event.clientY - box.top) / box.height - 0.5),
      );
    }
    function reset() {
      visual!.style.removeProperty("--lift-x");
      visual!.style.removeProperty("--lift-y");
    }
    visual.addEventListener("pointermove", move);
    visual.addEventListener("pointerleave", reset);
    return () => {
      visual.removeEventListener("pointermove", move);
      visual.removeEventListener("pointerleave", reset);
    };
  }, [visual]);
  return (
    <div className="landing wrap">
      <section className="landing-lead">
        <div className="landing-copy">
          <BlurFade>
            <h1>
              Will you make <br />
              the next train?
            </h1>
          </BlurFade>
          <BlurFade delay={0.08}>
            <p>
              Plan a rail journey around the time you’ll need to change
              platforms, with visibility forecasts where you transfer.
            </p>
          </BlurFade>
          <div className="landing-actions">
            <Link className="primary" to="/plan">
              Plan a journey <ArrowRight size={19} />
            </Link>
            <Link className="landing-secondary" to="/plan?connection=1">
              I have two booked trains <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className="landing-scene" ref={setVisual}>
          <div className="landing-photo">
            <img
              src="/platform-dawn.jpg"
              alt=""
              width={1484}
              height={1060}
              fetchPriority="high"
            />
          </div>
          <div className="landing-line">
            <div className="landing-line-dots" aria-hidden="true">
              <i />
              <i />
              <i />
              <b />
            </div>
            <span>Arrival</span>
            <span>Walk</span>
            <span>Departure</span>
          </div>
        </div>
      </section>
      <section className="landing-tools" aria-label="Travel tools">
        <Link to="/train">
          <TrainFront />
          <span>
            <strong>Track a train</strong>
            <small>Follow a service and see visibility along its route.</small>
          </span>
          <ArrowRight />
        </Link>
        <Link to="/what-if">
          <FlaskConical />
          <span>
            <strong>What if a train runs late?</strong>
            <small>
              Try delays, fog and walking time on a change. No account needed.
            </small>
          </span>
          <ArrowRight />
        </Link>
        <Link to="/weather">
          <CloudFog />
          <span>
            <strong>Station weather</strong>
            <small>
              {cnb
                ? `${spot.name} · ${(cnb.visibility / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} km forecast visibility at ${cnb.time?.slice(-5) || "00:00"}`
                : "See hourly visibility at selected stations."}
            </small>
          </span>
          <ArrowRight />
        </Link>
      </section>
    </div>
  );
}
