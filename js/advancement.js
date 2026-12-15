// FTC advancement points, as defined in the Competition Manual, Section 4.1
// (2025-26 DECODE and 2026-27 BIOBUZZ seasons).
//
//   Qualification phase  2 to 16 points, from rank (inverse error function, alpha 1.07)
//   ALLIANCE lead        21 minus the alliance number
//   Draft acceptance     21 minus the draft position accepted
//   Playoffs             40 winner, 20 finalist, 10 third, 5 fourth
//   Judged awards        Inspire 60 / 30 / 15, every other points-eligible award 12 / 6 / 3
//
// Works on an event as FTCScout returns it (see ftcscout.js). Pure functions,
// no DOM, so the same file runs in the browser and in Node tests.

export const ALPHA = 1.07

/** Awards that count for advancement (manual A211, Table 6-1). */
export const POINT_AWARDS = ['Inspire', 'Think', 'Connect', 'Reach', 'Sustain', 'Design', 'Innovate', 'Control', 'JudgesChoice']

export const AWARD_NAMES = {
  Inspire: 'Inspire', Think: 'Think', Connect: 'Connect', Reach: 'Reach', Sustain: 'Sustain', Design: 'Design',
  Innovate: 'Innovate', Control: 'Control', JudgesChoice: "Judges' Choice", Motivate: 'Motivate', Promote: 'Promote',
  Compass: 'Compass', Winner: 'Winning Alliance', Finalist: 'Finalist Alliance', DeansListWinner: "Dean's List Winner",
  DeansListFinalist: "Dean's List Finalist", DeansListSemiFinalist: "Dean's List Semi-Finalist", TopRanked: 'Top Ranked',
  DivisionWinner: 'Division Winner', DivisionFinalist: 'Division Finalist', ConferenceFinalist: 'Conference Finalist',
}

export const PLAYOFF_POINTS = { 1: 40, 2: 20, 3: 10, 4: 5 }

export function awardPoints(type, placement) {
  if (!POINT_AWARDS.includes(type)) return 0
  const table = type === 'Inspire' ? [60, 30, 15] : [12, 6, 3]
  return table[placement - 1] ?? 0
}

/** Inverse error function (Giles 2010 single-precision approximation, refined by Newton steps). */
export function inverseErf(x) {
  if (x <= -1) return -Infinity
  if (x >= 1) return Infinity
  let w = -Math.log((1 - x) * (1 + x)), p
  if (w < 5) {
    w -= 2.5
    p = 2.81022636e-08
    for (const c of [3.43273939e-07, -3.5233877e-06, -4.39150654e-06, 0.00021858087, -0.00125372503, -0.00417768164, 0.246640727, 1.50140941]) p = c + p * w
  } else {
    w = Math.sqrt(w) - 3
    p = -0.000200214257
    for (const c of [0.000100950558, 0.00134934322, -0.00367342844, 0.00573950773, -0.0076224613, 0.00943887047, 1.00167406, 2.83297682]) p = c + p * w
  }
  let y = p * x
  for (let i = 0; i < 2; i++) y -= (erf(y) - x) / (2 / Math.sqrt(Math.PI) * Math.exp(-y * y))
  return y
}

/** Error function (Abramowitz & Stegun 7.1.26 is too coarse; use a series / continued fraction). */
export function erf(x) {
  const s = Math.sign(x), a = Math.abs(x)
  if (a < 2.5) {
    // Maclaurin series converges fast in this range.
    let sum = a, term = a, n = 0
    while (Math.abs(term) > 1e-16 * Math.abs(sum)) {
      n++
      term *= -a * a / n
      sum += term / (2 * n + 1)
    }
    return s * 2 / Math.sqrt(Math.PI) * sum
  }
  // erfc continued fraction for the tail.
  let f = 0
  for (let k = 60; k >= 1; k--) f = k / 2 / (a + f)
  const erfc = Math.exp(-a * a) / Math.sqrt(Math.PI) / (a + f)
  return s * (1 - erfc)
}

/** Qualification phase points for rank R of N teams (manual 4.1.1). */
export function qualPoints(R, N, alpha = ALPHA) {
  if (!R || !N) return 0
  const v = inverseErf((N - 2 * R + 2) / (alpha * N)) * (7 / inverseErf(1 / alpha)) + 9
  // Guard against floating-point noise just above a whole number.
  return Math.min(16, Math.max(2, Math.ceil(v - 1e-9)))
}

