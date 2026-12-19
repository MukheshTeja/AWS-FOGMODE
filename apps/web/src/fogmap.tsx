import { useEffect, useRef, useState } from "react";
import {
  LngLatBounds,
  Map,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  fogColor,
  fogLabel,
  type Visibility,
  type WeatherStation,
} from "./fog-forecast";

// Use the worker bundle emitted by Vite.
setWorkerUrl(workerUrl);

// OpenFreeMap vector tiles (no API key) rendered with MapLibre GL.
export default function FogMap({
  stops,
  forecasts,
  selected,
  onSelect,
  drawRoute = true,
}: {
  stops: WeatherStation[];
  forecasts: Visibility[];
  selected: number;
  onSelect: (i: number) => void;
  drawRoute?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const markers = useRef<Marker[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const pick = useRef(onSelect);
  pick.current = onSelect;

  useEffect(() => {
    if (!box.current || !stops.length) return;
    let m: Map;
    try {
      m = new Map({
        container: box.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [stops[0].lng, stops[0].lat],
        zoom: 5,
        scrollZoom: false,
        attributionControl: {
          compact: false,
          customAttribution:
            "© OpenStreetMap contributors, <a href='https://openfreemap.org'>OpenFreeMap</a>",
        },
      });
    } catch {
      setUnavailable(true);
      return;
    }
    setUnavailable(false);
    map.current = m;
    m.on("error", (event) => {
      if (event.error.message.includes("/styles/liberty")) setUnavailable(true);
    });
    m.addControl(new NavigationControl({ showCompass: false }));
    m.on("load", () => {
      if (!drawRoute || stops.length < 2) return;
      m.addSource("route", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: stops.map((s) => [s.lng, s.lat]),
          },
        },
      });
      // Straight lines between stops: approximate, not surveyed track.
      m.addLayer({
        id: "route",
        type: "line",
        source: "route",
        paint: {
          "line-color": "#475569",
          "line-width": 3,
          "line-dasharray": [2, 2],
        },
      });
    });
    const bounds = new LngLatBounds();
    stops.forEach((s, i) => {
      bounds.extend([s.lng, s.lat]);
      const el = document.createElement("div");
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      el.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick.current(i);
        }
      };
      Object.assign(el.style, {
        width: "18px",
        height: "18px",
        minWidth: "0",
        minHeight: "0",
        boxSizing: "border-box",
        borderRadius: "50%",
        border: "3px solid #fff",
        boxShadow: "0 0 0 1px #0f172a",
        cursor: "pointer",
        padding: "0",
      });
      el.onclick = () => pick.current(i);
      markers.current.push(
        new Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(m),
      );
    });
    const fit = () =>
      m.fitBounds(bounds, { padding: 48, duration: 0, maxZoom: 9 });
    fit();
    // The panel can settle after the map mounts; keep the canvas and view in step.
    const resize = new ResizeObserver(() => {
      m.resize();
      if (!drawRoute) fit();
    });
    resize.observe(box.current);
    return () => {
      resize.disconnect();
      markers.current = [];
      m.remove();
      map.current = null;
    };
  }, [stops, drawRoute]);

  useEffect(() => {
    markers.current.forEach((mk, i) => {
      const pin = mk.getElement();
      const forecast = forecasts[i];
      const label = `${stops[i].name}: ${forecast ? fogLabel(forecast) : "No forecast"}`;
      pin.setAttribute("aria-label", label);
      pin.title = label;
      pin.setAttribute("aria-pressed", String(i === selected));
      pin.style.background = fogColor[forecast?.level ?? "unknown"];
      pin.style.outline = i === selected ? "3px solid #2563eb" : "";
    });
  }, [selected, stops, forecasts]);

  useEffect(() => {
    const s = stops[selected];
    if (s && drawRoute)
      map.current?.easeTo({ center: [s.lng, s.lat], duration: 400 });
  }, [selected, stops, drawRoute]);

  return (
    <>
      <div
        ref={box}
        className="fogmap"
        hidden={unavailable}
        role="region"
        aria-label={
          drawRoute
            ? "Route map with forecast visibility at each stop"
            : "Station weather map"
        }
      />
      {unavailable && (
        <p role="status">
          The map is unavailable. Station forecasts are listed alongside it.
        </p>
      )}
    </>
  );
}
