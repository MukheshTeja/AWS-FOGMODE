import { useState } from "react";
import { motion } from "motion/react";
import {
  CircleHelp,
  TriangleAlert,
  ShieldCheck,
  TrainFront,
} from "lucide-react";
import { useApp, type Risk, type Train, clock, stamp } from "./data";
export function MapView({
  codes,
  hour,
  highlight = [],
}: {
  codes: string[];
  hour?: number;
  highlight?: string[];
}) {
  const { net } = useApp();
  const [picked, pick] = useState("");
  const list = [...new Set(codes)];
  const chosen = list.includes(picked) ? picked : list[0];
  const selectedForecast = hour == null ? null : net.weather[chosen]?.[hour];
  const loc = list.map((k) => net.stations[k]);
  if (!loc.length) return null;
  const xs = loc.map((v) => v.lon),
    ys = loc.map((v) => v.lat);
  const point = (i: number) => {
    const compact = Math.max(...xs) - Math.min(...xs) > 5;
    return [
      9 +
        (82 * (xs[i] - Math.min(...xs))) /
          (Math.max(...xs) - Math.min(...xs) || 1) +
        (compact
          ? (
              { CNB: -6, LKO: 5, PRYJ: -4, ALJN: 5, AGC: -4 } as Record<
                string,
                number
              >
            )[list[i]] || 0
          : 0),
      16 +
        (64 * (Math.max(...ys) - ys[i])) /
          (Math.max(...ys) - Math.min(...ys) || 1),
    ];
  };
  return (
    <div className="mapbox">
      <div className="map">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {hour == null && (
            <polyline
              points={list.map((_, i) => point(i).join(",")).join(" ")}
              fill="none"
              stroke="currentColor"
              vectorEffect="non-scaling-stroke"
              strokeWidth="3"
            />
          )}
        </svg>
        {list.map((k, i) => {
          const [left, top] = point(i),
            w = hour == null ? null : net.weather[k]?.[hour];
          return (
            <button
              key={k}
              aria-label={"Inspect " + k}
              aria-pressed={chosen === k}
              style={{ left: left + "%", top: top + "%" }}
              onClick={() => pick(k)}
              className={
                highlight.includes(k)
                  ? "High"
                  : w
                    ? w.visibility < 500
                      ? "Critical"
                      : w.visibility < 1500
                        ? "Moderate"
                        : "Low"
                    : ""
              }
            >
              <i />
              {k}
            </button>
          );
        })}
      </div>
      <div className="split">
        <strong>{net.stations[chosen].name}</strong>
        <small>
          {hour == null
            ? "Schematic · Select a stop"
            : selectedForecast
              ? selectedForecast.condition +
                " · " +
                selectedForecast.visibility +
                " m"
              : "Forecast unavailable"}
        </small>
      </div>
    </div>
  );
}
export function Level({ r }: { r: Risk | null }) {
  return r ? (
    <motion.strong
      aria-live="polite"
      className={"level " + r.level}
      key={r.level}
      initial={{ opacity: 0.45 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
    >
      {r.score == null ? (
        <CircleHelp />
      ) : r.score < 20 ? (
        <ShieldCheck />
      ) : (
        <TriangleAlert />
      )}
      {r.level} risk {r.score != null && "· " + r.score + "/100"}
    </motion.strong>
  ) : (
    <strong>Direct service</strong>
  );
}
export function Timeline({ train: t }: { train: Train }) {
  const { net } = useApp();
  return (
    <div className="timeline">
      <h3>
        <TrainFront />
        {t.number} · {t.name}
        {t.status === "Cancellation" && (
          <span className="badge cancelled-badge">CANCELLED</span>
        )}
      </h3>
      <p>
        {t.status !== "Cancellation" && `${t.status} · `}
        {t.reliability} · Last simulated report {t.age} min ago
      </p>
      {t.stops.map((s, i) => (
        <div key={s.code} className="stop">
          <div>
            <strong>{net.stations[s.code].name}</strong>
            <small>
              {!i
                ? "Last simulated report"
                : i === 1
                  ? "Next stop"
                  : "Scheduled stop"}{" "}
              · PF {s.platform || "unknown"}
              {s.previous && " (changed from " + s.previous + ")"}
            </small>
          </div>
          <div>
            <strong>{stamp(s.scheduled * 60)}</strong>
            <small>Scheduled</small>
          </div>
          <div>
            <strong>
              {clock(s.eta)} {s.delay != null && "+" + s.delay + "m"}
            </strong>
            <small>
              {s.spread ? "Estimate ±" + s.spread + "m" : "No estimate"}
            </small>
          </div>
          <div>
            {s.weather.temp}°C
            <small>
              {s.weather.visibility} m ·{" "}
              {s.weather.source === "Open-Meteo" ? "forecast at ETA" : "sample"}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}
