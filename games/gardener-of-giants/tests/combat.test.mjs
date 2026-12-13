import test from 'node:test'
import assert from 'node:assert/strict'
import { arena, clearLine, enemyPlans, hex, resolve, squad, visible } from '../src/combat.ts'

import { conflict, destinations, forecast, playRound, position, used } from '../src/round.ts'

const move = id => ({ kind: 'Move', to: hex(id) })
const shoot = id => ({ kind: 'Shoot', to: hex(id) })

test('a ghost reserves the destination and releases the origin for a chain or swap', () => {
  const units = squad()
  const [hunter, brewer] = units
  const plans = { Hunter: move('D3') }
  const steps = destinations(units, { Hunter: [{ move: 'Step', to: hex('D3') }] }, brewer, 'Step')
  assert.ok(steps.includes(hunter.at))
  assert.ok(!steps.includes(hex('D3')))
  plans.Brewer = move('D2')
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['D3', 'D2'])
  delete plans.Hunter
  assert.ok(conflict(units, { Brewer: [{ move: 'Step', to: hunter.at }] }))
  plans.Hunter = move('E2')
  assert.equal(conflict(units, { Brewer: [{ move: 'Step', to: hunter.at }], Hunter: [{ move: 'Step', to: brewer.at }] }), undefined)
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['E2', 'D2'])
})

test('a clash stops both movers and the ally following behind', () => {
  const units = squad()
  units[2].at = hex('D4')
  const result = resolve(units, { Hunter: move('D3'), Boar: move('D3'), Brewer: move('D2') })
  assert.deepEqual(result.units.map(u => u.at), units.map(u => u.at))
  assert.equal(result.units[0].facing, units[2].at)
  assert.equal(result.units[2].facing, units[0].at)
})

test('rocks block shots and sight in both directions and fog respects individual sight', () => {
  const units = squad()
  assert.ok(!clearLine(hex('D3'), hex('B3')))
  assert.ok(!destinations(units, {}, units[0], 'Step').includes(hex('C3')))
  for (const a of arena) for (const b of arena) assert.equal(clearLine(a, b), clearLine(b, a))
  assert.ok(visible(units, hex('D6')))
  units[0].hp = 0
  assert.ok(!visible(units, hex('D6')))
})

test('an announced attack hits a stationary hero but can be dodged, without friendly fire', () => {
  const units = squad()
  units[2].at = hex('D3')
  units[3].hp = 0
  const orders = enemyPlans(units)
  assert.deepEqual(orders.Boar, shoot('D2'))
  assert.equal(resolve(units, orders).units[0].hp, 7)
  const dodge = resolve(units, { ...orders, Hunter: move('E1'), Brewer: shoot('E1') })
  assert.equal(dodge.units[0].hp, 10)
})

test('shots hit after movement and lethal shots are simultaneous', () => {
  const units = squad()
  const result = resolve(units, { ...enemyPlans(units), Hunter: shoot('D4') })
  assert.equal(result.units[2].hp, 10)
  const [hero, , foe] = units
  foe.at = hex('D3')
  hero.hp = foe.hp = 2
  assert.equal(resolve([hero, foe], { Hunter: shoot('D3'), Boar: shoot('D2') }).outcome, 'Draw')
})

test('each hero has an independent 60-tick budget and the clock resolves action starts', () => {
  const units = squad()
  const lane = [
    { move: 'Step', to: hex('D3') },
    { move: 'Dash', to: hex('D5') },
    { move: 'Quick', target: 'Boar' },
  ]
  assert.equal(used(lane), 60)
  assert.equal(position(units[0], lane, 14), hex('D3'))
  assert.equal(position(units[0], lane, 15), hex('D5'))
  assert.deepEqual(destinations(units, { Hunter: lane }, units[0], 'Step'), [])
  const lanes = { Hunter: lane, Brewer: [{ move: 'Step', to: hex('D2') }] }
  const frames = playRound(units, lanes, new Map())
  assert.deepEqual(frames.map(f => f.tick), [0, 15, 40])
  assert.equal(frames[0].units[1].at, hex('D2'))
  assert.equal(frames[2].units[2].hp, 10)
  assert.throws(() => playRound(units, { Hunter: [...lane, lane[2]] }, forecast(units)), /budget/)
})

