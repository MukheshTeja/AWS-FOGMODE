import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import type { LucideIcon } from "lucide-react";
import { LiquidGlass } from "./brand-effects";

type Destination = { path: string; name: string; icon: LucideIcon };

// One spring for the lens position and size, tuned to settle in ~300 ms
// with a hint of overshoot, and to keep its velocity when interrupted.
const lensSpring = { stiffness: 520, damping: 40, mass: 0.75 };

export function GlassNavigation({
  links,
  phone = false,
  children,
}: {
  links: Destination[];
  phone?: boolean;
  children?: ReactNode;
}) {
  const { pathname } = useLocation();
  const go = useNavigate();
  const reduce = useReducedMotion();
  const nav = useRef<HTMLElement>(null);
  const placed = useRef(false);
  const drag = useRef<{
    id: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const [pressed, setPressed] = useState(false);
  const [visible, setVisible] = useState(false);

  const left = useMotionValue(0);
  const width = useMotionValue(0);
  const x = useSpring(left, lensSpring);
  const w = useSpring(width, lensSpring);
  // Liquid squash and stretch from how fast the lens is travelling.
  const speed = useVelocity(x);
  const scaleX = useTransform(
    speed,
    (v) => 1 + Math.min(Math.abs(v) / 5200, 0.2),
  );
  const scaleY = useTransform(
    speed,
    (v) => 1 - Math.min(Math.abs(v) / 9000, 0.12),
  );

  function tabLinks() {
    return [
      ...(nav.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []),
    ];
  }

  function geometry(link: HTMLElement) {
    const box = nav.current!;
    const origin = box.getBoundingClientRect().left + box.clientLeft;
    const r = link.getBoundingClientRect();
    return { left: r.left - origin, width: r.width };
  }

  function moveTo(link: HTMLElement | null | undefined, jump = false) {
    if (!nav.current || !link?.offsetWidth) {
      setVisible(false);
      placed.current = false;
      return;
    }
    const g = geometry(link);
    left.set(g.left);
    width.set(g.width);
    if (jump || !placed.current || reduce) {
      x.jump(g.left);
      w.jump(g.width);
    }
    placed.current = true;
    setVisible(true);
  }

  const current = () =>
    nav.current?.querySelector<HTMLElement>('a[aria-current="page"]');

  useLayoutEffect(() => {
    moveTo(current());
    const element = nav.current;
    if (!element) return;
    // ResizeObserver reports once on observe; only real resizes should snap the lens.
    let settled = false;
    const observer = new ResizeObserver(() => {
      if (settled) moveTo(current(), true);
    });
    requestAnimationFrame(() => (settled = true));
    observer.observe(element);
    tabLinks().forEach((link) => observer.observe(link));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, children]);

  function nearest(clientX: number) {
    let best: HTMLAnchorElement | undefined;
    let distance = Infinity;
    for (const link of tabLinks()) {
      const r = link.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - clientX);
      if (d < distance) [best, distance] = [link, d];
    }
    return best;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || !nav.current) return;
    const link = (event.target as HTMLElement).closest("a");
    // Answer the press at once: the lens heads for the tab before the route changes.
    if (link) moveTo(link);
    drag.current = { id: event.pointerId, startX: event.clientX, moved: false };
    setPressed(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || !nav.current) return;
    if (!d.moved && Math.abs(event.clientX - d.startX) < 6) return;
    if (!d.moved) {
      d.moved = true;
      nav.current.setPointerCapture(event.pointerId);
    }
    // Drag the lens across the tabs, like a tab bar you can scrub.
    const box = nav.current.getBoundingClientRect();
    const lens = width.get() || 60;
    const target = Math.min(
      Math.max(event.clientX - box.left - lens / 2, 0),
      box.width - lens,
    );
    left.set(target);
    const near = nearest(event.clientX);
    if (near) width.set(geometry(near).width);
  }

  function release(event: ReactPointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    setPressed(false);
    if (!d.moved) return;
    suppressClick.current = true;
    const target = nearest(event.clientX);
    moveTo(target);
    const path = target?.getAttribute("href");
    if (path && path !== pathname) go(path);
  }

  function cancel() {
    drag.current = null;
    setPressed(false);
    moveTo(current());
  }

  useEffect(() => {
    const reset = () => cancel();
    const lift = () => {
      if (!drag.current?.moved) {
        drag.current = null;
        setPressed(false);
      }
    };
    window.addEventListener("blur", reset);
    window.addEventListener("pointerup", lift);
    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("pointerup", lift);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <nav
      ref={nav}
      className={phone ? "phone-tabs glass-tabs" : "site-nav glass-tabs"}
      aria-label={phone ? "Phone navigation" : "Main navigation"}
      data-pressed={pressed || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={cancel}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      {phone && <LiquidGlass />}
      <motion.span
        aria-hidden="true"
        className="nav-liquid-bubble"
        style={{ x, width: w, scaleX, scaleY }}
        initial={false}
        animate={{
          opacity: visible ? 1 : 0,
          scale: pressed && !reduce ? 1.07 : 1,
        }}
        transition={{
          opacity: { duration: 0.16 },
          scale: { type: "spring", stiffness: 600, damping: 30 },
        }}
      />
      {links.map(({ path, name, icon: Icon }) => (
        <NavLink key={path} to={path} end={path === "/"} draggable={false}>
          {phone && (
            <Icon className="glass-tab-icon" size={20} aria-hidden="true" />
          )}
          <span className="glass-tab-label">{name}</span>
        </NavLink>
      ))}
      {children}
    </nav>
  );
}

export function GlassGlyph({
  active,
  idle,
  selected,
}: {
  active: boolean;
  idle: ReactNode;
  selected: ReactNode;
}) {
  return (
    <span className="glass-glyph" aria-hidden="true" data-active={active}>
      <span>{idle}</span>
      <span>{selected}</span>
    </span>
  );
}
