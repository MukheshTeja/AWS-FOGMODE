import type { ComponentProps } from "react";
import { CalendarDays } from "lucide-react";

export function formatDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").reverse().join("/")
    : value;
}

type DateFieldProps = Omit<ComponentProps<"input">, "type" | "value"> & {
  label: string;
  value: string;
};

export function DateField({
  label,
  value,
  className = "",
  ...props
}: DateFieldProps) {
  return (
    <label className={"local-date " + className}>
      <span>{label}</span>
      <strong aria-hidden="true">{formatDate(value) || "DD/MM/YYYY"}</strong>
      <CalendarDays aria-hidden="true" size={18} />
      <input
        {...props}
        aria-label={label}
        type="date"
        value={value}
        onClick={(event) => {
          try {
            event.currentTarget.showPicker?.();
          } catch {
            // The browser can still provide its native date input.
          }
        }}
      />
    </label>
  );
}
