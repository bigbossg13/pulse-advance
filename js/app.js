import { searchTeams, fetchTeam, fetchEvent } from './ftcscout.js'
import { analyzeEvent, qualPoints, allianceLeadPoints, draftPoints, AWARD_NAMES, remainingPool, rivalsWhoCouldReach } from './advancement.js'

// Where the other Pulse apps live. Change these if they move.
export const LINKS = {
  home: 'https://bigbossg13.github.io/pulse-home/',
  map: 'https://bigbossg13.github.io/pulsepoint/',
  dash: 'https://bigbossg13.github.io/pulsedash/',
}

const FIRST_SEASON = 2025 // advancement points start with DECODE (2025-26)
const MAX_POINTS = 136 // 16 qual + 20 selection + 40 playoffs + 60 Inspire
const ENTRY_TYPES = ['Qualifier', 'LeagueTournament']
const ADVANCING_TYPES = ['Qualifier', 'LeagueTournament', 'SuperQualifier', 'Championship', 'Pilot']
const TYPE_NAMES = {
  Qualifier: 'Qualifier', LeagueTournament: 'League Tournament', LeagueMeet: 'League Meet', SuperQualifier: 'Super Qualifier',
  Championship: 'Regional Championship', FIRSTChampionship: 'FIRST Championship', Premier: 'Premier Event', Scrimmage: 'Scrimmage',
  OffSeason: 'Offseason', Pilot: 'Pilot event', NonAdvancement: 'Non-advancing', Other: 'Event',
}

const $ = (sel, el = document) => el.querySelector(sel)
const main = $('#main')
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
const place = (l) => [l?.city, l?.state, l?.country].filter(Boolean).join(', ')

export function currentSeason(d = new Date()) {
  return d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1
}
const seasonLabel = (s) => `${s}–${String(s + 1).slice(2)}`

function fmtDates(start, end) {
  if (!start) return ''
  const o = { month: 'short', day: 'numeric', timeZone: 'UTC' }
  const a = new Date(start + 'T00:00:00Z'), b = end ? new Date(end.slice(0, 10) + 'T00:00:00Z') : a
  const y = a.getUTCFullYear()
  return a.getTime() === b.getTime() ? `${a.toLocaleDateString('en-US', o)}, ${y}` : `${a.toLocaleDateString('en-US', o)} – ${b.toLocaleDateString('en-US', o)}, ${y}`
}

// ── Routing: #team=1234&season=2026 · #event=USCAQ1&team=1234&season=2026 ──

function route() {
  const p = new URLSearchParams(location.hash.slice(1))
  const season = Number(p.get('season')) || currentSeason()
  $('#season').value = String(season)
  if (p.get('event')) return showEvent(season, p.get('event').toUpperCase(), Number(p.get('team')) || null)
  if (p.get('team')) return showTeam(season, Number(p.get('team')))
  if (p.get('q')) return showHome(season, p.get('q'))
  return showHome(season)
}

function go(params) {
  const p = new URLSearchParams({ season: $('#season').value, ...params })
  location.hash = p.toString()
}

let token = 0
function render(html) { main.innerHTML = html }
function loading(what) { render(`<p class="loading" role="status">Loading ${esc(what)}…</p>`) }
function failed(err, what) {
  render(`<div class="panel error"><h2>Couldn't load ${esc(what)}</h2><p class="muted">${esc(err.message || err)}</p><p><button class="btn" type="button" id="retry">Try again</button></p></div>`)
  $('#retry').addEventListener('click', route)
}

// ── Home ─────────────────────────────────────────────────────────────────────

function recentTeams() {
  try { return JSON.parse(localStorage.getItem('pa:recent') ?? '[]') } catch { return [] }
}
function remember(team) {
  const list = recentTeams().filter((t) => t.number !== team.number)
  list.unshift({ number: team.number, name: team.name })
  try { localStorage.setItem('pa:recent', JSON.stringify(list.slice(0, 8))) } catch { /* ignore */ }
}

