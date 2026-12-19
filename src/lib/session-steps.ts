import type { Plan, PlanTimedItem } from "./planner";
import type { WorkoutBlock } from "./types";

/**
 * Guided session (Josh's choice, 2026-12-19: option B): the workout as an ordered list of steps,
 * shown one at a time. Warm-up first, then lifting, then cardio, then stretches.
 */
export type Step =
  | { kind: "timed"; section: "warmup" | "cardio" | "stretch"; item: PlanTimedItem }
  | { kind: "strength"; exerciseId: string };

export function buildSteps(plan: Pick<Plan, "warmup" | "cardio" | "stretch"> | null | undefined, strengthOrder: string[]): Step[] {
  const timed = (section: "warmup" | "cardio" | "stretch", items: PlanTimedItem[] = []): Step[] =>
    items.map((item) => ({ kind: "timed", section, item }));
  return [
    ...timed("warmup", plan?.warmup),
    ...strengthOrder.map((exerciseId): Step => ({ kind: "strength", exerciseId })),
    ...timed("cardio", plan?.cardio),
    ...timed("stretch", plan?.stretch),
  ];
}

export const stepKey = (s: Step) => (s.kind === "strength" ? `strength:${s.exerciseId}` : `${s.section}:${s.item.exercise_id}`);

/** Whether a step is complete: a timed item is logged, or every target set of a lift is logged. */
export function isStepDone(
  step: Step,
  blocks: Pick<WorkoutBlock, "exercise_id" | "section">[],
  setsLogged: Map<string, number>,
  targetSets: (exerciseId: string) => number,
): boolean {
  if (step.kind === "timed") return blocks.some((b) => b.exercise_id === step.item.exercise_id && b.section === step.section);
  return (setsLogged.get(step.exerciseId) ?? 0) >= targetSets(step.exerciseId);
}

/** Where to open the session: the first step not yet done, or the last step when everything is done. */
export function firstOpenStep(steps: Step[], done: (s: Step) => boolean): number {
  const i = steps.findIndex((s) => !done(s));
  return i === -1 ? Math.max(0, steps.length - 1) : i;
}