export const allianceLeadPoints = (n) => (n ? Math.max(0, 21 - n) : 0)
export const draftPoints = (pos) => (pos ? Math.max(0, 21 - pos) : 0)

// ── Event analysis ───────────────────────────────────────────────────────────

const isQual = (m) => m.tournamentLevel === 'Quals'
const isPlayoff = (m) => m.tournamentLevel && m.tournamentLevel !== 'Quals'

function sideScore(m, color) {
  const s = m.scores?.[color]
  return s ? { total: s.totalPoints ?? null, np: s.totalPointsNp ?? s.totalPoints ?? null, auto: s.autoPoints ?? null } : null
}

function matchWinner(m) {
  const r = sideScore(m, 'red'), b = sideScore(m, 'blue')
  if (!m.hasBeenPlayed || !r || !b || r.total == null || b.total == null) return null
  return r.total > b.total ? 'Red' : b.total > r.total ? 'Blue' : 'Tie'
}

/** Alliances from the playoff schedule: captain, picks and alliance number (captains by qual rank). */
export function findAlliances(event, rankOf) {
  const byCaptain = new Map()
  for (const m of event.matches ?? []) {
    if (!isPlayoff(m)) continue
    for (const color of ['Red', 'Blue']) {
      const side = (m.teams ?? []).filter((t) => t.alliance === color)
      const cap = side.find((t) => t.allianceRole === 'Captain')
      if (!cap) continue
      const a = byCaptain.get(cap.teamNumber) ?? { captain: cap.teamNumber, first: null, second: null }
      for (const t of side) {
        if (t.allianceRole === 'FirstPick') a.first = t.teamNumber
        if (t.allianceRole === 'SecondPick') a.second = t.teamNumber
      }
      byCaptain.set(cap.teamNumber, a)
    }
  }
  const list = [...byCaptain.values()].sort((a, b) => (rankOf(a.captain) ?? 999) - (rankOf(b.captain) ?? 999))
  list.forEach((a, i) => { a.number = i + 1 })
  return list
}

/** Playoff placement per team: 1 winner, 2 finalist, 3, 4, ... (null while undecided). */
export function playoffPlaces(event, alliances) {
  const places = new Map()
  const allianceOf = new Map()
  for (const a of alliances) for (const t of [a.captain, a.first, a.second]) if (t) allianceOf.set(t, a)
  const setPlace = (a, p) => { for (const t of [a.captain, a.first, a.second]) if (t) places.set(t, p) }

  const playoffs = (event.matches ?? []).filter(isPlayoff)
  const sideAlliance = (m, color) => {
    const t = (m.teams ?? []).find((x) => x.alliance === color && allianceOf.has(x.teamNumber))
    return t ? allianceOf.get(t.teamNumber) : null
  }

  if (playoffs.some((m) => m.tournamentLevel === 'DoubleElim')) {
    // Double elimination: an alliance is out at its second loss. The k-th
    // alliance knocked out (of A) places A - k + 1; the last one standing wins.
    const losses = new Map()
    const out = []
    const series = new Map()
    for (const m of playoffs) {
      const key = m.series ?? m.matchNum
      if (!series.has(key)) series.set(key, [])
      series.get(key).push(m)
    }
    for (const key of [...series.keys()].sort((a, b) => a - b)) {
      // A replayed match replaces an earlier tie.
      const decided = series.get(key).filter((m) => ['Red', 'Blue'].includes(matchWinner(m))).pop()
      if (!decided) continue
      const loser = sideAlliance(decided, decided && matchWinner(decided) === 'Red' ? 'Blue' : 'Red')
      if (!loser) continue
      const n = (losses.get(loser) ?? 0) + 1
      losses.set(loser, n)
      if (n === 2) out.push(loser)
    }
    const A = alliances.length
    out.forEach((a, k) => setPlace(a, A - k))
    const alive = alliances.filter((a) => !out.includes(a))
    if (alive.length === 1 && out.length === A - 1 && A > 1) setPlace(alive[0], 1)
  } else if (playoffs.length) {
    // Older best-of-three semifinals and final.
    const winsIn = (level) => {
      const w = new Map()
      for (const m of playoffs.filter((x) => x.tournamentLevel === level)) {
        const c = matchWinner(m)
        if (c !== 'Red' && c !== 'Blue') continue
        const a = sideAlliance(m, c)
        if (a) w.set(a, (w.get(a) ?? 0) + 1)
      }
      return w
    }
    const finals = winsIn('Finals')
    const finalists = new Set(playoffs.filter((m) => m.tournamentLevel === 'Finals').flatMap((m) => [sideAlliance(m, 'Red'), sideAlliance(m, 'Blue')]).filter(Boolean))
    const champ = [...finals].find(([, n]) => n >= 2)?.[0]
    if (champ) { setPlace(champ, 1); for (const a of finalists) if (a !== champ) setPlace(a, 2) }
    const semiTeams = new Set(playoffs.filter((m) => m.tournamentLevel === 'Semis').flatMap((m) => [sideAlliance(m, 'Red'), sideAlliance(m, 'Blue')]).filter(Boolean))
    if (finalists.size === 2) {
      const losers = [...semiTeams].filter((a) => !finalists.has(a)).sort((a, b) => a.number - b.number)
      losers.forEach((a, i) => setPlace(a, 3 + i))
    }
  }

  // The official alliance awards win over anything worked out from scores.
  const winners = (event.awards ?? []).filter((x) => x.type === 'Winner').map((x) => x.teamNumber)
  const finalistsAw = (event.awards ?? []).filter((x) => x.type === 'Finalist').map((x) => x.teamNumber)
  for (const t of winners) places.set(t, 1)
  for (const t of finalistsAw) places.set(t, 2)
  return places
}