async function showHome(season, query) {
  const recent = recentTeams()
  render(`
    <section class="hero stack">
      <p class="eyebrow">FTC ${seasonLabel(season)}</p>
      <h1>Advancement points, and what your team needs to advance.</h1>
      <p>Find a team to see its advancement points at every event this season, where it stands in each event's advancement order, and the results that would send it to the next level.</p>
    </section>
    <section id="results" class="stack" style="margin-top:24px" aria-live="polite"></section>
    ${recent.length ? `<section class="stack" style="margin-top:24px"><h2>Recent teams</h2><div class="chips">${recent.map((t) => `<a class="chip" href="#team=${t.number}&season=${season}"><span class="num">${t.number}</span> ${esc(t.name ?? '')}</a>`).join('')}</div></section>` : ''}
    <section class="stack" style="margin-top:32px">
      <h2>How advancement works</h2>
      <p class="muted" style="max-width:62ch">At each event, teams earn advancement points for their qualification rank (2 to 16), alliance selection (up to 20), playoffs (up to 40) and judged awards (up to 60 for Inspire). The top teams that haven't already advanced take the event's advancing spots. Only a team's first three Qualifying or League Tournaments count.</p>
    </section>`)
  if (query) {
    $('#search').value = query
    runSearch(query, season)
  }
}

async function runSearch(q, season) {
  const box = $('#results')
  if (!box) return
  box.innerHTML = '<p class="loading" role="status">Searching…</p>'
  try {
    const teams = await searchTeams(q)
    if (teams.length === 1 && /^\d+$/.test(q.trim())) return go({ team: teams[0].number })
    box.innerHTML = teams.length
      ? `<h2>Teams matching “${esc(q)}”</h2><ul class="results panel">${teams.map((t) => `<li><a href="#team=${t.number}&season=${season}"><span class="num">${t.number}</span><span><b>${esc(t.name)}</b> <span class="muted small">${esc(place(t.location))}</span></span></a></li>`).join('')}</ul>`
      : `<p class="muted">No team matches “${esc(q)}”.</p>`
  } catch (err) {
    box.innerHTML = `<p class="error">Search failed: ${esc(err.message)}</p>`
  }
}

// ── Team ─────────────────────────────────────────────────────────────────────

