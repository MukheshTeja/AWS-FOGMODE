import {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, ArrowRight } from "lucide-react";
import { flushSync } from "react-dom";

export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

// Measure actual buttons. Animate the leading edge first, then close the tail.
export function Glide({
  items,
  value,
  onChange,
  label,
}: {
  items: ReactNode[];
  value: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const parent = list.current!,
      pill = parent.firstElementChild as HTMLElement;
    const buttons = parent.querySelectorAll("button");
    function place() {
      const active = buttons[value];
      if (!active) return;
      const x = active.offsetLeft,
        right = parent.clientWidth - x - active.offsetWidth;
      if (pill.style.left !== x + "px")
        pill.dataset.direction = x > pill.offsetLeft ? "right" : "left";
      pill.style.left = x + "px";
      pill.style.right = right + "px";
    }
    place();
    const observer = new ResizeObserver(place);
    buttons.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [value, items.length]);
  return (
    <div ref={list} className="glide" role="group" aria-label={label}>
      <span className="glider" aria-hidden />
      {items.map((item, i) => (
        <button
          type="button"
          key={i}
          aria-pressed={value === i}
          onClick={() => onChange(i)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function DrawCheck() {
  return (
    <svg
      className="draw"
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" pathLength="1" />
      <path d="M7.5 12.5 10.5 15.5 16.7 9" pathLength="1" />
    </svg>
  );
}

export function Action({
  pending,
  failed,
  children,
  className = "primary",
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pending: boolean;
  failed?: boolean;
}) {
  const last = useRef(false);
  const [done, setDone] = useState(false);
  useLayoutEffect(() => {
    if (!pending && last.current && !failed) setDone(true);
    else setDone(false);
    last.current = pending;
  }, [pending, failed]);
  useEffect(() => {
    if (done) {
      const timer = setTimeout(() => setDone(false), 1100);
      return () => clearTimeout(timer);
    }
  }, [done]);
  return (
    <button
      {...rest}
      className={className + " progressBtn"}
      aria-busy={pending}
      data-step={pending ? "wait" : done ? "done" : "idle"}
      disabled={disabled || pending}
    >
      <span>{children}</span>
      <i aria-hidden="true" />
      {done && <DrawCheck />}
      {pending && <span className="sr-only">Loading</span>}
    </button>
  );
}

export function Reveal({
  loading,
  children,
  lines = 3,
}: {
  loading: boolean;
  children: ReactNode;
  lines?: number;
}) {
  const prev = useRef(loading);
  const [sweep, show] = useState(false);
  useLayoutEffect(() => {
    show(prev.current && !loading && !calm());
    prev.current = loading;
  }, [loading]);
  return (
    <div
      className={"handoff" + (sweep ? " reveal" : "")}
      aria-busy={loading}
      onAnimationEnd={(e) => {
        if (e.animationName === "uncover") show(false);
      }}
    >
      {loading ? (
        <div className="ghost" role="status">
          <span className="sr-only">Loading details</span>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i}>
              <i />
              <span />
              <b />
            </div>
          ))}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function QuickSearch({ live }: { live: boolean }) {
  const [open, show] = useState(false),
    [q, set] = useState("");
  const input = useRef<HTMLInputElement>(null),
    opener = useRef<HTMLButtonElement>(null);
  const go = useNavigate();
  function close() {
    show(false);
    set("");
    opener.current?.focus();
  }
  return (
    <div
      className={"quick " + (open ? "expanded" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <button
        ref={opener}
        aria-label="Search trains"
        aria-expanded={open}
        onClick={() => {
          show(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
      >
        <Search />
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = q.trim();
            if (v.length < 2) return;
            close();
            go(
              live
                ? "/train?" + new URLSearchParams({ find: v })
                : "/train?" + new URLSearchParams({ demo: v }),
            );
          }}
        >
          <Search />
          <input
            ref={input}
            aria-label="Quick train search"
            required
            minLength={2}
            maxLength={48}
            placeholder="Train name or number"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <button aria-label="Run train search">
            <ArrowRight />
          </button>
          <button type="button" aria-label="Close search" onClick={close}>
            <X />
          </button>
        </form>
      )}
    </div>
  );
}

export function wipeTheme(button: HTMLButtonElement, update: () => void) {
  const root = document.documentElement;
  if (!document.startViewTransition || calm()) {
    update();
    return;
  }
  const rect = button.getBoundingClientRect(),
    x = rect.left + rect.width / 2,
    y = rect.top + rect.height / 2;
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  );
  root.style.setProperty("--wipe-x", x + "px");
  root.style.setProperty("--wipe-y", y + "px");
  root.style.setProperty("--wipe-r", radius + "px");
  document.startViewTransition(() => flushSync(update));
}
export function Art({ kind }: { kind: "train" | "fog" | "alert" }) {
  return <span aria-hidden className={"art art-" + kind} />;
}
