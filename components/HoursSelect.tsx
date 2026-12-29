"use client";

// Every hours field on the site is a drop-down, in half-hour steps.
export default function HoursSelect({ value, onChange, min = 0.5, max = 12, className = "", id, label }: { value: number | string; onChange: (v: number) => void; min?: number; max?: number; className?: string; id?: string; label?: string }) {
  const opts: number[] = [];
  for (let h = min; h <= max + 1e-9; h += 0.5) opts.push(Math.round(h * 2) / 2);
  return (
    <select id={id} aria-label={label ?? "Hours"} value={String(Number(value))} onChange={(e) => onChange(Number(e.target.value))} className={className || "rounded-lg border border-[#C9D6CC] bg-white px-3 py-2"}>
      {opts.map((h) => <option key={h} value={h}>{h} hr{h === 1 ? "" : "s"}</option>)}
    </select>
  );
}