test('a dash stops one short of a clash and cannot pass through cover', () => {
  const units = squad()
  units[2].at = hex('D5')
  const frames = playRound(units, { Hunter: [{ move: 'Dash', to: hex('D4') }] },
    new Map([[0, { Boar: move('D4') }]]))
  assert.equal(frames[0].units[0].at, hex('D3'))
  assert.equal(frames[0].units[2].at, hex('D5'))
  units[0].at = hex('D3')
  assert.ok(!destinations(units, {}, units[0], 'Dash').includes(hex('B3')))
})

test('shots lock at their own start and defeated units lose later actions', () => {
  const units = squad()
  units[2].at = hex('D4')
  units[2].hp = 5
  const lane = [{ move: 'Aimed', target: 'Boar' }, { move: 'Quick', target: 'Boar' }]
  const frames = playRound(units, { Hunter: lane }, new Map([[20, { Boar: shoot('D2') }]]))
  assert.equal(frames[0].units[2].hp, 0)
  assert.equal(frames[1].units[0].hp, 10)
  assert.equal(frames[2].units[3].hp, 10)
})

test('Mark boosts allied Bomb damage, including an attack starting on the same tick', () => {
  const baseline = squad()
  baseline[2].at = hex('D4')
  baseline[3].at = hex('D5')
  baseline[1].at = hex('E3')
  const plainFrames = playRound(baseline, { Brewer: [{ move: 'Bomb', to: hex('D4') }] }, new Map())
  const plainBoarHp = plainFrames.at(-1).units[2].hp

  const marked = squad()
  marked[2].at = hex('D4')
  marked[3].at = hex('D5')
  marked[1].at = hex('E3')
  const markedFrames = playRound(marked, {
    Hunter: [{ move: 'Mark', target: 'Boar' }],
    Brewer: [{ move: 'Bomb', to: hex('D4') }],
  }, new Map())
  assert.equal(plainBoarHp, 8)
  assert.equal(markedFrames.at(-1).units[2].hp, 6)
  assert.equal(markedFrames.at(-1).units[3].hp, 6)
})

test('Salve heals up to max HP and does not revive a defeated hero', () => {
  const hurt = squad()
  hurt[0].hp = 8
  const healed = playRound(hurt, { Brewer: [{ move: 'Salve', target: 'Hunter' }] }, new Map())
  assert.equal(healed.at(-1).units[0].hp, 10)

  const defeated = squad()
  defeated[0].hp = 0
  const notRevived = playRound(defeated, { Brewer: [{ move: 'Salve', target: 'Hunter' }] }, new Map())
  assert.equal(notRevived.at(-1).units[0].hp, 0)
})

test('the boar rushes on a clear line and the deer flees melee before firing', () => {
  const units = squad()
  const charge = enemyPlans(units).Boar
  assert.equal(charge.via, hex('D5'))
  assert.equal(charge.to, hex('D4'))
  const solo = squad({ team: 'Hunter', foes: 'Deer' })
  solo[1].at = hex('D3')
  assert.equal(enemyPlans(solo).Deer.kind, 'Move')
  solo[1].at = hex('D5')
  assert.deepEqual(enemyPlans(solo).Deer, shoot('D2'))
})

test('supplies last across rounds, marks expire, and a new fight restocks', () => {
  const units = squad()
  const bomb = { move: 'Bomb', to: hex('D4') }
  const frames = playRound(units, {
    Hunter: [{ move: 'Mark', target: 'Boar' }],
    Brewer: [bomb, bomb],
  }, forecast(units))
  const last = frames.at(-1).units
  assert.equal(last[1].supplies.Bomb, 0)
  assert.equal(units[1].supplies.Bomb, 2)
  assert.equal(squad()[1].supplies.Bomb, 2)
  assert.throws(() => playRound(last, { Brewer: [bomb] }, forecast(last)), /supplies/)
  assert.equal(playRound(last, {}, forecast(last))[0].units[2].marked, false)
})

test('every arena matchup starts with visible opponents and distinct positions', () => {
  for (const team of ['Hunter', 'Brewer', 'Both']) {
    for (const foes of ['Boar', 'Deer', 'Both']) {
      const units = squad({ team, foes })
      assert.equal(new Set(units.map(u => u.at)).size, units.length)
      assert.equal(units.filter(u => u.hero).length, team === 'Both' ? 2 : 1)
      assert.equal(units.filter(u => !u.hero).length, foes === 'Both' ? 2 : 1)
      assert.ok(units.every(u => visible(units, u.at)))
    }
  }
})
