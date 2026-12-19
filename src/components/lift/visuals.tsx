import type { ReactNode } from "react";
import { guideFor } from "@/lib/exercise-guides";
import type { DayType } from "@/lib/planner";
import type { ExerciseKind } from "@/lib/types";

/**
 * Visual language for the Lift tab (Josh's choice, 2026-12-19: option A, visual refresh).
 * Each part of a session has its own color and icon; every exercise row shows its photo.
 * Text on the tinted blocks uses the 700 shades so it stays readable (WCAG AA).
 */
export type SectionKey = "warmup" | "strength" | "cardio" | "stretch";

export const SECTION: Record<SectionKey, { label: string; tint: string; ink: string; tile: string; ring: string; icon: ReactNode }> = {
  warmup: { label: "Warm-up", tint: "bg-orange-50", ink: "text-orange-700", tile: "bg-gradient-to-br from-amber-400 to-orange-500", ring: "ring-orange-200", icon: <FlameIcon /> },
  strength: { label: "Lifting", tint: "bg-emerald-50", ink: "text-emerald-700", tile: "bg-gradient-to-br from-lime-400 to-emerald-600", ring: "ring-emerald-200", icon: <DumbbellIcon /> },
  cardio: { label: "Cardio", tint: "bg-rose-50", ink: "text-rose-700", tile: "bg-gradient-to-br from-pink-400 to-rose-600", ring: "ring-rose-200", icon: <HeartIcon /> },
  stretch: { label: "Stretch", tint: "bg-violet-50", ink: "text-violet-700", tile: "bg-gradient-to-br from-fuchsia-400 to-violet-600", ring: "ring-violet-200", icon: <LotusIcon /> },
};

export const sectionOfKind = (k: ExerciseKind | undefined): SectionKey => (k === "warmup" ? "warmup" : k === "cardio" ? "cardio" : k === "stretch" ? "stretch" : "strength");

/** Hero gradients per session type; deep enough for white text. */
export const DAY_GRADIENT: Record<DayType, string> = {
  full: "from-sky-700 via-blue-700 to-indigo-700",
  push: "from-orange-700 via-red-700 to-rose-700",
  pull: "from-cyan-700 via-sky-700 to-indigo-700",
  legs: "from-emerald-700 via-teal-700 to-cyan-800",
  upper: "from-violet-700 via-purple-700 to-fuchsia-700",
  lower: "from-teal-700 via-emerald-700 to-green-800",
  circuit: "from-amber-700 via-orange-700 to-red-700",
  cardio: "from-rose-700 via-pink-700 to-fuchsia-700",
  mobility: "from-indigo-700 via-violet-700 to-purple-700",
};

/** Exercise photo (start position), or a colored icon tile when there is no photo. */
export function ExerciseThumb({ name, kind, size = "md" }: { name: string; kind?: ExerciseKind; size?: "sm" | "md" | "lg" }) {
  const g = guideFor(name);
  const box = size === "lg" ? "size-16 rounded-2xl" : size === "sm" ? "size-9 rounded-lg" : "size-12 rounded-xl";
  if (!g) {
    const s = SECTION[sectionOfKind(kind)];
    return (
      <span className={`${box} ${s.tile} flex shrink-0 items-center justify-center text-white`} aria-hidden>
        <span className={size === "sm" ? "size-4" : "size-6"}>{s.icon}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={g.images[0]} alt="" loading="lazy" className={`${box} shrink-0 bg-surface-2 object-cover`} />
  );
}

/** Progress ring for the week: done of target. */
export function WeekRing({ done, target, size = 64 }: { done: number; target: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const frac = target > 0 ? Math.min(1, done / target) : 0;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} aria-label={`${done} of ${target} workouts this week`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.25)" strokeWidth="6" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} />
      </svg>
      <span className="absolute text-center leading-none">
        <span className="block text-lg font-bold tabular-nums">{done}/{target}</span>
        <span className="block text-[9px] font-medium uppercase tracking-wide opacity-90">week</span>
      </span>
    </span>
  );
}

function svg(path: ReactNode) {
  return (
    <svg viewBox="0 0 24 24" className="size-full" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {path}
    </svg>
  );
}
export function FlameIcon() {
  return svg(<path d="M12 3c1 3.5-1.5 5-3 7.2-1 1.5-1.5 2.7-1.5 4.1A4.5 4.5 0 0 0 12 19a4.5 4.5 0 0 0 4.5-4.6c0-2.2-1.2-3.9-2.4-5.2-.2 1.4-.8 2.4-1.8 2.9.4-3.1-.1-6.2-.3-9.1Z" />);
}
export function DumbbellIcon() {
  return svg(<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />);
}
export function HeartIcon() {
  return svg(<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z M8 12h2l1-2 2 4 1-2h2" />);
}
export function LotusIcon() {
  return svg(<path d="M12 19c-4 0-7-2-8-5 2 0 4 .5 5.5 1.7M12 19c4 0 7-2 8-5-2 0-4 .5-5.5 1.7M12 19c-2.5-2-3.5-4.5-3-8 1.2.6 2.3 1.6 3 3 .7-1.4 1.8-2.4 3-3 .5 3.5-.5 6-3 8Z" />);
}
export function ClockIcon() {
  return svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
}
export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-full" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.2-6.5a1 1 0 0 0 0-1.7L9.5 4.6A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}
