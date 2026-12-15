import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { qualPoints, erf, inverseErf, analyzeEvent, awardPoints, advancingTeams } from '../js/advancement.js'

test('erf and its inverse agree', () => {
  for (const x of [-0.99, -0.5, 0, 0.1, 0.5, 0.9, 0.9346, 0.999]) assert.ok(Math.abs(erf(inverseErf(x)) - x) < 1e-12, String(x))
  assert.ok(Math.abs(erf(1) - 0.8427007929497149) < 1e-14)
})

test('qualification points match manual Table 4-3 (28 teams)', () => {
  const want = { 1: 16, 2: 15, 3: 14, 4: 14, 12: 10, 13: 10, 14: 10, 25: 6, 26: 5, 27: 5, 28: 4 }
  for (const [r, p] of Object.entries(want)) assert.equal(qualPoints(+r, 28), p, `rank ${r}`)
})

test('qualification points stay between 2 and 16 for any event size', () => {
  for (let N = 4; N <= 80; N++) {
    let last = 17
    for (let R = 1; R <= N; R++) {
      const p = qualPoints(R, N)
      assert.ok(p >= 2 && p <= 16 && p <= last, `N=${N} R=${R} p=${p}`)
      last = p
    }
    assert.equal(qualPoints(1, N), 16)
  }
})

test('award points', () => {
  assert.equal(awardPoints('Inspire', 1), 60)
  assert.equal(awardPoints('Inspire', 3), 15)
  assert.equal(awardPoints('Think', 2), 6)
  assert.equal(awardPoints('JudgesChoice', 1), 12)
  assert.equal(awardPoints('Motivate', 1), 0)
  assert.equal(awardPoints('Winner', 1), 0)
})

const sample = new URL('./fixtures/AUBRQ1-2026.json', import.meta.url)
test('a real event: Brisbane South Qualifier 2026', { skip: !existsSync(sample) }, () => {
  const event = JSON.parse(readFileSync(sample, 'utf8')).data.eventByCode
  const { rows, alliances, phase, N } = analyzeEvent(event)
  assert.equal(phase, 'done')
  assert.equal(N, 17) // 18 teams, one judging only
  assert.equal(alliances.length, 4)
  assert.deepEqual(alliances.map((a) => a.captain), [18439, 26000, 11506, 14340])
  const row = (n) => rows.find((r) => r.team === n)
  // Rank 1 captain of the winning alliance, Sustain 1st place.
  assert.equal(row(18439).qual, 16)
  assert.equal(row(18439).selection, 20)
  assert.equal(row(18439).playoff, 40)
  assert.equal(row(18439).award, 12)
  // Partner of the winners: pick 1.
  assert.equal(row(19450).selection, 20)
  assert.equal(row(19450).place, 1)
  // Finalists and the 3rd and 4th place alliances.
  assert.equal(row(26000).place, 2)
  assert.equal(row(14340).place, 3)
  assert.equal(row(11506).place, 4)
  // Inspire 1st place.
  assert.equal(row(23334).award, 60)
  const { advancing } = advancingTeams(rows, 3)
  assert.equal(advancing.size, 3)
  // Inspire 1st (60) on the 3rd-place alliance outscores the rank-1 winning captain.
  assert.equal(rows[0].team, 23334)
  assert.equal(rows[1].team, 18439)
})

test('worst case: rivals who could still reach a total', async () => {
  const { rivalsWhoCouldReach } = await import('../js/advancement.js')
  const others = [{ total: 16 }, { total: 15 }, { total: 14 }, { total: 10 }]
  // Nothing left to give: only teams already at or above count.
  assert.equal(rivalsWhoCouldReach(15, others, { sel: [], play: [], award: [] }), 2)
  // One Inspire (60) left: one more rival can get there.
  assert.equal(rivalsWhoCouldReach(60, others, { sel: [], play: [], award: [60] }), 1)
  // Two playoff wins (40) and two captain slots (20): two rivals reach 55, not three.
  assert.equal(rivalsWhoCouldReach(55, others, { sel: [20, 20], play: [40, 40], award: [] }), 2)
})
