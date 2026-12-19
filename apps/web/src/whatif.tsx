import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, Footprints, RotateCcw, TrainFront } from "lucide-react";
import { api } from "./data";

type Outcome = {
  arrive: number;
  depart: number;
  walk: number;
  wait: number;
  margin: number;
  chance: number;
  range: { low: number; likely: number; high: number } | null;
  verdict: string;
  tone: "good" | "tight" | "bad";
};
type Answer = {
  baseline: Outcome;
  changed: Outcome;
  reasons: string[];
  assumptions: string;
};
type Plan = {
  arrival: string;
  departure: string;
  platform: Platform;
  profile: string;
};
type Platform = "Same" | "Different" | "Unknown";
type Change = {
  firstLate: number;
  secondLate: number;
  fog: "Clear" | "Mist" | "Fog" | "Dense fog";
  platform: Platform | null;
  extra: number;
  report: "Live report" | "Old report" | "No report";
  cancelled: boolean;
};

const PROFILES = [
  "Standard",
  "Heavy luggage",
  "Family with children",
  "Elderly traveller",
  "Mobility assistance",
];
const PRESETS: { label: string; plan: Plan }[] = [
  {
    label: "Comfortable 45 min change",
    plan: {
      arrival: "06:10",
      departure: "06:55",
      platform: "Different",
      profile: "Standard",
    },
  },
  {
    label: "Tight 20 min change",
    plan: {
      arrival: "21:40",
      departure: "22:00",
      platform: "Different",
      profile: "Standard",
    },
  },
  {
    label: "Family, long wait",
    plan: {
      arrival: "04:30",
      departure: "06:15",
      platform: "Unknown",
      profile: "Family with children",
    },
  },
];
const START: Change = {
  firstLate: 0,
  secondLate: 0,
  fog: "Clear",
  platform: null,
  extra: 0,
  report: "Live report",
  cancelled: false,
};
const time = (m: number) => {
  const day = Math.floor(m / 1440);
  const t = ((m % 1440) + 1440) % 1440;
  const text =
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0");
  return day > 0 ? text + " next day" : text;
};
const spare = (m: number) =>
  m >= 0 ? m + " min to spare" : Math.abs(m) + " min short";

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="whatif-choice">
      <legend>{label}</legend>
      <div className="journey-filters" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            type="button"
            role="radio"
            key={o.value}
            aria-checked={value === o.value}
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Slider({
  label,
  hint,
  value,
  max,
  step = 5,
  zero = "On time",
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  max: number;
  step?: number;
  zero?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="whatif-slider">
      <span className="whatif-slider-head">
        <span>{label}</span>
        <strong>{value ? value + " min" : zero}</strong>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
      <small>{hint}</small>
    </label>
  );
}

function Result({
  title,
  outcome,
  muted,
}: {
  title: string;
  outcome: Outcome;
  muted?: boolean;
}) {
  const total = Math.max(outcome.depart - outcome.arrive, outcome.walk, 1);
  const walkShare = Math.min(100, (outcome.walk / total) * 100);
  return (
    <article
      className="panel whatif-result"
      data-tone={outcome.tone}
      data-muted={muted || undefined}
    >
      <small className="whatif-result-title">{title}</small>
      <div className="whatif-verdict">
        <div
          className="whatif-ring"
          style={{ ["--p" as string]: outcome.chance }}
          role="img"
          aria-label={outcome.chance + " percent chance of making the change"}
        >
          <span>{outcome.chance}%</span>
        </div>
        <div>
          <h3>{outcome.verdict}</h3>
          <p>
            {outcome.chance}% chance · {spare(outcome.margin)} after walking
          </p>
        </div>
      </div>
      <div className="whatif-track" aria-hidden="true">
        <motion.span
          className="whatif-walk"
          initial={false}
          animate={{ width: walkShare + "%" }}
          transition={{ type: "spring", stiffness: 260, damping: 32 }}
        />
      </div>
      <dl className="whatif-facts">
        <div>
          <dt>
            <TrainFront size={15} /> First train arrives
          </dt>
          <dd>{time(outcome.arrive)}</dd>
        </div>
        <div>
          <dt>
            <Footprints size={15} /> Walk to the next train
          </dt>
          <dd>{outcome.walk} min</dd>
        </div>
        <div>
          <dt>
            <TrainFront size={15} /> Second train leaves
          </dt>
          <dd>{time(outcome.depart)}</dd>
        </div>
      </dl>
      {outcome.range && (
        <small className="whatif-range">
          Most likely {spare(outcome.range.likely)}. In 8 out of 10 cases,
          between {outcome.range.low} and {outcome.range.high} min.
        </small>
      )}
    </article>
  );
}

