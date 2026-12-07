---
name: routine
description: Set up or change the user's evidence routine - what kinds of work to track, which sources that work shows up in and how to collect each one, when reviews run (daily or weekly), and how the user hears that a review is waiting. Writes Routine.md in the tracker folder and creates the scheduled tasks. Use when the user runs /operator:routine, wants to add or drop a source, or change when or how reviews happen.
---

# Set up the review routine

Read `${CLAUDE_PLUGIN_ROOT}/references/ai-policy.md` first. Every source must pass it: approved connections only, read-only, and no new connections set up by you.

`<tracker>` is `node "${CLAUDE_PLUGIN_ROOT}/scripts/tracker.mjs"`. `<tracker> where` prints the tracker folder; it must exist (else run `/operator:setup` first).

The result is `Routine.md` in the tracker folder: the user's own collection plan, which the review and backfill skills follow. Nothing in it is prebuilt; you work it out with the user. If it exists, show it and ask what to change.

## 1. Work to track

Ask what kinds of work the user wants evidence of. Guide them with examples that fit their role, and let them add their own:

- changes they make: pull requests, configuration, designs, content
- documents: proposals, analyses, research write-ups, specs
- tools they build for themselves or others
- sharing information: explanations, posts, talks, presentations, answering questions
- projects they drive or contribute to
- research and discovery: interviews, user tests, experiments
- governance and role work: proposals, tensions processed, roles changed
- helping, coaching and feedback, given or received

For each, ask what is routine (not worth logging) and what makes one notable. This decides what the review proposes, so keep it in the user's words.

## 2. Sources

Ask where that work happens. Offer these kinds, and let them add others:

| Kind | Examples | Typical way to collect |
|---|---|---|
| Claude Code sessions | Work done with Claude | Read the session logs in `~/.claude/projects/<project>/<session id>.jsonl` (one JSON object per line: prompts, replies, tool calls) for the period. Claude Code keeps them for about 30 days by default, so they don't help a backfill of older months. |
| Code hosting | Pull requests, reviews | An approved CLI or connector, read-only, e.g. merged PRs and substantial reviews by the user |
| Issue tracker | Tickets, comments, projects | An approved connector, read-only |
| Chat | Threads, DMs, kudos | Often no approved read access: then a prompt the user runs themselves in an approved tool (check that the chat tool's own AI is on the approved list) and pastes back |
| Design and documents | Figma files, Notion pages, proposals | An approved connector, or the user pastes or summarises |
| Meetings, 1:1s, help given | Anything without a system | Manual: asked in each review |

For each source the user picks, decide with them:

1. **Access**: which connection, and is it on the approved list (see ai-policy.md)? If unsure, the user checks. If it needs a connection that isn't set up, tell them and stop for that source.
2. **Method**, the simplest that works:
   - *Direct*: Claude reads it (a connector, a CLI command, files on disk). Write down the exact read-only calls or commands and what to look for.
   - *Collector script*: only if the user wants one. Write it with them into `Collectors/` in the tracker folder, read-only, printing JSON for Claude to judge. Test it once on a short period.
   - *Prompt*: a prompt the user runs in another tool. Write it with them for that tool's limits (small date windows, one kind of search per prompt, ask it to stop and continue instead of skipping). The review hands it out with dates filled in.
   - *Manual*: no system to read. The review asks about it with the dates of the period, e.g. "Anything in Figma between 24 and 28 Nov worth logging?"
3. **What counts**: what in this source is evidence and what is routine noise.
4. **Cursor** (not for manual sources): the setting that records how far it's been collected, e.g. `last-collected-at`, or `last-<source>-at` when sources are collected separately. Set it to now: regular reviews start today, and a backfill covers the time before. List the cursors of direct and collector sources in `health-cursors` (`<tracker> config health-cursors <key> <key> …`), so the health check notices when one stalls.
5. **Duplicates**: what the entry `ref` is for this source (a URL, an ID), so the tracker skips what's logged.

## 3. Schedule

Ask how often the user wants to review:

- **Daily**: on the review days, with the weekly part on one of them. Settings: `review-days` (e.g. `Mon Tue Wed Thu`), `review-hours` (e.g. `10-16`), `weekly` (e.g. `Thu 15`).
- **Weekly**: one review that always includes the weekly part. Settings: `review-days` the one day (e.g. `Fri`), `review-hours` a range around the review time (e.g. `14-17`), `weekly` that day and hour (e.g. `Fri 14`).

Confirm `timezone` too (an IANA name, e.g. `Europe/Amsterdam`). Set each with `<tracker> config <key> <value>`; it refuses values it can't use.

Reviews run as scheduled tasks in the Claude desktop app. After showing the user the schedule and prompt, create them with the scheduled-task tool (`create_scheduled_task`; its cron expression is in the computer's local time):

- **Review**: cron at the review time on the review days, e.g. `0 15 * * 1-4` (daily, 15:00) or `0 14 * * 5` (weekly, Friday 14:00). Prompt: `Run the operator:review skill as a scheduled run, following Routine.md in the tracker folder.`
- **Health check** (optional): once a week, at a time and day without a review, e.g. Monday 10:30 (`30 10 * * 1`). Prompt: `Run node "<plugin root>/scripts/tracker.mjs" health. If it prints OK, stop silently. Otherwise send the problems as described under Signal in Routine.md.` Write the plugin's actual path in place of `<plugin root>`.

Scheduled tasks only run while the desktop app is open and the computer awake. Say so. A missed run fires once when the app starts again; on a review day it still collects, even outside `review-hours`.

## 4. How the user hears a review is waiting

App notifications don't show while the user is active in the app, and scheduled runs can't be pinned in the sidebar. Let the user choose a persistent signal:

| Option | How it works |
|---|---|
| **Standing review session** | Start one session with the start-session tool (`start_session`, as asked by the user), titled "Evidence review", in the tracker folder. Its brief: "When a message from the scheduled review arrives, run the operator:review skill from step 3 (skip collecting) and end your turn waiting on the user." Save its ID: `<tracker> config review-session <id>`. Suggest the user pins it in the sidebar. Each scheduled run collects, then sends this session one message (`SendMessage`); the session then waits on the user until handled. |
| **Note in the tracker folder** | Each run writes `Review waiting.md` in the tracker folder: date, new and open drafts, what's due. The review sets it to "Nothing waiting." when done. Works best with Obsidian, where the note is easy to keep open. |

Either way, the run also sends a push notification (`PushNotification`) for when the app is in the background.

## 5. Write Routine.md

```markdown
# Routine

## Work to track
- <kind of work>: notable when <…>; routine: <…>

## Sources

### <Source name>
- Access: <connection, approved: yes | none needed>
- Method: <direct | collector `Collectors/<file>` | prompt | manual>
- Collect: <exact commands, calls or the prompt, with {start date} and {end date}; for manual: the question to ask>
- Counts as evidence: <…>
- Skip: <…>
- Cursor: `<setting>` | none (manual)
- Ref: <…>

## Schedule
- Review: <days and time, timezone>; weekly part: <day and hour>
- Health check: <yes/no, when>

## Signal
- <Standing review session (`review-session` in Config) | Review waiting.md>
```

Then show the user a summary and suggest `/operator:backfill` if they want earlier months.
