"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { loadBlocks, loadLastSessions, loadLibrary, loadProfile, normalizeSet } from "@/lib/lift-data";
import { kindOf, type PlanTimedItem } from "@/lib/planner";
import { muscleLabel } from "@/lib/lifting";
import { roundWeight, suggestNext, type Suggestion } from "@/lib/progression";
import { fromKg, toKg } from "@/lib/units";
import type { Exercise, Location, RoutineExercise, WeightUnit, WorkoutBlock, WorkoutLog, WorkoutSet } from "@/lib/types";
import { Button, Card } from "../ui";
import { ExerciseGuideSheet } from "./ExerciseGuideSheet";
import { ExerciseThumb, SECTION } from "./visuals";
import { ProgressSegments, RestRing, StepMedia, TimedRing, stepSection, useSwipe } from "./Guided";
import { buildSteps, firstOpenStep, isStepDone, stepKey, type Step } from "@/lib/session-steps";
import { ExercisePicker } from "./ExercisePicker";
import { RestTimer } from "./RestTimer";

interface Target {
  sets: number;
  repMin: number;
  repMax: number;
  rest: number;
}
const DEFAULT_TARGET: Target = { sets: 3, repMin: 8, repMax: 12, rest: 90 };

type Draft = { weight: string; reps: string };

/** Timestamp `seconds` from now (or from `base`). Kept outside the component for render purity. */
const secondsFromNow = (seconds: number, base?: number | null) => (base ?? Date.now()) + seconds * 1000;

