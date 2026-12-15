# PulseAdvance

**Live site: https://bigbossg13.github.io/pulse-advance/**

FTC advancement points for every team and event. Find a team to see the
advancement points it earned at each event this season, and what it would take
to advance from the event it's at now.

The fourth app in the Pulse suite, with [PulsePoint](https://github.com/bigbossg13/pulsepoint),
[PulseDash](https://github.com/bigbossg13/pulsedash) and [PulsePit](https://github.com/bigbossg13/PulsePit).
All four are linked from [Pulse Home](https://github.com/bigbossg13/pulse-home).

## What it shows

- **Team page.** Season OPR and world rank, links to the team's pit display
  (PulseDash, opened on its next event) and its spot on the PulsePoint map.
- **Path to advancement.** One card per event this season with the team's
  advancement points, split into qualification, alliance selection, playoffs and
  judged awards, and its place in that event's advancement order. Entry events
  after the first three are flagged, since they don't count.
- **Event view.** The full advancement order for any event. Enter the number of
  advancing spots and tick teams that already advanced elsewhere; the advancing
  teams and the cut line update.
- **What your team needs.** A grid of every playoff result against every judged
  award, showing where your team would land. Each cell is marked:
  - **Safe**: advances even if every alliance spot, playoff place and award still
    to come goes to your closest rivals in the worst way for you.
  - **In as things stand**: advances if nobody else gains points.
  - **Tied** or **misses out**.
  You can change the qualification rank and alliance spot to try other outcomes.

## Advancement points

From the FTC Competition Manual, Section 4.1 (2025–26 and 2026–27 seasons):

| Category | Points |
| --- | --- |
| Qualification rank | 2 to 16, from an inverse error function of rank R and team count N, α = 1.07 |
| Alliance captain | 21 minus the alliance number |
| Draft acceptance | 21 minus the draft position accepted |
| Playoffs | 40 winner, 20 finalist, 10 third, 5 fourth |
| Inspire Award | 60, 30, 15 for 1st, 2nd, 3rd |
| Other judged awards | 12, 6, 3 (Think, Connect, Reach, Sustain, Design, Innovate, Control, Judges' Choice) |

Ties break on award points, then playoff points, alliance points, qualification
points, average and auto qualification scores, and best match scores (Table 4-2).
The code is in [`js/advancement.js`](js/advancement.js) and is tested against the
manual's sample table and a real 2026 event.

Known limits: dual-division events (Section 13.8) are treated as single events,
and FTCScout doesn't publish advancing-spot counts or which teams already
advanced, so you enter those.

## Data

[FTCScout](https://ftcscout.org/api) only, called from the browser. No keys,
no server.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Tests: `node --test test/*.test.mjs`.

## Host it on GitHub Pages

Settings → Pages → Source: **Deploy from a branch**, branch `main`, folder `/ (root)`.
The links to the other Pulse apps are in `LINKS` at the top of `js/app.js`.