/** Phase of the event, for wording. */
export function eventPhase(event) {
  const matches = event.matches ?? []
  const quals = matches.filter(isQual)
  const playoffs = matches.filter(isPlayoff)
  if (!matches.length) return 'before'
  if (event.finished || (event.awards ?? []).some((a) => a.type === 'Winner')) return 'done'
  if (playoffs.length) return 'playoffs'
  if (quals.length && quals.every((m) => m.hasBeenPlayed)) return 'selection'
  return 'quals'
}

/**
 * Advancement standings for one event.
 * Returns { phase, N, alliances, rows } where rows are sorted in advancement order
 * (manual Table 4-2) and each row has the points breakdown and tiebreak values.
 */
export function analyzeEvent(event) {
  const teams = event.teams ?? []
  const rank = new Map()
  for (const t of teams) if (t.stats?.rank && (t.stats.qualMatchesPlayed ?? 1) > 0) rank.set(t.teamNumber, t.stats.rank)
  const N = rank.size
  const rankOf = (n) => rank.get(n) ?? null

  const alliances = findAlliances(event, rankOf)
  const places = playoffPlaces(event, alliances)

  // Qualification match scores per team for the late tiebreakers.
  const qualScores = new Map()
  for (const m of (event.matches ?? []).filter(isQual)) {
    if (!m.hasBeenPlayed) continue
    for (const t of m.teams ?? []) {
      const s = sideScore(m, t.alliance === 'Red' ? 'red' : 'blue')
      if (!s || t.surrogate) continue
      if (!qualScores.has(t.teamNumber)) qualScores.set(t.teamNumber, [])
      qualScores.get(t.teamNumber).push(s)
    }
  }

  const awardsBy = new Map()
  for (const a of event.awards ?? []) {
    if (!a.teamNumber) continue
    if (!awardsBy.has(a.teamNumber)) awardsBy.set(a.teamNumber, [])
    awardsBy.get(a.teamNumber).push(a)
  }

  const rows = teams.map((t) => {
    const n = t.teamNumber
    const R = rankOf(n)
    const qual = R ? qualPoints(R, N) : 0
    const al = alliances.find((a) => a.captain === n || a.first === n || a.second === n) ?? null
    let selection = 0, selectionLabel = null
    if (al) {
      if (al.captain === n) { selection = allianceLeadPoints(al.number); selectionLabel = `Alliance ${al.number} captain` }
      else if (al.first === n) { selection = draftPoints(al.number); selectionLabel = `Pick ${al.number} (alliance ${al.number})` }
      else { const pos = alliances.length + al.number; selection = draftPoints(pos); selectionLabel = `Pick ${pos} (alliance ${al.number})` }
    }
    const place = places.get(n) ?? null
    const playoff = PLAYOFF_POINTS[place] ?? 0
    const awards = (awardsBy.get(n) ?? []).map((a) => ({ ...a, points: awardPoints(a.type, a.placement) }))
    const award = awards.reduce((s, a) => s + a.points, 0)
    const scores = qualScores.get(n) ?? []
    const nps = scores.map((s) => s.np ?? 0).sort((a, b) => b - a)
    const avg = (k) => (scores.length ? scores.reduce((s, x) => s + (x[k] ?? 0), 0) / scores.length : 0)
    return {
      team: n,
      name: t.team?.name ?? null,
      rank: R,
      qual, selection, selectionLabel, playoff, place, award, awards,
      alliance: al?.number ?? null,
      total: qual + selection + playoff + award,
      tiebreak: [award, playoff, selection, qual, t.stats?.avg?.totalPointsNp ?? avg('np'), t.stats?.avg?.autoPoints ?? avg('auto'), nps[0] ?? 0, nps[1] ?? 0],
    }
  })

  rows.sort((a, b) => b.total - a.total || compareTiebreak(a.tiebreak, b.tiebreak) || (a.rank ?? 999) - (b.rank ?? 999))
  rows.forEach((r, i) => { r.order = i + 1 })
  return { phase: eventPhase(event), N, alliances, rows }
}