export function WhatIf() {
  const [params] = useSearchParams();
  const [plan, setPlan] = useState<Plan>(() => ({
    ...PRESETS[0].plan,
    ...(params.get("arrival") && /^\d\d:\d\d$/.test(params.get("arrival")!)
      ? { arrival: params.get("arrival")! }
      : {}),
    ...(params.get("departure") && /^\d\d:\d\d$/.test(params.get("departure")!)
      ? { departure: params.get("departure")! }
      : {}),
  }));
  const [change, setChange] = useState<Change>(START);
  const [debounced, setDebounced] = useState({ plan, change });
  useEffect(() => {
    const t = setTimeout(() => setDebounced({ plan, change }), 120);
    return () => clearTimeout(t);
  }, [plan, change]);
  const answer = useQuery({
    queryKey: ["what-if", debounced],
    queryFn: () => api<Answer>("what-if", debounced),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
  const set = (c: Partial<Change>) => setChange((v) => ({ ...v, ...c }));
  const changed = JSON.stringify(change) !== JSON.stringify(START);
  return (
    <div className="wrap page whatif-page">
      <header className="travel-heading">
        <h1>What if your train runs late?</h1>
        <p>
          Try one change between two trains and see how delays, fog and walking
          time affect it. Nothing is saved and you don’t need an account.
        </p>
      </header>

      <div className="whatif-grid">
        <div className="whatif-controls">
          <section className="panel whatif-step" aria-labelledby="whatif-plan">
            <h2 id="whatif-plan">
              <span className="whatif-num">1</span> Your change
            </h2>
            <div className="whatif-presets" role="group" aria-label="Examples">
              {PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  className="whatif-preset"
                  aria-pressed={JSON.stringify(p.plan) === JSON.stringify(plan)}
                  onClick={() => setPlan(p.plan)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="whatif-times">
              <label>
                First train arrives
                <input
                  type="time"
                  required
                  value={plan.arrival}
                  onChange={(e) =>
                    e.target.value &&
                    setPlan({ ...plan, arrival: e.target.value })
                  }
                />
              </label>
              <ArrowRight aria-hidden="true" />
              <label>
                Second train leaves
                <input
                  type="time"
                  required
                  value={plan.departure}
                  onChange={(e) =>
                    e.target.value &&
                    setPlan({ ...plan, departure: e.target.value })
                  }
                />
              </label>
            </div>
            <Choice
              label="Platforms"
              value={plan.platform}
              options={[
                { value: "Same", label: "Same" },
                { value: "Different", label: "Different" },
                { value: "Unknown", label: "Not known" },
              ]}
              onChange={(platform) => setPlan({ ...plan, platform })}
            />
            <label>
              Who is walking
              <select
                value={plan.profile}
                onChange={(e) => setPlan({ ...plan, profile: e.target.value })}
              >
                {PROFILES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </section>

          <section
            className="panel whatif-step"
            aria-labelledby="whatif-change"
          >
            <div className="whatif-step-head">
              <h2 id="whatif-change">
                <span className="whatif-num">2</span> What if…
              </h2>
              {changed && (
                <button
                  type="button"
                  className="whatif-reset"
                  onClick={() => setChange(START)}
                >
                  <RotateCcw size={15} /> Reset
                </button>
              )}
            </div>
            <Slider
              label="The first train is late by"
              hint="Late arrivals eat into your time to change."
              value={change.firstLate}
              max={180}
              onChange={(firstLate) => set({ firstLate })}
            />
            <Slider
              label="The second train leaves late by"
              hint="A late departure gives you more time."
              value={change.secondLate}
              max={120}
              onChange={(secondLate) => set({ secondLate })}
            />
            <Choice
              label="Weather on the way"
              value={change.fog}
              options={[
                { value: "Clear", label: "Clear" },
                { value: "Mist", label: "Mist" },
                { value: "Fog", label: "Fog" },
                { value: "Dense fog", label: "Dense fog" },
              ]}
              onChange={(fog) => set({ fog })}
            />
            <Choice
              label="Platforms on the day"
              value={change.platform ?? "plan"}
              options={[
                { value: "plan", label: "As planned" },
                { value: "Same", label: "Same" },
                { value: "Different", label: "Different" },
                { value: "Unknown", label: "Not known" },
              ]}
              onChange={(v) =>
                set({ platform: v === "plan" ? null : (v as Platform) })
              }
            />
            <Choice
              label="Train updates"
              value={change.report}
              options={[
                { value: "Live report", label: "Fresh" },
                { value: "Old report", label: "Old" },
                { value: "No report", label: "None" },
              ]}
              onChange={(report) => set({ report })}
            />
            <Slider
              label="Extra time you need"
              hint="Food, toilets, a ticket counter or a lift."
              value={change.extra}
              max={45}
              zero="None"
              onChange={(extra) => set({ extra })}
            />
            <label className="whatif-check">
              <input
                type="checkbox"
                checked={change.cancelled}
                onChange={(e) => set({ cancelled: e.target.checked })}
              />
              The second train is cancelled
            </label>
          </section>
        </div>

        <section
          className="whatif-results"
          aria-live="polite"
          aria-busy={answer.isFetching}
        >
          <h2 id="whatif-compare">
            <span className="whatif-num">3</span> Compare
          </h2>
          {answer.error && (
            <p role="alert" className="panel">
              {(answer.error as Error).message}
            </p>
          )}
          {answer.data && (
            <>
              <div className="whatif-compare">
                <Result
                  title="As planned"
                  outcome={answer.data.baseline}
                  muted={changed}
                />
                {changed ? (
                  <Result
                    title="With your changes"
                    outcome={answer.data.changed}
                  />
                ) : (
                  <p className="whatif-empty">
                    Move a slider or pick an option in step 2 to see how it
                    changes your chance.
                  </p>
                )}
              </div>
              {answer.data.reasons.length > 0 && (
                <div className="panel whatif-why">
                  <h3>What changed</h3>
                  <ul>
                    {answer.data.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="whatif-note">{answer.data.assumptions}</p>
            </>
          )}
        </section>
      </div>
      {answer.data && (
        <a className="whatif-peek" href="#whatif-compare">
          <span>
            As planned <strong>{answer.data.baseline.chance}%</strong>
          </span>
          <ArrowRight size={15} aria-hidden="true" />
          <span data-tone={answer.data.changed.tone}>
            {changed ? "With changes" : "Now"}{" "}
            <strong>{answer.data.changed.chance}%</strong>
          </span>
        </a>
      )}
    </div>
  );
}
