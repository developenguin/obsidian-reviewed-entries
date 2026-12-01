---
name: backfill
description: Fill the evidence tracker with evidence from earlier months, one month at a time, from the sources in Routine.md. Use when the user runs /operator:backfill or asks to backfill or import older evidence. Never in a scheduled run.
---

# Backfill older evidence

Read `${CLAUDE_PLUGIN_ROOT}/references/ai-policy.md` and `${CLAUDE_PLUGIN_ROOT}/references/evidence-rules.md` first and follow them throughout.

`<tracker>` is `node "${CLAUDE_PLUGIN_ROOT}/scripts/tracker.mjs"`. Sources come from `Routine.md` in the tracker folder; if it's missing, suggest `/operator:routine` first.

The backfill fills history from `backfill-start` (or `backfilled-through`, if a backfill already started) up to `backfill-until`, where the regular reviews took over. It never moves the regular cursors.

## Start

If `backfill-start` and `backfill-until` aren't set, ask how far back to go. If the guidelines name a period (the Matrix ones look at the last 8–12 weeks), go a little further back than that; older evidence still helps show consistency. Claude Code session logs are kept for about 30 days by default, so older months rely on other sources. Set `backfill-start` (YYYY-MM-DD) and `backfill-until` (the moment regular reviews started, ISO UTC).

## Per calendar month, oldest first

1. Hand out the prompts of *prompt* sources, with that month's dates, so the user can run them while you collect.
2. Collect the *direct* and *collector* sources for that month only, as Routine.md describes, and add drafts (evidence-rules.md). Ask the questions of *manual* sources for that month.
3. When prompt answers come in, check their logs for skipped or capped searches, give follow-up prompts where needed, and add drafts from the answers.
4. Review the month's drafts with the user, as in step 3 of the review skill.
5. `<tracker> config backfilled-through <first moment of the next month, ISO UTC>`, then ask whether to continue with the next month.

Prompt-based sources may have usage limits: if the user is close to one, offer to continue the backfill later. Months already done stay done.
