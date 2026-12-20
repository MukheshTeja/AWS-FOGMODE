import { useApp, type Pref } from "./data";
export function Preferences({ p, set }: { p: Pref; set: (v: Pref) => void }) {
  const { net } = useApp();
  return (
    <div className="fields">
      <label>
        Passenger
        <select
          value={p.profile}
          onChange={(e) => set({ ...p, profile: e.target.value })}
        >
          {Object.keys(net.profiles).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Platforms
        <select
          value={p.platform}
          onChange={(e) => set({ ...p, platform: e.target.value })}
        >
          {["Reported", "Same", "Different", "Unknown"].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Extra walking time (min)
        <input
          type="number"
          min={0}
          max={90}
          value={p.extra}
          onChange={(e) =>
            set({ ...p, extra: Math.max(0, Math.min(90, +e.target.value)) })
          }
        />
      </label>
    </div>
  );
}
