import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

// Vite cannot resolve MapLibre's worker from the pre-bundled dependency.
maplibregl.setWorkerUrl(workerUrl);

export type FogStop = {
  code: string;
  name: string;
  lat: number;
  lng: number;
  time: string;
  visibilityM: number | null;
  level: "very_dense" | "dense" | "moderate" | "shallow" | "clear" | "unknown";
};
export const fogColor: Record<FogStop["level"], string> = {
  very_dense: "#7f1d1d",
  dense: "#b91c1c",
  moderate: "#ea580c",
  shallow: "#ca8a04",
  clear: "#15803d",
  unknown: "#6b7280",
};
export const bandLabel: Record<FogStop["level"], string> = {
  very_dense: "Very dense fog (<50 m)",
  dense: "Dense fog (50–199 m)",
  moderate: "Moderate fog (200–499 m)",
  shallow: "Shallow fog (500–999 m)",
  clear: "No fog (1 km or more)",
  unknown: "No forecast",
};
export const fogLabel = (s: FogStop) =>
  s.visibilityM == null
    ? "No forecast"
    : `${s.visibilityM >= 1000 ? (s.visibilityM / 1000).toFixed(1) + " km" : s.visibilityM + " m"} visibility`;

// OpenFreeMap vector tiles (no API key) rendered with MapLibre GL.
export function FogMap({
  stops,
  selected,
  onSelect,
}: {
  stops: FogStop[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const pick = useRef(onSelect);
  pick.current = onSelect;

  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({
      container: box.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [stops[0].lng, stops[0].lat],
      zoom: 5,
      attributionControl: {
        compact: false,
        customAttribution:
          "© OpenStreetMap contributors, <a href='https://openfreemap.org'>OpenFreeMap</a>",
      },
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    m.on("load", () => {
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
    const bounds = new maplibregl.LngLatBounds();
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
      el.setAttribute("aria-label", `${s.name}: ${fogLabel(s)}`);
      Object.assign(el.style, {
        width: "18px",
        height: "18px",
        minWidth: "0",
        minHeight: "0",
        boxSizing: "border-box",
        borderRadius: "50%",
        border: "3px solid #fff",
        background: fogColor[s.level],
        boxShadow: "0 0 0 1px #0f172a",
        cursor: "pointer",
        padding: "0",
      });
      el.onclick = () => pick.current(i);
      markers.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([s.lng, s.lat])
          .addTo(m),
      );
    });
    m.fitBounds(bounds, { padding: 40, duration: 0, maxZoom: 9 });
    return () => {
      markers.current = [];
      m.remove();
      map.current = null;
    };
  }, [stops]);

  useEffect(() => {
    const s = stops[selected];
    markers.current.forEach((mk, i) => {
      mk.getElement().style.transform = "";
      mk.getElement().style.outline = i === selected ? "3px solid #2563eb" : "";
    });
    if (s) map.current?.easeTo({ center: [s.lng, s.lat], duration: 400 });
  }, [selected, stops]);

  return (
    <div
      ref={box}
      className="fogmap"
      role="region"
      aria-label="Route map with forecast visibility at each stop"
    />
  );
}
