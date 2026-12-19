import { describe, expect, it } from "vitest";
import { buildSteps, firstOpenStep, isStepDone, stepKey } from "./session-steps";

const plan = {
  warmup: [{ exercise_id: "tread", seconds: 180 }, { exercise_id: "swings", seconds: 45 }],
  cardio: [{ exercise_id: "tread", seconds: 600 }],
  stretch: [{ exercise_id: "quad", seconds: 45 }],
};

describe("guided session steps", () => {
  it("orders warm-up, lifting, cardio, then stretches", () => {
    expect(buildSteps(plan, ["squat", "rdl"]).map(stepKey)).toEqual([
      "warmup:tread",
      "warmup:swings",
      "strength:squat",
      "strength:rdl",
      "cardio:tread",
      "stretch:quad",
    ]);
  });

  it("works for routine and empty sessions without a plan", () => {
    expect(buildSteps(null, ["bench"]).map(stepKey)).toEqual(["strength:bench"]);
    expect(buildSteps(undefined, [])).toEqual([]);
  });

  it("treats the same machine in warm-up and cardio as separate steps", () => {
    const steps = buildSteps(plan, []);
    const blocks = [{ exercise_id: "tread", section: "warmup" as const }];
    const done = steps.map((s) => isStepDone(s, blocks, new Map(), () => 3));
    expect(done).toEqual([true, false, false, false]);
  });

  it("counts a lift done once every target set is logged", () => {
    const [squat] = buildSteps(null, ["squat"]);
    expect(isStepDone(squat, [], new Map([["squat", 2]]), () => 3)).toBe(false);
    expect(isStepDone(squat, [], new Map([["squat", 3]]), () => 3)).toBe(true);
  });

  it("opens at the first open step, or the last when all are done", () => {
    const steps = buildSteps(plan, ["squat"]);
    expect(firstOpenStep(steps, (s) => stepKey(s).startsWith("warmup"))).toBe(2);
    expect(firstOpenStep(steps, () => true)).toBe(steps.length - 1);
    expect(firstOpenStep([], () => true)).toBe(0);
  });
});