async function showTeam(season, number) {
  const my = ++token
  loading(`team ${number}`)
  let team
  try { team = await fetchTeam(number, season) } catch (err) { if (my === token) failed(err, `team ${number}`); return }
  if (my !== token) return
  if (!team) return render(`<div class="panel error"><h2>No team ${number}</h2><p class="muted">FTCScout doesn't know this team number.</p></div>`)
  remember(team)
  document.title = `${team.number} ${team.name} · PulseAdvance`

  const events = (team.events ?? []).filter((e) => e.event).sort((a, b) => (a.event.start ?? '').localeCompare(b.event.start ?? ''))
  const entry = events.filter((e) => ENTRY_TYPES.includes(e.event.type))
  const eligible = new Set(entry.slice(0, 3).map((e) => e.eventCode))
  const qs = team.quickStats
  const next = events.find((e) => !e.event.finished) ?? null
  const dashUrl = `${LINKS.dash}?team=${team.number}${next ? `&event=${encodeURIComponent(next.eventCode)}` : ''}`
  const mapUrl = `${LINKS.map}#season=${season}&team=${team.number}`

  render(`
    <section class="team-head stack">
      <p class="eyebrow">FTC ${seasonLabel(season)} season</p>
      <div class="row"><span class="num-big">${team.number}</span><h1>${esc(team.name)}</h1></div>
      <p class="muted" style="margin:4px 0 0">${esc(place(team.location))}${team.rookieYear ? ` · Rookie year ${team.rookieYear}` : ''}${team.schoolName ? ` · ${esc(team.schoolName)}` : ''}</p>
      <div class="row">
        <a class="btn" href="${dashUrl}">Open the pit display${next ? ` for ${esc(next.event.name)}` : ''}</a>
        <a class="btn ghost" href="${mapUrl}">See on the map</a>
        <a class="btn ghost" href="https://ftcscout.org/teams/${team.number}">FTCScout</a>
      </div>
      ${qs ? `<div class="stats">
        <div class="stat"><b class="num">${qs.tot.value.toFixed(1)}</b><span>Season OPR · #${qs.tot.rank} of ${qs.count}</span></div>
        <div class="stat"><b class="num">${qs.auto.value.toFixed(1)}</b><span>Auto OPR · #${qs.auto.rank}</span></div>
        <div class="stat"><b class="num">${qs.dc.value.toFixed(1)}</b><span>TeleOp OPR · #${qs.dc.rank}</span></div>
        <div class="stat"><b class="num">${Math.round((1 - qs.tot.rank / qs.count) * 100)}%</b><span>Better than this share of teams</span></div>
      </div>` : '<p class="muted">No matches played this season yet.</p>'}
    </section>
    <section class="stack" style="margin-top:32px">
      <div class="row spread"><h2>Path to advancement</h2>
        <div class="legend"><span><i class="seg-qual"></i>Qualification</span><span><i class="seg-sel"></i>Alliance selection</span><span><i class="seg-play"></i>Playoffs</span><span><i class="seg-award"></i>Judged awards</span></div></div>
      <p class="muted small" style="margin:0">Teams advance from each event by advancement points. Only the first three Qualifying or League Tournaments count, and only events in the team's home region.</p>
      ${season < FIRST_SEASON ? '<p class="callout">Advancement points started with the 2025–26 season. Earlier seasons advanced by a different system, so points below are for comparison only.</p>' : ''}
      <div id="events" class="stack">${events.length ? events.map((e) => eventCardShell(e, season, team.number, eligible)).join('') : '<p class="muted">No events this season yet.</p>'}</div>
    </section>`)

  // Fill each event's points as its data arrives (a few at a time).
  const queue = events.filter((e) => e.event.started || e.event.finished)
  const worker = async () => {
    while (queue.length) {
      const e = queue.shift()
      try {
        const ev = await fetchEvent(season, e.eventCode)
        if (my !== token) return
        fillEventCard(e.eventCode, analyzeEvent(ev), team.number, ev)
      } catch (err) {
        const slot = document.getElementById(`pts-${e.eventCode}`)
        if (slot) slot.innerHTML = `<span class="muted small">Couldn't load (${esc(err.message)})</span>`
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
}

function eventCardShell(e, season, team, eligible) {
  const ev = e.event
  const status = ev.finished ? '' : ev.ongoing ? '<span class="tag live">Live</span>' : ev.started ? '<span class="tag live">Under way</span>' : '<span class="tag">Upcoming</span>'
  let note = ''
  if (ENTRY_TYPES.includes(ev.type) && !eligible.has(e.eventCode)) note = '<span class="tag warn">Not counted: after the first three entry events</span>'
  else if (!ADVANCING_TYPES.includes(ev.type)) note = '<span class="tag">No advancement from this event</span>'
  return `<a class="panel ev-card" href="#event=${encodeURIComponent(e.eventCode)}&team=${team}&season=${season}">
    <div class="stack" style="--gap:4px">
      <div class="row">${status}<span class="eyebrow">${esc(TYPE_NAMES[ev.type] ?? ev.type)}</span>${note}</div>
      <h3>${esc(ev.name)}</h3>
      <p class="muted small" style="margin:0">${fmtDates(ev.start, ev.end)} · ${esc(place(ev.location))}</p>
    </div>
    <div class="ev-points" id="pts-${esc(e.eventCode)}">${ev.started || ev.finished ? '<span class="muted small">Loading…</span>' : '<span class="muted small">Not started</span>'}</div>
  </a>`
}

function fillEventCard(code, analysis, team, ev) {
  const slot = document.getElementById(`pts-${code}`)
  if (!slot) return
  const r = analysis.rows.find((x) => x.team === team)
  if (!r) { slot.innerHTML = '<span class="muted small">Not on the team list</span>'; return }
  const pct = (v) => `${(v / MAX_POINTS) * 100}%`
  const phaseWord = { quals: 'so far', selection: 'so far', playoffs: 'so far', done: '', before: '' }[analysis.phase]
  slot.innerHTML = `<b class="num">${r.total}</b><span class="muted small">points ${phaseWord}<br>${ordinal(r.order)} of ${analysis.rows.length} in advancement order</span>`
  const card = slot.closest('.ev-card')
  const bits = [
    `${r.rank ? `Rank ${r.rank}` : 'Unranked'} (${r.qual})`,
    r.selectionLabel ? `${r.selectionLabel} (${r.selection})` : null,
    r.place ? `${ordinal(r.place)} place (${r.playoff})` : null,
    ...r.awards.filter((a) => a.points).map((a) => `${AWARD_NAMES[a.type] ?? a.type} ${ordinal(a.placement)} (${a.points})`),
  ].filter(Boolean)
  card.insertAdjacentHTML('beforeend', `
    <div class="bar" role="img" aria-label="${esc(bits.join(', '))}">
      <i class="seg-qual" style="width:${pct(r.qual)}"></i><i class="seg-sel" style="width:${pct(r.selection)}"></i><i class="seg-play" style="width:${pct(r.playoff)}"></i><i class="seg-award" style="width:${pct(r.award)}"></i>
    </div>
    <p class="muted small" style="margin:0;grid-column:1/-1">${esc(bits.join(' · '))}</p>`)
}

// ── Event: advancement standings and what it takes ───────────────────────────

const spotsKey = (season, code) => `pa:spots:${season}:${code}`
const skipKey = (season, code) => `pa:skip:${season}:${code}`
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d } catch { return d } }
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

const PLAYOFF_ROWS = [['Win the event', 40], ['Finalist', 20], ['3rd place', 10], ['4th place', 5], ['Out before 4th', 0]]
const AWARD_COLS = [['Inspire 1st', 60], ['Inspire 2nd', 30], ['Inspire 3rd', 15], ['Award 1st', 12], ['Award 2nd', 6], ['Award 3rd', 3], ['No award', 0]]

async function showEvent(season, code, team) {
  const my = ++token
  loading(code)
  let ev
  try { ev = await fetchEvent(season, code) } catch (err) { if (my === token) failed(err, code); return }
  if (my !== token) return
  if (!ev) return render(`<div class="panel error"><h2>No event ${esc(code)}</h2><p class="muted">FTCScout has no event with this code in ${seasonLabel(season)}.</p></div>`)
  document.title = `${ev.name} · PulseAdvance`
  const a = analyzeEvent(ev)
  const state = {
    spots: loadJSON(spotsKey(season, code), null),
    skip: new Set(loadJSON(skipKey(season, code), [])),
    team: team && a.rows.some((r) => r.team === team) ? team : null,
    rank: null,
    selection: 'now',
  }
  const me = () => a.rows.find((r) => r.team === state.team)
  // Before alliance selection, a team in the top seeds most likely captains its seed.
  const guessSelection = () => {
    const r = me()
    const A = a.alliances.length || (a.rows.length <= 10 ? 2 : 4)
    return ['quals', 'selection'].includes(a.phase) && r?.rank && r.rank <= A ? `cap:${r.rank}` : 'now'
  }
  if (me()) { state.rank = me().rank; state.selection = guessSelection() }

  const phaseText = {
    before: 'Matches haven’t started. Points below fill in as the event runs.',
    quals: 'Qualification matches are under way. Points are counted as things stand now.',
    selection: 'Qualification is over; alliance selection is next.',
    playoffs: 'Playoffs are under way. Judged awards come at the end.',
    done: 'Final. These are the advancement points as awarded.',
  }[a.phase]

  render(`
    <section class="stack">
      <p class="eyebrow"><a href="#team=${team ?? ''}&season=${season}" ${team ? '' : 'hidden'}>← Team ${team}</a> ${esc(TYPE_NAMES[ev.type] ?? ev.type)} · ${fmtDates(ev.start, ev.end)}</p>
      <h1 style="font-size:clamp(26px,4.5vw,40px)">${esc(ev.name)}</h1>
      <p class="muted" style="margin:0">${esc([ev.location?.venue, place(ev.location)].filter(Boolean).join(' · '))}</p>
      <p>${phaseText}</p>
      <div class="controls panel">
        <label>Advancing spots
          <input id="spots" type="number" min="0" max="64" inputmode="numeric" value="${state.spots ?? ''}" placeholder="?">
        </label>
        <label>Your team
          <select id="me"><option value="">Choose a team</option>${[...a.rows].sort((x, y) => x.team - y.team).map((r) => `<option value="${r.team}" ${r.team === state.team ? 'selected' : ''}>${r.team} ${esc(r.name ?? '')}</option>`).join('')}</select>
        </label>
        <p class="muted small" style="margin:0;flex-basis:100%">Your region publishes the number of advancing spots on <a href="https://ftc-events.firstinspires.org/${season}/${encodeURIComponent(code)}/advancement">FTC Events</a>. Tick teams that already advanced from an earlier event: they're skipped and the next team takes the spot.</p>
      </div>
    </section>
    <section id="need" class="stack" style="margin-top:24px"></section>
    <section class="stack" style="margin-top:24px">
      <h2>Advancement order</h2>
      <div class="table-wrap panel" style="padding:0"><table class="standings" id="standings"></table></div>
    </section>`)

  const draw = () => { drawNeed(a, state); drawStandings(a, state) }
  $('#spots').addEventListener('input', (e) => {
    const v = e.target.value === '' ? null : Math.max(0, Math.min(64, Number(e.target.value)))
    state.spots = v
    saveJSON(spotsKey(season, code), v)
    draw()
  })
  $('#me').addEventListener('change', (e) => {
    state.team = Number(e.target.value) || null
    state.rank = me()?.rank ?? null
    state.selection = guessSelection()
    const p = new URLSearchParams(location.hash.slice(1))
    if (state.team) p.set('team', state.team); else p.delete('team')
    history.replaceState(null, '', '#' + p.toString())
    draw()
  })
  main.addEventListener('change', (e) => {
    const t = e.target
    if (t.matches('input[data-skip]')) {
      const n = Number(t.dataset.skip)
      if (t.checked) state.skip.add(n); else state.skip.delete(n)
      saveJSON(skipKey(season, code), [...state.skip])
      draw()
    } else if (t.id === 'my-rank') {
      state.rank = Number(t.value) || null
      drawNeed(a, state)
    } else if (t.id === 'my-sel') {
      state.selection = t.value
      drawNeed(a, state)
    }
  })
  draw()
}

/**
 * Position the team would take with `total` points, against everyone else as they
 * stand, and whether it is safe even if the remaining points go to the closest rivals.
 */
export function positionWith(total, others, spots, pool) {
  const ahead = others.filter((o) => o.total > total).length
  const level = others.filter((o) => o.total === total).length
  let status = 'unknown'
  if (spots != null) {
    status = ahead + level < spots ? 'in' : ahead < spots ? 'tie' : 'out'
    if (status === 'in' && pool && rivalsWhoCouldReach(total, others, pool) < spots) status = 'safe'
  }
  return { pos: ahead + 1, status }
}

function selectionPoints(state, r, alliances) {
  if (state.selection === 'now') return r.selection
  if (state.selection === 'none') return 0
  const [kind, k] = state.selection.split(':')
  return kind === 'cap' ? allianceLeadPoints(Number(k)) : draftPoints(Number(k))
}

function drawNeed(a, state) {
  const box = $('#need')
  const r = a.rows.find((x) => x.team === state.team)
  if (!r) { box.innerHTML = '<p class="muted">Choose your team above to see what it takes to advance.</p>'; return }
  const others = a.rows.filter((x) => x.team !== r.team && !state.skip.has(x.team))
  const youSkipped = state.skip.has(r.team)

  if (a.phase === 'done') {
    const { pos, status } = positionWith(r.total, others, state.spots)
    box.innerHTML = `<div class="callout"><b>${r.team} finished ${ordinal(pos)} in advancement order with ${r.total} points.</b>
      <p style="margin:4px 0 0">${youSkipped ? 'This team had already advanced, so it doesn’t take a spot here.' : state.spots == null ? 'Enter the number of advancing spots to see whether that was enough.' : status === 'in' ? 'That’s inside the advancing spots.' : status === 'tie' ? 'That’s level with the last advancing spot; the tiebreakers decide it.' : 'That’s outside the advancing spots.'}</p></div>`
    return
  }

  const N = a.N || a.rows.length
  const rank = state.rank ?? r.rank ?? Math.ceil(N / 2)
  const q = qualPoints(rank, N)
  const sel = selectionPoints(state, r, a.alliances)
  const base = q + sel
  const maxAl = Math.max(4, a.alliances.length)
  const selOptions = [['now', `As it stands (${r.selection})`], ['none', 'Not on an alliance (0)']]
  for (let k = 1; k <= maxAl; k++) selOptions.push([`cap:${k}`, `Captain of alliance ${k} (${allianceLeadPoints(k)})`])
  for (let k = 1; k <= maxAl * 2; k++) selOptions.push([`pick:${k}`, `Accept pick ${k} (${draftPoints(k)})`])
  const curPlay = r.playoff, curAward = r.award

  const cells = PLAYOFF_ROWS.map(([label, pp]) => `<tr><th scope="row">${label} <span class="muted">+${pp}</span></th>${AWARD_COLS.map(([, ap]) => {
    const total = base + pp + ap
    const pool = remainingPool(a, { selection: state.selection === 'now' ? 0 : sel, playoff: pp - curPlay > 0 ? pp : 0, award: ap - curAward > 0 ? ap : 0 })
    const { pos, status } = positionWith(total, others, state.spots, pool)
    const now = pp === curPlay && ap === curAward && state.selection === 'now' && rank === r.rank
    const word = { safe: 'advances whatever else happens', in: 'advances if the rest of the event goes as it stands', tie: 'tied for the last spot', out: 'misses out', unknown: '' }[status]
    return `<td class="${status === 'safe' ? 'safe in' : status} ${now ? 'now' : ''}" title="${total} points, ${ordinal(pos)} in advancement order${word ? ', ' + word : ''}">${ordinal(pos)}<br><span class="small">${total}</span></td>`
  }).join('')}</tr>`).join('')

  const combos = PLAYOFF_ROWS.flatMap(([pl, pp]) => AWARD_COLS.map(([al, ap]) => {
    const total = base + pp + ap
    const pool = remainingPool(a, { selection: state.selection === 'now' ? 0 : sel, playoff: pp - curPlay > 0 ? pp : 0, award: ap - curAward > 0 ? ap : 0 })
    return { pl, al, pp, ap, total, status: positionWith(total, others, state.spots, pool).status }
  })).sort((x, y) => x.total - y.total)
  const describe = (c) => `<b>${c.pp ? c.pl.toLowerCase() : 'no playoff points'}${c.ap ? ` plus ${c.al.replace('Award', 'any other award')}` : ''}</b> (${c.total} points)`
  const safe = combos.find((c) => c.status === 'safe')
  const enough = combos.find((c) => c.status === 'in' || c.status === 'safe')
  let easiestText
  if (state.spots == null) easiestText = 'Enter the number of advancing spots above to see which results are enough.'
  else if (!enough) easiestText = 'No combination of playoff result and award is enough with this qualification rank and alliance spot. A better rank or alliance spot helps.'
  else easiestText = `With rank ${rank} and ${sel} alliance-selection points: ${enough === safe ? `the smallest result that's enough is ${describe(enough)}, and it holds whatever else happens.` : `${describe(enough)} is enough if the rest of the event goes as it stands; ${safe ? `${describe(safe)} is enough whatever else happens.` : 'no result is certain yet.'}`}`

  box.innerHTML = `
    <h2>What ${r.team} needs</h2>
    <div class="callout"><p style="margin:0">${youSkipped ? 'You marked this team as already advanced, so it doesn’t need a spot here. ' : ''}${easiestText}</p></div>
    <div class="controls">
      <label>Qualification rank <select id="my-rank">${Array.from({ length: N }, (_, i) => i + 1).map((k) => `<option value="${k}" ${k === rank ? 'selected' : ''}>${k}${k === r.rank ? ' (now)' : ''} · ${qualPoints(k, N)} pts</option>`).join('')}</select></label>
      <label>Alliance selection <select id="my-sel">${selOptions.map(([v, l]) => `<option value="${v}" ${v === state.selection ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="table-wrap"><table class="need">
      <caption class="sr-only">Advancement order position for each playoff result and judged award</caption>
      <thead><tr><td></td>${AWARD_COLS.map(([l, p]) => `<th scope="col">${l}<br><span class="muted">+${p}</span></th>`).join('')}</tr></thead>
      <tbody>${cells}</tbody></table></div>
    <div class="key"><span class="k-safe">Safe whatever else happens</span><span class="k-in">In as things stand</span><span class="k-tie">Tied for the last spot</span><span class="k-out">Misses out</span><span>Each cell: place in advancement order, then total points. The outlined cell is where you stand now.</span></div>
    <p class="muted small" style="margin:0">“In as things stand” counts other teams with the points they have now. “Safe” assumes the alliance spots, playoff places and awards still to come go to your closest rivals in the worst way for you. Qualification ranks can still change while matches are being played.</p>`
}

function drawStandings(a, state) {
  const { spots, skip, team } = state
  let taken = 0
  const rows = a.rows.map((r) => {
    const skipped = skip.has(r.team)
    const adv = spots != null && !skipped && taken < spots
    if (adv) taken++
    const cut = spots != null && adv && taken === spots
    const awards = r.awards.filter((x) => x.points).map((x) => `${AWARD_NAMES[x.type] ?? x.type} ${ordinal(x.placement)}`).join(', ')
    return `<tr class="${adv ? 'adv' : ''} ${skipped ? 'skip' : ''} ${r.team === team ? 'you' : ''} ${cut ? 'cutline' : ''}">
      <td class="num">${r.order}</td>
      <td class="name"><a href="#team=${r.team}&season=${$('#season').value}"><span class="num">${r.team}</span></a> ${esc(r.name ?? '')}</td>
      <td class="num">${r.rank ?? '–'}</td><td class="num">${r.qual}</td>
      <td class="num" title="${esc(r.selectionLabel ?? '')}">${r.selection || '–'}</td>
      <td class="num" title="${r.place ? ordinal(r.place) + ' place' : ''}">${r.playoff || '–'}</td>
      <td class="num" title="${esc(awards)}">${r.award || '–'}</td>
      <td class="num total">${r.total}</td>
      <td><label class="sr-only" for="sk-${r.team}">Already advanced</label><input id="sk-${r.team}" type="checkbox" data-skip="${r.team}" ${skipped ? 'checked' : ''}></td>
    </tr>`
  }).join('')
  $('#standings').innerHTML = `<thead><tr><th>#</th><th>Team</th><th>Rank</th><th>Qual</th><th>Alliance</th><th>Playoffs</th><th>Awards</th><th>Total</th><th>Already<br>advanced</th></tr></thead><tbody>${rows}</tbody>`
}

// ── Boot ─────────────────────────────────────────────────────────────────────

function boot() {
  const sel = $('#season')
  const now = currentSeason()
  for (let s = now; s >= 2019; s--) sel.insertAdjacentHTML('beforeend', `<option value="${s}">${seasonLabel(s)}</option>`)
  sel.addEventListener('change', () => {
    const p = new URLSearchParams(location.hash.slice(1))
    p.set('season', sel.value)
    location.hash = p.toString()
  })
  $('#search-form').addEventListener('submit', (e) => {
    e.preventDefault()
    const q = $('#search').value.trim()
    if (!q) return
    if (/^\d+$/.test(q)) go({ team: q })
    else go({ q })
  })
  window.addEventListener('hashchange', () => { route(); main.focus({ preventScroll: true }); window.scrollTo(0, 0) })
  route()
}

if (typeof window !== 'undefined' && document.getElementById('main')) boot()
