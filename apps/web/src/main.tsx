// Keep the navigation and global alerts mounted across route changes.
import { createRoot } from "react-dom/client";
import { useEffect, useState, useLayoutEffect } from "react";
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
import { Bell, Menu, Moon, Sun, X, UserRound, Radio } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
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
import { QuickSearch, DrawCheck, Reveal, wipeTheme } from "./interactions";
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});
const links = [
  ["/", "Home"],
  ["/plan", "Plan journey"],
  ["/journeys", "My journeys"],
  ["/train", "Train tracker"],
  ["/weather", "Weather"],
  ["/disruptions", "Disruptions"],
];
function App() {
  const { pathname } = useLocation();
  const net = useNetwork();
  const state = useQuery({
    queryKey: ["state"],
    queryFn: loadState,
    refetchInterval: 5000,
    retry: false,
  });
  const [light, setLight] = useState(localStorage.theme === "day"),
    [open, toggle] = useState(false),
    [busy, setBusy] = useState(false),
    [toast, notify] = useState("");
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("day", light);
    localStorage.theme = light ? "day" : "night";
  }, [light]);
  useEffect(() => {
    toggle(false);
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
  const error = net.error || state.error;
  const count = state.data?.alerts.filter((a) => !a.read).length;
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <header>
        <div className="wrap bar">
          <Link to="/" className="logo">
            <img src="/mark.svg" alt="" />
            Fog Mode
          </Link>
          <nav className={open ? "open" : ""}>
            {links.map(([path, name]) => (
              <NavLink key={path} to={path} onClick={() => toggle(false)}>
                {({ isActive }) => (
                  <>
                    {name}
                    {name === "My journeys" &&
                      !!state.data?.journeys.length && <i />}
                    {isActive && (
                      <motion.span
                        layoutId="line"
                        transition={{ duration: 0.18 }}
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="tools">
            <QuickSearch live={!!net.data?.live} />
            <button
              aria-label="Toggle theme"
              onClick={(e) =>
                wipeTheme(e.currentTarget, () => setLight(!light))
              }
            >
              {light ? <Moon /> : <Sun />}
            </button>
            <Link aria-label="Notifications" to="/notifications">
              <Bell />
              {!!count && <i />}
            </Link>
            <Link
              to="/settings"
              className="avatar"
              aria-label="Account and settings"
            >
              {state.data?.name?.[0].toUpperCase() || <UserRound />}
            </Link>
            <button
              className="menu"
              aria-label="Navigation"
              aria-expanded={open}
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="main">
        <Reveal
          loading={(!net.data && !error) || (!state.data && !error)}
          lines={6}
        >
          <div className="screen" key={pathname}>
            {error && (
              <div role="alert" className="wrap panel">
                {error.message}{" "}
                <button className="secondary" onClick={() => location.reload()}>
                  Retry
                </button>
              </div>
            )}
            {net.data && state.data ? (
              <Context.Provider
                value={{ net: net.data, state: state.data, run, busy, notify }}
              >
                {pathname !== "/" && (
                  <div className="wrap mode">
                    <Radio />{" "}
                    {pathname.startsWith("/train") && net.data.live
                      ? "Live lookup and demo timetable · IST"
                      : "Simulation and replay · Simulated trains · " +
                        (net.data.weatherSource === "Open-Meteo"
                          ? "Open-Meteo weather"
                          : net.data.weatherSource === "Mixed"
                            ? "Open-Meteo and sample weather"
                            : "Sample weather") +
                        " · IST"}
                  </div>
                )}
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/plan" element={<Planner />} />
                  <Route path="/journeys" element={<Journeys />} />
                  <Route path="/journeys/:id" element={<Command />} />
                  <Route path="/train/:id?" element={<Tracker />} />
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
          </div>
        </Reveal>
      </main>
      <footer className="wrap split">
        <span>Fog Mode · Simulated and replayed journeys · All times IST</span>
        <a
          href="https://enquiry.indianrail.gov.in/ntes/"
          target="_blank"
          rel="noreferrer"
        >
          Verify real trains on NTES ↗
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
