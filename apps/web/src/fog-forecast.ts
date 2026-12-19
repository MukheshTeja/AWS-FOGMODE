export type WeatherStation = {
  code: string;
  name: string;
  lat: number;
  lng: number;
};

export type Visibility = {
  visibilityM: number | null;
  level: "very_dense" | "dense" | "moderate" | "shallow" | "clear" | "unknown";
};

export type FogStop = WeatherStation & Visibility & { time: string };

export function visibilityBand(value: number | null): Visibility["level"] {
  if (value == null) return "unknown";
  if (value < 50) return "very_dense";
  if (value < 200) return "dense";
  if (value < 500) return "moderate";
  if (value < 1000) return "shallow";
  return "clear";
}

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

export const fogLabel = (s: Visibility) =>
  s.visibilityM == null
    ? "No forecast"
    : `${s.visibilityM >= 1000 ? (s.visibilityM / 1000).toFixed(1) + " km" : s.visibilityM + " m"} visibility`;
