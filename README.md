# WorkRadar (working MVP)

A manager's dashboard that gathers Jira, GitHub, Slack and email work into one ranked view.
All data is invented mock data for a music app team ("Sarah" is the manager).

## Run it

Double-click `index.html` (Edge or Chrome). Nothing to install, no server.

## What the app does

| Step 3 requirement | Where |
|---|---|
| Dashboard | `#dashboard`: top work, what happened, needs attention, who is blocked |
| AI-generated summary | Top card and "What happened today". A Claude-written summary is saved in `js/saved-summary.js`, clearly labelled. |
| Priority feed | `#feed`: ranked list with the reason, score and filters for source, person and priority; tabs for Open, Snoozed and Done |
| Search | `#search` and the top bar: searches title, ticket key, person and status across all four tools |
| Detail page | `#item-APP-482`: linked work from every tool, score explained signal by signal, suggested next step |
| Assign | Menu on every row and on the detail page |
| Snooze | 1 hour, until tomorrow 9 AM, or until Monday 9 AM; work returns automatically |
| Mark done | Button on rows and detail page; every action has Undo, and Done and Snoozed work can be reopened |
| Empty and error states | Error: "Demo: simulate a Slack outage" in the dashboard footer shows the offline banner, ranks on the other three tools, and Reconnect restores it. Empty: mark everything done for the all-clear dashboard; empty feed tabs and "no search results" also appear. |

Assign, Snooze and Mark done are saved only in your browser (localStorage). Nothing is written back to any tool.
"Reset demo" in the dashboard footer clears them.

## How the AI summary works

The summary is written by Claude from the items in `js/data.js`, saved in `js/saved-summary.js` and clearly labelled
as a saved copy. It works offline and needs no key. If you change the mock data, the saved text no longer matches
and needs rewriting. Every line points at a real item, and the tests check that.

## Ranking rules

Items that share a work key (for example `APP-482`) are grouped. Points are added for priority, production or
customer impact, due date, blocker age, waiting on the manager, failing CI and signals from several tools.
Every point is listed on the detail page. High is 70 points or more, Medium 35 or more, otherwise Low.
These weights are a starting guess to tune with users.

A blocker is: Jira status Blocked or flagged; PR waiting on review over 24h; failing CI; or a Slack mention or
email unanswered over 24h.

## Tests

Open `tests.html` in the browser. It checks the blocker rules, grouping and ranking, score explanations,
next steps, search, AI-output validation, the saved summary, and the Assign, Snooze and Mark done logic.

## Files

- `index.html`, `css/styles.css`, `js/app.js`: interface
- `js/engine.js`: rules (blockers, grouping, ranking, next step, search)
- `js/store.js`: Assign, Snooze and Mark done
- `js/data.js`: mock feeds; to connect a real source, produce objects with the same shape
- `js/saved-summary.js`: the saved AI summary
- `source.html`: demo stand-in for "Open in Jira / GitHub / Slack / Email"
- `tests.html`

## How AI was used

- The first version (rules engine, tests, README) was generated with Claude Code.
- The UI, dashboard, priority feed, detail page, search, the three actions, the saved summary, score explanations and
  the music-app data were built with Claude on top of it, using the Step 2 designs as the guide.
- Designed by hand: the Profile and account settings screen (Stitch, concept only, not built). Every other screen was designed by prompt.

## Not built yet

- Live integrations: all data is mock data.
- A backend. Required before real data, or a live AI summary, can be used.
- Sign-in, and the PRD's nice-to-have and out-of-scope features.
- Measurement for the PRD success metrics (session time, "useful" ratings).
- The saved summary is fixed text; it does not change when you mark work done (finished items drop out of its list).
