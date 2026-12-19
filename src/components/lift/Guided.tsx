"use client";

import { useEffect, useRef, useState } from "react";
import { guideFor } from "@/lib/exercise-guides";
import type { Step } from "@/lib/session-steps";
import type { ExerciseKind } from "@/lib/types";
import { SECTION, sectionOfKind, type SectionKey } from "./visuals";

/** Section key for a step, for colors and icons. */
export const stepSection = (s: Step): SectionKey => (s.kind === "strength" ? "strength" : s.section);

const BAR: Record<SectionKey, string> = {
  warmup: "bg-orange-500",
  strength: "bg-emerald-500",
  cardio: "bg-rose-500",
  stretch: "bg-violet-500",
};

/** One segment per step, colored by section; done segments are full, the current one pulses. */
export function ProgressSegments({ steps, index, done, onJump }: { steps: Step[]; index: number; done: boolean[]; onJump: (i: number) => void }) {
  return (
    <div className="flex gap-1" role="tablist" aria-label="Workout steps">
      {steps.map((s, i) => {
        const key = stepSection(s);
        return (
          <button
            key={i}
            role="tab"
            aria-selected={i === index}
            aria-label={`Step ${i + 1}${done[i] ? ", done" : ""}`}
            onClick={() => onJump(i)}
            className="h-6 flex-1 py-2"
          >
            <span
              className={`block h-2 rounded-full transition ${done[i] ? BAR[key] : i === index ? `${BAR[key]} opacity-60` : "bg-line"} ${
                i === index ? "ring-2 ring-offset-1 ring-slate-900/70" : ""
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/** Large start and end photos, or a big colored icon tile when there is no photo. */
export function StepMedia({ name, kind, onOpen }: { name: string; kind?: ExerciseKind; onOpen: () => void }) {
  const g = guideFor(name);
  const s = SECTION[sectionOfKind(kind)];
  if (!g) {
    return (
      <button onClick={onOpen} className={`flex aspect-[12/5] w-full items-center justify-center rounded-3xl ${s.tile} text-white`} aria-label={`How to do ${name}`}>
        <span className="size-20 opacity-90">{s.icon}</span>
      </button>
    );
  }
  return (
    <button onClick={onOpen} className="relative grid w-full grid-cols-2 gap-1.5 overflow-hidden rounded-3xl" aria-label={`How to do ${name}`}>
      {g.images.map((src, i) => (
        <span key={src} className="relative block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`${name}, ${i === 0 ? "start" : "end"} position`} className="aspect-[6/5] w-full bg-surface-2 object-cover" />
          <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{i === 0 ? "Start" : "End"}</span>
        </span>
      ))}
    </button>
  );
}

function Ring({ fraction, color, size, children }: { fraction: number; color: string; size: number; children: React.ReactNode }) {
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth="12" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0, Math.min(1, fraction))} ${c}`}
          style={{ transition: "stroke-dasharray 0.25s linear" }}
        />
      </svg>
      <span className="absolute text-center">{children}</span>
    </span>
  );
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const RING_COLOR: Record<SectionKey, string> = { warmup: "#f97316", strength: "#10b981", cardio: "#f43f5e", stretch: "#8b5cf6" };

/** Countdown for a timed step: start, pause, reset; calls onComplete once when it reaches zero. */
export function TimedRing({ seconds, section, onComplete, disabled }: { seconds: number; section: SectionKey; onComplete: () => void; disabled?: boolean }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  const fired = useRef(false);

  useEffect(() => {
    if (endsAt == null) return;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        clearInterval(id);
        setEndsAt(null);
        if (!fired.current) {
          fired.current = true;
          try {
            navigator.vibrate?.([200, 100, 200]);
          } catch {}
          onComplete();
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt, onComplete]);

  const running = endsAt != null;
  return (
    <div className="flex flex-col items-center gap-4">
      <Ring fraction={left / seconds} color={RING_COLOR[section]} size={168}>
        <span className="block text-4xl font-bold tabular-nums">{clock(left)}</span>
        <span className="block text-xs font-semibold uppercase tracking-wide text-muted">{running ? "Go" : left === 0 ? "Done" : "Ready"}</span>
      </Ring>
      <div className="flex gap-3">
        {!running ? (
          <button
            disabled={disabled || left === 0}
            onClick={() => setEndsAt(Date.now() + left * 1000)}
            className="h-12 rounded-2xl bg-slate-900 px-6 font-bold text-white disabled:opacity-40"
          >
            {left < seconds && left > 0 ? "Resume" : "Start timer"}
          </button>
        ) : (
          <button onClick={() => setEndsAt(null)} className="h-12 rounded-2xl bg-slate-900 px-6 font-bold text-white">
            Pause
          </button>
        )}
        {left < seconds && (
          <button
            onClick={() => {
              setEndsAt(null);
              setLeft(seconds);
              fired.current = false;
            }}
            className="h-12 rounded-2xl border border-line bg-white px-5 font-semibold"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

/** Circular rest countdown shown under the sets after logging one. */
export function RestRing({ until, total, onAdd, onDone }: { until: number; total: number; onAdd: (s: number) => void; onDone: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (left > 0) return;
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {}
  }, [left]);
  return (
    <div role="timer" aria-live="polite" className="flex items-center gap-4 rounded-3xl bg-emerald-50 p-4">
      <Ring fraction={total > 0 ? left / total : 0} color="#10b981" size={96}>
        <span className="block text-xl font-bold tabular-nums">{clock(left)}</span>
      </Ring>
      <div className="flex-1">
        <p className="font-bold text-emerald-700">{left === 0 ? "Rest done. Next set." : "Rest"}</p>
        <div className="mt-2 flex gap-2">
          {left > 0 && (
            <button onClick={() => onAdd(30)} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold">
              +30 s
            </button>
          )}
          <button onClick={onDone} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold">
            {left === 0 ? "OK" : "Skip"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Horizontal swipe on the step area: left goes next, right goes back. */
export function useSwipe(onNext: () => void, onPrev: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      // Ignore taps, vertical scrolls and swipes that start on inputs.
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (dx < 0) onNext();
      else onPrev();
    },
  };
}
