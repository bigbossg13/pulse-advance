// FTCScout GraphQL client (https://ftcscout.org/api). FTCScout allows
// cross-origin requests, so everything runs in the browser.
// Advancement points exist from the 2025 season (DECODE) on.

export const FTCSCOUT_URL = 'https://api.ftcscout.org/graphql'
const TTL = 60 * 1000

async function gql(query, variables = {}, { cacheKey, ttl = TTL } = {}) {
  if (cacheKey) {
    try {
      const hit = JSON.parse(sessionStorage.getItem(cacheKey) ?? 'null')
      if (hit && Date.now() - hit.at < ttl) return hit.data
    } catch { /* storage unavailable */ }
  }
  let res
  for (let attempt = 0; ; attempt++) {
    res = await fetch(FTCSCOUT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    })
    // FTCScout rate-limits bursts; back off and try again a couple of times.
    if (res.status !== 429 || attempt >= 2) break
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
  }
  if (!res.ok) throw new Error(`FTCScout answered ${res.status}`)
  const json = await res.json()
  if (json.errors?.length) throw new Error(`FTCScout: ${json.errors.map((e) => e.message).join('; ')}`)
  if (cacheKey) try { sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data: json.data })) } catch { /* full */ }
  return json.data
}

const n = (season) => Number(season)

export async function searchTeams(text) {
  const t = text.trim()
  if (/^\d+$/.test(t)) {
    const d = await gql('query T($n:Int!){ teamByNumber(number:$n){ number name location { city state country } } }', { n: Number(t) })
    return d.teamByNumber ? [d.teamByNumber] : []
  }
  const d = await gql('query S($q:String!){ teamsSearch(searchText:$q, limit:12){ number name location { city state country } } }', { q: t })
  return d.teamsSearch ?? []
}

export async function fetchTeam(number, season) {
  const s = n(season)
  const d = await gql(`query Team($n:Int!){
    teamByNumber(number:$n){
      number name schoolName rookieYear website
      location { city state country }
      quickStats(season:${s}){ tot { value rank } auto { value rank } dc { value rank } eg { value rank } count }
      events(season:${s}){
        eventCode
        event { season code name type start end regionCode remote finished ongoing started location { city state country } }
        stats { ... on TeamEventStats${s} { rank qualMatchesPlayed } }
      }
    }
  }`, { n: Number(number) }, { cacheKey: `pa:team:${s}:${number}` })
  return d.teamByNumber
}

export async function fetchEvent(season, code) {
  const s = n(season)
  const d = await gql(`query Event($c:String!){
    eventByCode(season:${s}, code:$c){
      season code name type regionCode start end timezone started ongoing finished remote
      location { venue city state country }
      awards { type placement teamNumber personName }
      teams { teamNumber team { name location { city state country } } stats { ... on TeamEventStats${s} { rank rp qualMatchesPlayed avg { totalPointsNp autoPoints } } } }
      matches { id series matchNum tournamentLevel hasBeenPlayed scheduledStartTime
        teams { teamNumber alliance station allianceRole surrogate }
        scores { ... on MatchScores${s} { red { totalPoints totalPointsNp autoPoints } blue { totalPoints totalPointsNp autoPoints } } } }
    }
  }`, { c: code }, { cacheKey: `pa:event:${s}:${code}` })
  return d.eventByCode
}

/** Season stats for many teams at once (one request per 40 teams). */
export async function fetchSeasonStats(numbers, season) {
  const s = n(season)
  const out = new Map()
  for (let i = 0; i < numbers.length; i += 40) {
    const batch = numbers.slice(i, i + 40)
    const q = `query Q { ${batch.map((t) => `t${t}: teamByNumber(number:${Number(t)}){ number quickStats(season:${s}){ tot { value rank } auto { value } count } }`).join(' ')} }`
    const d = await gql(q, {}, { cacheKey: `pa:qs:${s}:${batch.join(',')}`, ttl: 10 * 60 * 1000 })
    for (const v of Object.values(d)) if (v) out.set(v.number, v.quickStats)
  }
  return out
}
