@AGENTS.md

# FitPartner handoff

Read this first in every session. Update the **Status** section when you finish a backlog item.

## What this is

Couples fitness PWA for Josh and his partner April: shared real-time dashboard of calories, protein, weight and workouts, with a weekly streak that counts only when both hit their targets. Built for the two of them first; public launch is undecided.

## Status (last updated 2026-12-19)

- **Live:** https://fitpartner-eight.vercel.app (Vercel, auto-deploys from `main`)
- **Database:** Supabase project `fitpartner` (ref `fggbfvukmfjtoolnhfuc`), Canada Central. Migrations 1 to 8 applied (6 in two parts: tables via MCP, `save_routine_exercises` pasted by Josh)
- **Not yet done by Josh and April:** sign up and pair on the live app (0 profiles as of 2026-10-25)
- **Done:** FP-01 to FP-10, FP-15 with lifting extras, FP-16, FP-30 inside the workout planner (see `docs/BACKLOG.md`)
- **Lifting design (Josh's choices):** routines shared by the household, owner edits, partner uses or copies; shared named locations with equipment lists; rep-range progression (hit the top of the range on every set, then add 5 lb upper or 10 lb lower, 2.5 or 5 kg)
- **Launch path (Josh, 2026-10-25):** keep it personal for now. Revisit a 10-couple beta after he and April have used it for real
- **Next in backlog order:** FP-11 to FP-14 stay parked (beta items); FP-17 (reminders via web push) is the next ungated item. The workout planner was built ahead of real use at Josh's request (2026-11-08)
- **Workout planner (Josh, 2026-11-06 to 08):** option C built all at once. Rules planner in `src/lib/planner.ts` (splits full body, upper/lower, PPL, PPL+UL, circuit, plus cardio and mobility sessions; 30/45/60/75 min; warm-up before, held stretches after, optional cardio finisher). Program with per-session override (`training_programs`, `/lift/program`). AI layer: Claude Sonnet 5.5 via `src/app/api/plan/route.ts`, opt-in per person, joint plans need both opted in, output validated against the library. Needs `ANTHROPIC_API_KEY` in Vercel (Josh to add); without it everything except the AI buttons works
- **Exercise how-to (Josh, 2026-11-06):** option A. Start and end photos plus steps for the 42 starter exercises from Free Exercise DB (public domain) in `public/exercises/`, and a YouTube search link for every exercise. Regenerate with `scripts/import-exercise-guides.py`. Upgrade path if wanted later: ExerciseDB Starter GIFs (USD 199, licence forbids putting files in this public repo, so they would go in Supabase Storage)
- **Look (Josh, 2026-11-21):** bright and light theme. Tokens in `src/app/globals.css`: bright fills (you green #16A34A to lime, partner coral to peach) with deeper ink shades for text; white cards with a colored top strip per tab (`AccentScope`); white-text buttons use a green to teal gradient for contrast; orange flame streak badge
- **Lift visuals (Josh, 2026-12-19):** option A, visual refresh. Gradient hero per session type with week ring, muscle chips and photo stack; colour-coded sections (warm-up orange, lifting green, cardio rose, stretch violet) with a photo on every row; same in the running session. Shared pieces in `src/components/lift/visuals.tsx`. Photos now cover 66 of 69 starter exercises (Cobra, Standing Quad and Chest Doorway stretches have no matching photo and show an icon). Guided session (option B) added the same day at Josh's request: a workout opens one step at a time (warm-up, lifts, cardio, stretches) with large start and end photos, big set inputs, a circular rest ring, a circular countdown for timed steps that marks them done at zero, a colored step progress bar, swipe or Back/Next; "All exercises" switches to the list view. Steps logic in `src/lib/session-steps.ts`, UI in `src/components/lift/Guided.tsx`. GIFs (option C) not chosen
- **Saved meals (Josh's choices):** simple name, calories and protein per serving, logged with a portion multiplier; either partner edits or removes; removing archives the row
- **Email confirmation:** off for the two-person launch; turn back on with custom SMTP before any beta (part of FP-11)

## Open decisions (Josh decides, do not choose for him)

1. **Pinky Promise window:** currently 2 days (`late_log_days()` in the partner features migration). Options: 1, 2 or 3.
2. **Nudge cooldown:** currently 60 minutes (`nudge_cooldown_minutes()`). Not yet confirmed by Josh.

## How Josh works (follow these)

- Ask questions one at a time, multiple choice, and wait for the answer. Never batch questions.
- Never decide on his behalf. Present 2 to 3 options with trade-offs and let him pick. A recommendation is fine when asked.
- Concise and direct. Bullets over prose. No preamble, no praise.
- No em dashes or en dashes in anything you write.
- Push back when something is wrong or missing.

## Where things live

| What | Where |
|---|---|
| Prioritized backlog (30 items) | `docs/BACKLOG.md` |
| Production setup and notes | `docs/DEPLOY.md` |
| Competitive research, matrix, memo | `docs/research/` |
| Schema and access rules | `supabase/migrations/` (apply in filename order) |
| Database tests (RLS, triggers) | `supabase/tests/`, run with `npm run test:db` |

## Rules for changes

- `git pull` before starting; commit and push when done. The repo is the source of truth across web, Desktop and cloud sessions.
- Run `npm run lint`, `npm run typecheck`, `npm test` before pushing. CI also runs the database tests.
- Schema changes go in a new migration file, never edit applied ones. Add a test in `supabase/tests/` for any access rule.
- Applying migrations to production needs Josh's approval in the Supabase prompt. If the tool call is cancelled, send him the SQL to paste instead of retrying. Statements containing `drop` or `delete` are always cancelled from cloud sessions, so plan for a paste.
- The Vercel connector cannot reach his "flippersteam" team; deploys happen through the GitHub integration on push.
- After finishing a backlog item: mark it in `docs/BACKLOG.md` and update **Status** above.