export function ActiveSession({ workoutId, userId }: { workoutId: string; userId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [workout, setWorkout] = useState<WorkoutLog | null>(null);
  const [unit, setUnit] = useState<WeightUnit>("lb");
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [location, setLocation] = useState<Location | null>(null);
  const [items, setItems] = useState<RoutineExercise[]>([]);
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [last, setLast] = useState<Map<string, WorkoutSet[]>>(new Map());
  const [extra, setExtra] = useState<string[]>([]); // exercises added during the session
  const [extraRows, setExtraRows] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState<string | null>(null); // set id being edited
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [guide, setGuide] = useState<string | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocks, setBlocks] = useState<WorkoutBlock[]>([]);
  const [timer, setTimer] = useState<{ until: number; name: string } | null>(null);
  // Guided view shows one step at a time (Josh's choice, 2026-12-19); the list view stays one tap away.
  const [view, setView] = useState<"guided" | "list">("guided");
  const [stepIndex, setStepIndex] = useState<number | null>(null);

  const reloadSets = useCallback(async () => {
    const { data } = await supabase.from("workout_sets").select("*").eq("workout_id", workoutId).order("created_at");
    setSets(((data ?? []) as WorkoutSet[]).map(normalizeSet));
  }, [supabase, workoutId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: w, error: wErr } = await supabase.from("workout_logs").select("*").eq("id", workoutId).single();
        if (wErr || !w) throw new Error("Workout not found");
        const [profile, lib, re, loc, s, b] = await Promise.all([
          loadProfile(supabase, userId),
          loadLibrary(supabase),
          w.routine_id
            ? supabase.from("routine_exercises").select("*").eq("routine_id", w.routine_id).order("position")
            : Promise.resolve({ data: [] as RoutineExercise[] }),
          w.location_id ? supabase.from("locations").select("*").eq("id", w.location_id).single() : Promise.resolve({ data: null }),
          supabase.from("workout_sets").select("*").eq("workout_id", workoutId).order("created_at"),
          loadBlocks(supabase, workoutId),
        ]);
        if (cancelled) return;
        // A planned session carries its own lifting targets; a routine session reads them from the routine.
        const plan = (w as WorkoutLog).plan;
        const routineItems = plan
          ? plan.strength.map(
              (p, i) =>
                ({ id: `plan-${i}`, routine_id: "", exercise_id: p.exercise_id, position: i, target_sets: p.sets, rep_min: p.rep_min, rep_max: p.rep_max, rest_seconds: p.rest }) as RoutineExercise,
            )
          : ((re.data ?? []) as RoutineExercise[]);
        setBlocks(b);
        const existing = ((s.data ?? []) as WorkoutSet[]).map(normalizeSet);
        const ids = [...new Set([...routineItems.map((i) => i.exercise_id), ...existing.map((x) => x.exercise_id)])];
        const history = await loadLastSessions(supabase, userId, ids, workoutId);
        if (cancelled) return;
        setWorkout(w as WorkoutLog);
        setUnit(profile?.weight_unit ?? "lb");
        setLibrary(lib);
        setItems(routineItems);
        setLocation((loc.data as Location | null) ?? null);
        setSets(existing);
        setLast(history);
        setExtra(ids.filter((id) => !routineItems.some((i) => i.exercise_id === id)));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load the workout");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, workoutId, userId]);

  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  const order = [...items.map((i) => i.exercise_id), ...extra.filter((id) => !items.some((i) => i.exercise_id === id))];

  const targetFor = (exerciseId: string): Target => {
    const i = items.find((x) => x.exercise_id === exerciseId);
    return i ? { sets: i.target_sets, repMin: i.rep_min, repMax: i.rep_max, rest: i.rest_seconds } : DEFAULT_TARGET;
  };

  async function addExercise(e: Exercise) {
    setPicking(false);
    if (order.includes(e.id)) return;
    setExtra((cur) => [...cur, e.id]);
    const history = await loadLastSessions(supabase, userId, [e.id], workoutId);
    setLast((cur) => new Map([...cur, ...history]));
  }

  async function logSet(exerciseId: string, setNumber: number, draft: Draft, existing?: WorkoutSet) {
    const reps = Math.round(Number(draft.reps));
    const weight = draft.weight === "" ? 0 : Number(draft.weight);
    if (!Number.isFinite(reps) || reps < 0 || !Number.isFinite(weight) || weight < 0) {
      setError("Enter a weight and reps.");
      return;
    }
    setBusy(true);
    setError(null);
    const values = { reps, weight_kg: Math.round(toKg(weight, unit) * 100) / 100 };
    const { error } = existing
      ? await supabase.from("workout_sets").update(values).eq("id", existing.id)
      : await supabase.from("workout_sets").insert({
          ...values,
          workout_id: workoutId,
          user_id: userId,
          household_id: workout!.household_id,
          exercise_id: exerciseId,
          set_number: setNumber,
        });
    setBusy(false);
    if (error) return setError(error.message);
    setEditing(null);
    if (!existing) setRestUntil(secondsFromNow(targetFor(exerciseId).rest));
    await reloadSets();
  }

  async function removeSet(s: WorkoutSet) {
    const { error } = await supabase.from("workout_sets").delete().eq("id", s.id);
    if (error) return setError(error.message);
    setEditing(null);
    await reloadSets();
  }

  async function toggleBlock(item: PlanTimedItem, section: WorkoutBlock["section"]) {
    if (!workout) return;
    setError(null);
    const done = blocks.find((b) => b.exercise_id === item.exercise_id && b.section === section);
    const { error } = done
      ? await supabase.from("workout_blocks").delete().eq("id", done.id)
      : await supabase.from("workout_blocks").insert({
          workout_id: workoutId,
          user_id: userId,
          household_id: workout.household_id,
          exercise_id: item.exercise_id,
          section,
          seconds: item.seconds,
        });
    if (error) return setError(error.message);
    setBlocks(await loadBlocks(supabase, workoutId));
  }

  const logged = sets.length + blocks.length;

  async function finish() {
    if (!workout) return;
    setBusy(true);
    if (logged === 0) {
      await supabase.from("workout_logs").delete().eq("id", workout.id);
      router.push("/lift");
      return;
    }
    const minutes = workout.started_at
      ? Math.min(600, Math.max(1, Math.round((Date.now() - new Date(workout.started_at).getTime()) / 60_000)))
      : null;
    const { error } = await supabase
      .from("workout_logs")
      .update({ finished_at: new Date().toISOString(), duration_min: minutes })
      .eq("id", workout.id);
    if (error) {
      setError(error.message);
      return setBusy(false);
    }
    router.push("/");
  }

  if (loading) return <div className="h-64 animate-pulse rounded-3xl bg-surface" />;
  if (!workout) return <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error ?? "Workout not found"}</p>;
  if (workout.user_id !== userId) {
    return (
      <Card>
        <p className="text-muted">This is your partner&apos;s workout.</p>
        <Link href="/lift" className="mt-3 inline-block text-sm text-you">Back to Lift</Link>
      </Card>
    );
  }

  const finished = Boolean(workout.finished_at);

  const renderLift = (exerciseId: string, guided = false) => {
        const ex = byId.get(exerciseId);
        if (!ex) return null;
        const target = targetFor(exerciseId);
        const logged = sets.filter((s) => s.exercise_id === exerciseId).sort((a, b) => a.set_number - b.set_number);
        const prev = last.get(exerciseId) ?? [];
        const suggestion = suggestNext(prev, target, ex.muscle_group, unit);
        const rowCount = Math.max(target.sets, logged.length) + (extraRows[exerciseId] ?? 0);

        return (
          <Card key={exerciseId} className={guided ? "border-0 bg-transparent p-0 shadow-none" : "p-4"} accent={!guided}>
            {!guided && (
            <div className="mb-2 flex items-center gap-3">
              <button onClick={() => setGuide(ex.name)} aria-label={`How to do ${ex.name}`} className="shrink-0">
                <ExerciseThumb name={ex.name} kind={ex.kind} size="lg" />
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold">{ex.name}</h2>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{muscleLabel(ex.muscle_group)}</span>
                  <button onClick={() => setGuide(ex.name)} className="font-semibold text-you">How to</button>
                </span>
              </div>
            </div>
            )}
            <SuggestionLine s={suggestion} unit={unit} target={target} bodyweight={ex.equipment.length === 0} />
            {prev.length > 0 && (
              <p className="mt-0.5 text-xs text-muted tabular-nums">
                Last: {prev.map((p) => `${fmt(fromKg(p.weight_kg, unit), unit)}×${p.reps}`).join(", ")}
              </p>
            )}

            <div className="mt-3 grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2 text-xs text-muted">
              <span>Set</span>
              <span>{unit}</span>
              <span>Reps</span>
              <span />
            </div>
            {Array.from({ length: rowCount }, (_, i) => {
              const n = i + 1;
              const done = logged.find((s) => s.set_number === n);
              const key = `${exerciseId}:${n}`;
              const prevInSession = logged.filter((s) => s.set_number < n).at(-1);
              const defaults: Draft = {
                weight:
                  prevInSession != null
                    ? String(fmt(fromKg(prevInSession.weight_kg, unit), unit))
                    : suggestion.weight != null
                      ? String(suggestion.weight)
                      : "",
                reps: String(prevInSession?.reps ?? suggestion.reps),
              };
              const isEditing = done && editing === done.id;
              const draft =
                drafts[key] ??
                (done ? { weight: String(fmt(fromKg(done.weight_kg, unit), unit)), reps: String(done.reps) } : defaults);
              const setDraft = (patch: Partial<Draft>) => setDrafts((cur) => ({ ...cur, [key]: { ...draft, ...patch } }));

              if (done && !isEditing) {
                return (
                  <button
                    key={key}
                    onClick={() => !finished && setEditing(done.id)}
                    className="grid w-full grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2 rounded-xl py-1.5 text-left tabular-nums"
                  >
                    <span className="text-sm text-muted">{n}</span>
                    <span className={`rounded-xl bg-you/10 px-3 ${guided ? "h-14 text-xl font-semibold leading-[3.5rem]" : "h-10 leading-10"}`}>{fmt(fromKg(done.weight_kg, unit), unit)}</span>
                    <span className={`rounded-xl bg-you/10 px-3 ${guided ? "h-14 text-xl font-semibold leading-[3.5rem]" : "h-10 leading-10"}`}>{done.reps}</span>
                    <span className="flex size-10 items-center justify-center rounded-xl bg-you-gradient font-semibold text-black" aria-label="Logged">✓</span>
                  </button>
                );
              }

              return (
                <div key={key} className="grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2 py-1.5">
                  <span className="text-sm text-muted">{n}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step={unit === "kg" ? 0.25 : 0.5}
                    min={0}
                    value={draft.weight}
                    placeholder="0"
                    onChange={(e) => setDraft({ weight: e.target.value })}
                    disabled={finished}
                    aria-label={`Set ${n} weight`}
                    className={`${guided ? "h-14 text-xl font-semibold" : "h-10 text-base"} w-full rounded-xl border border-line bg-surface-2 px-3 tabular-nums text-text outline-none focus:border-you`}
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={draft.reps}
                    onChange={(e) => setDraft({ reps: e.target.value })}
                    disabled={finished}
                    aria-label={`Set ${n} reps`}
                    className={`${guided ? "h-14 text-xl font-semibold" : "h-10 text-base"} w-full rounded-xl border border-line bg-surface-2 px-3 tabular-nums text-text outline-none focus:border-you`}
                  />
                  {isEditing ? (
                    <span className="flex gap-1">
                      <button onClick={() => void logSet(exerciseId, n, draft, done)} className="flex size-10 items-center justify-center rounded-xl bg-you-gradient font-semibold text-black" aria-label="Save set">✓</button>
                    </span>
                  ) : (
                    <button
                      onClick={() => void logSet(exerciseId, n, draft)}
                      disabled={busy || finished}
                      className="flex size-10 items-center justify-center rounded-xl border border-line text-muted active:scale-95 disabled:opacity-40"
                      aria-label={`Log set ${n}`}
                    >
                      ✓
                    </button>
                  )}
                  {isEditing && (
                    <span className="col-span-4 flex justify-end gap-4 text-xs">
                      <button onClick={() => setEditing(null)} className="text-muted">Cancel</button>
                      <button onClick={() => void removeSet(done)} className="text-danger">Delete set</button>
                    </span>
                  )}
                </div>
              );
            })}
            {!finished && (
              <button
                onClick={() => setExtraRows((cur) => ({ ...cur, [exerciseId]: (cur[exerciseId] ?? 0) + 1 }))}
                className="mt-2 text-sm text-muted"
              >
                + Add set
              </button>
            )}
          </Card>
        );
        };


  const setsLogged = new Map<string, number>();
  for (const x of sets) setsLogged.set(x.exercise_id, (setsLogged.get(x.exercise_id) ?? 0) + 1);
  const steps = buildSteps(workout.plan, order);
  const stepDone = (st: Step) => isStepDone(st, blocks, setsLogged, (id) => Math.max(1, targetFor(id).sets));
  const doneFlags = steps.map(stepDone);
  const current = Math.min(stepIndex ?? firstOpenStep(steps, stepDone), Math.max(0, steps.length - 1));
  const go = (i: number) => {
    setStepIndex(Math.max(0, Math.min(steps.length - 1, i)));
    setRestUntil(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const finishControls = !finished && (
    <>
      {confirmFinish ? (
        <Card className="space-y-3">
          <p className="text-sm">
            {logged === 0
              ? "Nothing logged. This will discard the workout."
              : `Finish with ${sets.length} ${sets.length === 1 ? "set" : "sets"}${blocks.length ? ` and ${blocks.length} timed ${blocks.length === 1 ? "item" : "items"}` : ""} logged? It counts toward today's streak.`}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="ghost" onClick={() => setConfirmFinish(false)}>Keep going</Button>
            <Button variant={logged === 0 ? "danger" : "primary"} disabled={busy} onClick={() => void finish()}>
              {logged === 0 ? "Discard" : "Finish"}
            </Button>
          </div>
        </Card>
      ) : (
        <Button className="w-full" onClick={() => setConfirmFinish(true)}>Finish workout</Button>
      )}
    </>
  );

  if (view === "guided" && steps.length > 0) {
    const step = steps[current];
    const section = stepSection(step);
    const look = SECTION[section];
    const exId = step.kind === "strength" ? step.exerciseId : step.item.exercise_id;
    const ex = byId.get(exId);
    const name = ex?.name ?? "Exercise";
    const next = steps[current + 1];
    const nextName = next ? byId.get(next.kind === "strength" ? next.exerciseId : next.item.exercise_id)?.name : null;
    const isLast = current === steps.length - 1;
    const allDone = doneFlags.every(Boolean);
    const timedDone = step.kind === "timed" && doneFlags[current];
    return (
      <GuidedFrame onNext={() => !isLast && go(current + 1)} onPrev={() => current > 0 && go(current - 1)}>
        <header className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <Link href="/lift" className="text-sm text-muted">‹ Lift</Link>
            <h1 className="truncate text-xl font-bold tracking-tight">{workout.name}</h1>
            <p className="text-xs text-muted">
              {location ? location.name : "Anywhere"}
              {workout.started_at && !finished && <> · <Elapsed since={workout.started_at} /></>}
              {finished && " · Finished"}
            </p>
          </div>
          <button onClick={() => setView("list")} className="mt-1 shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold shadow-sm">
            All exercises
          </button>
        </header>

        <div className="px-1">
          <ProgressSegments steps={steps} index={current} done={doneFlags} onJump={go} />
          <p className="mt-1 flex justify-between text-xs font-medium text-muted">
            <span>
              Step {current + 1} of {steps.length}
            </span>
            <span>{doneFlags.filter(Boolean).length} done</span>
          </p>
        </div>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        {current === 0 && workout.plan?.note && <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">{workout.plan.note}</p>}

        <section key={stepKey(step)} className="space-y-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_8px_24px_-12px_rgb(16_24_40/0.18)]">
          <div className="flex items-center gap-2">
            <span className={`flex size-8 items-center justify-center rounded-xl ${look.tile} p-1.5 text-white`}>{look.icon}</span>
            <span className={`text-sm font-bold uppercase tracking-wide ${look.ink}`}>
              {step.kind === "strength" && workout.plan?.circuit ? "Circuit" : look.label}
            </span>
            {doneFlags[current] && <span className="ml-auto rounded-full bg-you-gradient px-2.5 py-1 text-xs font-bold text-black">✓ Done</span>}
          </div>

          <StepMedia name={name} kind={ex?.kind} onOpen={() => setGuide(name)} />

          <div>
            <h2 className="text-2xl font-bold leading-tight tracking-tight">{name}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              {ex && step.kind === "strength" && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">{muscleLabel(ex.muscle_group)}</span>
              )}
              {step.kind === "timed" && step.item.reason && <span className="text-muted">{step.item.reason}</span>}
              <button onClick={() => setGuide(name)} className="font-semibold text-you">How to</button>
            </p>
          </div>

          {step.kind === "strength" ? (
            <>
              {workout.plan?.circuit && (
                <p className="rounded-2xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Circuit: one set here, then move on. Rest {workout.plan.circuit.round_rest} s after each round.
                </p>
              )}
              {renderLift(step.exerciseId, true)}
              {restUntil && (
                <RestRing
                  until={restUntil}
                  total={targetFor(step.exerciseId).rest}
                  onAdd={(sec) => setRestUntil((t) => secondsFromNow(sec, t))}
                  onDone={() => setRestUntil(null)}
                />
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <TimedRing
                key={stepKey(step)}
                seconds={step.item.seconds}
                section={section}
                disabled={finished}
                onComplete={() => {
                  if (!stepDone(step)) void toggleBlock(step.item, step.section);
                }}
              />
              <button
                disabled={finished}
                onClick={() => void toggleBlock(step.item, step.section)}
                className={`h-12 w-full rounded-2xl font-bold ${timedDone ? "border border-line bg-white text-muted" : "bg-you-gradient text-black"}`}
              >
                {timedDone ? "Undo done" : "Mark done"}
              </button>
            </div>
          )}
        </section>

        {!finished && (
          <button onClick={() => setPicking(true)} className="w-full text-center text-sm font-semibold text-muted">
            + Add an exercise
          </button>
        )}

        {(isLast || allDone) && finishControls}

        <nav className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mx-auto w-full max-w-md px-4" aria-label="Step navigation">
          <div className="flex gap-2 rounded-3xl border border-line bg-white/95 p-2 shadow-[0_12px_32px_-12px_rgb(16_24_40/0.35)] backdrop-blur">
            <button
              onClick={() => go(current - 1)}
              disabled={current === 0}
              className="h-12 rounded-2xl border border-line px-4 font-semibold disabled:opacity-30"
              aria-label="Previous step"
            >
              ‹ Back
            </button>
            {isLast ? (
              <button onClick={() => setConfirmFinish(true)} disabled={finished} className="h-12 flex-1 truncate rounded-2xl bg-button-gradient px-4 font-bold text-white disabled:opacity-50">
                Finish workout
              </button>
            ) : (
              <button
                onClick={() => go(current + 1)}
                className={`h-12 flex-1 truncate rounded-2xl px-4 font-bold ${doneFlags[current] ? "bg-button-gradient text-white" : "border border-line bg-white text-text"}`}
              >
                Next{nextName ? `: ${nextName}` : ""} ›
              </button>
            )}
          </div>
        </nav>

        {guide && <ExerciseGuideSheet name={guide} onClose={() => setGuide(null)} />}
        {picking && (
          <ExercisePicker
            exercises={library.filter((e) => kindOf(e) === "strength")}
            location={location}
            onPick={(e) => void addExercise(e)}
            onClose={() => setPicking(false)}
          />
        )}
      </GuidedFrame>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      <header className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <Link href="/lift" className="text-sm text-muted">‹ Lift</Link>
          <h1 className="truncate text-2xl font-semibold tracking-tight">{workout.name}</h1>
          <p className="text-xs text-muted">
            {location ? location.name : "Anywhere"}
            {workout.started_at && !finished && <> · <Elapsed since={workout.started_at} /></>}
            {finished && " · Finished"}
          </p>
        </div>
        {order.length + (workout.plan ? workout.plan.warmup.length + workout.plan.cardio.length + workout.plan.stretch.length : 0) > 0 && (
          <button onClick={() => setView("guided")} className="shrink-0 rounded-full bg-button-gradient px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm">
            Guided
          </button>
        )}
      </header>

      {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}

      {workout.plan?.note && <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">{workout.plan.note}</p>}
      {workout.plan?.joint && (
        <p className="px-1 text-xs text-muted">Joint session: same exercises, take turns. Your weights come from your own history.</p>
      )}

      {workout.plan && workout.plan.warmup.length > 0 && (
        <TimedSection
          title="Warm-up"
          section="warmup"
          hint="Easy pace, then moving stretches"
          items={workout.plan.warmup}
          blocks={blocks}
          byId={byId}
          finished={finished}
          onToggle={(i, sec) => void toggleBlock(i, sec)}
          onTimer={(i) => setTimer({ until: secondsFromNow(i.seconds), name: byId.get(i.exercise_id)?.name ?? "Timer" })}
          onGuide={setGuide}
        />
      )}

      {workout.plan?.circuit && (
        <p className="rounded-2xl border border-you/40 px-4 py-3 text-sm">
          Circuit: one set of each exercise in order, then rest {workout.plan.circuit.round_rest} s. {workout.plan.circuit.rounds} rounds.
        </p>
      )}

      {order.map((exerciseId) => renderLift(exerciseId))}

      {workout.plan && workout.plan.cardio.length > 0 && (
        <TimedSection
          title="Cardio"
          section="cardio"
          hint="After lifting"
          items={workout.plan.cardio}
          blocks={blocks}
          byId={byId}
          finished={finished}
          onToggle={(i, sec) => void toggleBlock(i, sec)}
          onTimer={(i) => setTimer({ until: secondsFromNow(i.seconds), name: byId.get(i.exercise_id)?.name ?? "Timer" })}
          onGuide={setGuide}
        />
      )}
      {workout.plan && workout.plan.stretch.length > 0 && (
        <TimedSection
          title="Stretch"
          section="stretch"
          hint="Hold each one, breathe slowly"
          items={workout.plan.stretch}
          blocks={blocks}
          byId={byId}
          finished={finished}
          onToggle={(i, sec) => void toggleBlock(i, sec)}
          onTimer={(i) => setTimer({ until: secondsFromNow(i.seconds), name: byId.get(i.exercise_id)?.name ?? "Timer" })}
          onGuide={setGuide}
        />
      )}

      {order.length === 0 && !workout.plan && <p className="px-1 text-sm text-muted">Add your first exercise to get started.</p>}

      {!finished && <Button variant="ghost" className="w-full" onClick={() => setPicking(true)}>+ Add exercise</Button>}
      {finishControls}

      {restUntil && !timer && <RestTimer until={restUntil} onAdd={(s) => setRestUntil((t) => secondsFromNow(s, t))} onDone={() => setRestUntil(null)} />}
      {timer && (
        <RestTimer
          until={timer.until}
          label={timer.name}
          doneLabel={`${timer.name}: time. Tap ✓ to log it.`}
          onAdd={(s) => setTimer((t) => (t ? { ...t, until: secondsFromNow(s, t.until) } : t))}
          onDone={() => setTimer(null)}
        />
      )}

      {guide && <ExerciseGuideSheet name={guide} onClose={() => setGuide(null)} />}
      {picking && (
        <ExercisePicker exercises={library.filter((e) => kindOf(e) === "strength")} location={location} onPick={(e) => void addExercise(e)} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}

function fmt(value: number, unit: WeightUnit) {
  return roundWeight(value, unit);
}

function SuggestionLine({ s, unit, target, bodyweight }: { s: Suggestion; unit: WeightUnit; target: Target; bodyweight: boolean }) {
  const range = target.repMin === target.repMax ? `${target.repMin}` : `${target.repMin} to ${target.repMax}`;
  const headline =
    s.weight == null
      ? `${target.sets} sets of ${range}`
      : s.weight === 0
        ? `Target: ${s.reps} reps`
        : `Target: ${s.weight} ${unit} × ${s.reps}`;
  return (
    <div className="text-sm">
      <p className={s.kind === "increase" ? "font-medium text-you" : "font-medium"}>
        {s.kind === "increase" && "↑ "}
        {headline}
      </p>
      <p className="text-xs text-muted">
        {s.kind === "first" && bodyweight
          ? `First time: aim for ${range} clean reps. Leave weight at 0, or add it if you use a vest or dumbbell.`
          : s.reason}
      </p>
    </div>
  );
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const mins = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  return <span>{mins} min</span>;
}

function TimedSection({
  title,
  section,
  hint,
  items,
  blocks,
  byId,
  finished,
  onToggle,
  onTimer,
  onGuide,
}: {
  title: string;
  section: WorkoutBlock["section"];
  hint: string;
  items: PlanTimedItem[];
  blocks: WorkoutBlock[];
  byId: Map<string, Exercise>;
  finished: boolean;
  onToggle: (item: PlanTimedItem, section: WorkoutBlock["section"]) => void;
  onTimer: (item: PlanTimedItem) => void;
  onGuide: (name: string) => void;
}) {
  const isDone = (i: PlanTimedItem) => blocks.some((b) => b.exercise_id === i.exercise_id && b.section === section);
  const doneCount = items.filter(isDone).length;
  const label = (s: number) => (s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`);
  const look = SECTION[section];
  return (
    <section className={`rounded-3xl ${look.tint} p-3`}>
      <header className="mb-2 flex items-center gap-2.5 px-1">
        <span className={`flex size-8 items-center justify-center rounded-xl ${look.tile} p-1.5 text-white shadow-sm`}>{look.icon}</span>
        <span>
          <span className={`block text-sm font-bold uppercase tracking-wide ${look.ink}`}>{title}</span>
          <span className="block text-xs text-muted">{hint}</span>
        </span>
        <span className={`ml-auto rounded-full bg-white px-2.5 py-1 text-xs font-bold tabular-nums ${look.ink}`}>
          {doneCount}/{items.length}
        </span>
      </header>
      <ul className="space-y-1.5">
        {items.map((i) => {
          const ex = byId.get(i.exercise_id);
          const done = isDone(i);
          return (
            <li key={i.exercise_id} className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-2 pr-2.5 shadow-[0_1px_2px_rgb(16_24_40/0.06)] ${done ? "opacity-70" : ""}`}>
              <button onClick={() => ex && onGuide(ex.name)} className="flex min-w-0 items-center gap-3 text-left">
                <ExerciseThumb name={ex?.name ?? ""} kind={ex?.kind} />
                <span className={`line-clamp-2 min-w-0 text-[15px] font-semibold leading-snug ${done ? "text-muted line-through" : ""}`}>{ex?.name ?? "Exercise"}</span>
              </button>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-xs text-muted tabular-nums">{label(i.seconds)}</span>
                {!finished && !done && (
                  <button onClick={() => onTimer(i)} className="rounded-full border border-line px-2.5 py-1 text-xs" aria-label={`Start timer for ${ex?.name}`}>
                    ▶
                  </button>
                )}
                <button
                  onClick={() => !finished && onToggle(i, section)}
                  disabled={finished}
                  aria-label={done ? `Undo ${ex?.name}` : `Mark ${ex?.name} done`}
                  className={`flex size-8 items-center justify-center rounded-full text-sm ${done ? "bg-you-gradient font-semibold text-black" : "border border-line text-muted"}`}
                >
                  ✓
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Wraps the guided view so a horizontal swipe moves between steps. */
function GuidedFrame({ children, onNext, onPrev }: { children: React.ReactNode; onNext: () => void; onPrev: () => void }) {
  const swipe = useSwipe(onNext, onPrev);
  return (
    <div className="space-y-4 pb-40" {...swipe}>
      {children}
    </div>
  );
}
