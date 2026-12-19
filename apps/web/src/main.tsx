// Keep the navigation and global alerts mounted across route changes.
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, useLayoutEffect } from "react";
import {
  BrowserRouter,
  Link,
  NavLink,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Bell,
  Moon,
  Sun,
  X,
  UserRound,
  Radio,
  Search,
  Home as HomeIcon,
  Route as RouteIcon,
  TrainFront,
  Ticket,
  CloudFog,
} from "lucide-react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type Variants,
} from "motion/react";
import { Context, loadState, useNetwork } from "./data";
import { Home, Planner } from "./planner";
import { Journeys, Command } from "./journeys";
import {
  WeatherPage,
  Disruptions,
  Tracker,
  Notifications,
  Account,
  Settings,
} from "./pages";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./express.css";
import "./travel.css";
import { QuickSearch, DrawCheck, Reveal, wipeTheme } from "./interactions";
import { LiveHome, LivePlanner } from "./journey-ui";
import { WhatIf } from "./whatif";
import { useAlertPopups } from "./notify";
import { LiquidGlass } from "./brand-effects";
import { GlassGlyph, GlassNavigation } from "./glass-navigation";
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});
const links = [
  { path: "/", name: "Home", icon: HomeIcon },
  { path: "/plan", name: "Plan", icon: RouteIcon },
  { path: "/train", name: "Track", icon: TrainFront },
  { path: "/weather", name: "Weather", icon: CloudFog },
];
// The phone tab bar has no room for the header's "My journeys" link, so it
// gets its own tab.
const phoneLinks = [
  ...links.slice(0, 3),
  { path: "/journeys", name: "Journeys", icon: Ticket },
  ...links.slice(3),
];
// Page order for directional transitions: forward slides in from the right.
const order = [
  "/",
  "/plan",
  "/journeys",
  "/train",
  "/what-if",
  "/weather",
  "/disruptions",
  "/notifications",
  "/settings",
  "/login",
  "/register",
];
const rank = (path: string) => {
  const i = order.findIndex((p) => p !== "/" && path.startsWith(p));
  return path === "/" ? 0 : i < 0 ? order.length : i;
};
const ease = [0.23, 1, 0.32, 1] as const;
const page: Variants = {
  enter: (d: number) => ({ opacity: 0, x: d * 28, scale: 0.992 }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: { duration: 0.34, ease },
  },
  exit: (d: number) => ({
    opacity: 0,
    x: d * -18,
    scale: 0.996,
    transition: { duration: 0.16, ease },
  }),
};
function App() {
  const location = useLocation();
  const { pathname } = location;
  const previous = useRef(pathname);
  const direction = useRef(0);
  if (previous.current !== pathname) {
    direction.current = Math.sign(rank(pathname) - rank(previous.current));
    previous.current = pathname;
  }
  const net = useNetwork();
  const state = useQuery({
    queryKey: ["state"],
    queryFn: loadState,
    refetchInterval: 5000,
    retry: false,
  });
  const [light, setLight] = useState(localStorage.theme !== "night"),
    [searchOpen, setSearchOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [toast, notify] = useState("");
  const searchButton = useRef<HTMLButtonElement>(null);
  function closeSearch() {
    setSearchOpen(false);
    searchButton.current?.focus();
  }
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("day", light);
    localStorage.theme = light ? "day" : "night";
  }, [light]);
  useEffect(() => {
    setSearchOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    notify("");
    setBusy(true);
    try {
      await fn();
      await client.invalidateQueries({ queryKey: ["state"] });
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useAlertPopups(state.data?.alerts);
  const error = net.error || state.error;
  const count = state.data?.alerts.filter((a) => !a.read).length;
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <header className="site-header">
        <div className="wrap bar glass-bar">
          <LiquidGlass />
          <Link to="/" className="logo">
            <span className="site-mark" aria-hidden="true" />
            Rail Relay
          </Link>
          <GlassNavigation links={links}>
            <NavLink to="/journeys">My journeys</NavLink>
          </GlassNavigation>
          <div className="tools glass-controls">
            <button
              ref={searchButton}
              aria-label="Search trains"
              aria-expanded={searchOpen}
              aria-controls={searchOpen ? "quick-train-search" : undefined}
              onClick={() => setSearchOpen((value) => !value)}
            >
              <GlassGlyph
                active={searchOpen}
                idle={<Search />}
                selected={<X />}
              />
            </button>
            <button
              aria-label="Toggle theme"
              aria-pressed={!light}
              onClick={(e) => {
                const change = () => setLight((value) => !value);
                if (e.detail === 0) change();
                else wipeTheme(e.currentTarget, change);
              }}
            >
              <GlassGlyph active={!light} idle={<Moon />} selected={<Sun />} />
            </button>
            <Link
              aria-label={
                count ? count + " unread notifications" : "Notifications"
              }
              to="/notifications"
            >
              <Bell />
              {!!count && <i />}
            </Link>
            <NavLink
              to="/settings"
              className="avatar"
              aria-label="Account and settings"
            >
              {state.data?.name?.[0].toUpperCase() || <UserRound />}
            </NavLink>
          </div>
        </div>
        {searchOpen && (
          <QuickSearch
            demo={!!net.data?.demo && !net.data.live}
            onClose={closeSearch}
          />
        )}
      </header>
      <GlassNavigation links={phoneLinks} phone />
      <main id="main">
        <Reveal
          loading={(!net.data && !error) || (!state.data && !error)}
          lines={6}
        >
          <AnimatePresence
            mode="popLayout"
            initial={false}
            custom={direction.current}
          >
            <motion.div
              className="screen"
              key={pathname}
              custom={direction.current}
              variants={page}
              initial="enter"
              animate="center"
              exit="exit"
            >
              {error && (
                <div role="alert" className="wrap panel">
                  {error.message}{" "}
                  <button
                    className="secondary"
                    onClick={() => window.location.reload()}
                  >
                    Retry
                  </button>
                </div>
              )}
              {net.data && state.data ? (
                <Context.Provider
                  value={{
                    net: net.data,
                    state: state.data,
                    run,
                    busy,
                    notify,
                  }}
                >
                  {net.data.demo && pathname !== "/" && (
                    <div className="wrap mode">
                      <Radio />{" "}
                      {pathname.startsWith("/train") && net.data.live
                        ? "Train reports and demo schedules · IST"
                        : "Demo journeys · IST"}
                    </div>
                  )}
                  <Routes location={location}>
                    <Route
                      path="/"
                      element={net.data.demo ? <Home /> : <LiveHome />}
                    />
                    <Route
                      path="/plan"
                      element={net.data.demo ? <Planner /> : <LivePlanner />}
                    />
                    <Route path="/journeys" element={<Journeys />} />
                    <Route path="/journeys/:id" element={<Command />} />
                    <Route path="/train/:id?" element={<Tracker />} />
                    <Route path="/what-if" element={<WhatIf />} />
                    <Route path="/weather" element={<WeatherPage />} />
                    <Route path="/disruptions" element={<Disruptions />} />
                    <Route path="/notifications" element={<Notifications />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/login" element={<Account />} />
                    <Route path="/register" element={<Account />} />
                    <Route
                      path="*"
                      element={
                        <Link className="wrap" to="/">
                          Return home
                        </Link>
                      }
                    />
                  </Routes>
                </Context.Provider>
              ) : (
                !error && (
                  <div className="wrap skeleton" role="status">
                    Loading timetable…
                  </div>
                )
              )}
            </motion.div>
          </AnimatePresence>
        </Reveal>
      </main>
      <footer className="wrap split">
        <span>
          Rail Relay{net.data?.demo && " · Simulated and replayed journeys"} · All
          times IST
        </span>
        <Link to="/disruptions">Service advisories</Link>
        <a
          href="https://enquiry.indianrail.gov.in/ntes/"
          target="_blank"
          rel="noreferrer"
        >
          Check official train status ↗
        </a>
      </footer>
      {toast && (
        <div className="toast" role="status">
          {/^(Preferences saved|Simulation updated|Monitoring switched|Update queued|Replay started|Scenario started)$/.test(
            toast,
          ) && <DrawCheck />}
          {toast}
          <button aria-label="Dismiss" onClick={() => notify("")}>
            <X />
          </button>
        </div>
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {
    // The website remains available when service workers are disabled.
  });
}