function compareTiebreak(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]
  return 0
}

// ── Worst case: how many rivals could still pass a total ─────────────────────

/** Judged-award points still to be given, by event size (manual Table 6-1, simplified). */
function awardPool(teamCount) {
  if (teamCount <= 10) return [60, 12, 12, 12]
  if (teamCount <= 20) return [60, 30, 12, 12, 12, 12, 12]
  if (teamCount <= 40) return [60, 30, 15, 12, 12, 12, 12, 12, 6, 6, 6, 6]
  return [60, 30, 15, 12, 12, 12, 12, 12, 6, 6, 6, 6, 6, 3, 3, 3, 3, 3]
}

/**
 * Points still to be handed out at the event, one entry per team slot.
 * `mine` = { selection, playoff, award } removes the slots the scenario gives your team.
 */
export function remainingPool(analysis, mine = {}) {
  const { phase, alliances, rows } = analysis
  const A = alliances.length || (rows.length <= 10 ? 2 : 4)
  const take = (arr, v) => { const i = v ? arr.indexOf(v) : -1; if (i >= 0) arr.splice(i, 1); return arr }
  let sel = [], play = [], award = []
  if (phase === 'before' || phase === 'quals' || phase === 'selection') {
    for (let k = 1; k <= A; k++) sel.push(allianceLeadPoints(k), draftPoints(k))
  }
  if (phase !== 'done') {
    const given = new Set(rows.filter((r) => r.place).map((r) => r.place))
    for (const [p, pts] of Object.entries(PLAYOFF_POINTS)) if (Number(p) <= A && !given.has(Number(p))) play.push(pts, pts)
    if (!rows.some((r) => r.award)) award = awardPool(rows.length)
  }
  sel = take(sel.sort((a, b) => b - a), mine.selection)
  play = take(play.sort((a, b) => b - a), mine.playoff)
  award = take(award.sort((a, b) => b - a), mine.award)
  return { sel, play, award, playoffsStarted: phase === 'playoffs' }
}

/**
 * How many of `others` could finish level with or above `total` if the remaining
 * points went to them in the most damaging way (greedy: cheapest rivals first,
 * at most one alliance slot, one playoff place and one judged award each).
 */
export function rivalsWhoCouldReach(total, others, pool) {
  const p = { sel: [...pool.sel], play: [...pool.play], award: [...pool.award] }
  let count = 0
  const needs = []
  for (const o of others) {
    const need = total - o.total
    if (need <= 0) count++
    else needs.push({ o, need })
  }
  needs.sort((a, b) => a.need - b.need)
  const opts = (arr, allowed) => [0, ...(allowed ? [...new Set(arr)] : [])]
  for (const { o, need } of needs) {
    let best = null
    // A team with an alliance spot or playoff place already can't take another.
    for (const s of opts(p.sel, !o.selection)) for (const pl of opts(p.play, !o.place && (!pool.playoffsStarted || o.alliance))) for (const aw of opts(p.award, !o.award)) {
      const sum = s + pl + aw
      if (sum >= need && (!best || sum < best.sum)) best = { s, pl, aw, sum }
    }
    if (!best) continue
    count++
    const use = (arr, v) => { if (v) arr.splice(arr.indexOf(v), 1) }
    use(p.sel, best.s); use(p.play, best.pl); use(p.award, best.aw)
  }
  return count
}

/**
 * Advancing teams: the top `slots` rows, skipping teams marked as already advanced
 * or ineligible. Returns { advancing: Set, cutoff: points of the last advancing team }.
 */
export function advancingTeams(rows, slots, skip = new Set()) {
  const advancing = new Set()
  let cutoff = null
  for (const r of rows) {
    if (advancing.size >= slots) break
    if (skip.has(r.team)) continue
    advancing.add(r.team)
    cutoff = r.total
  }
  return { advancing, cutoff }
}
