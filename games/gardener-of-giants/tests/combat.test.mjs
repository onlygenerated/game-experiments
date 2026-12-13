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
  const result = resolve(units, { Hunter: move('D3'), Wolf: move('D3'), Brewer: move('D2') })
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
  units[2].at = hex('D4')
  const orders = enemyPlans(units)
  assert.deepEqual(orders.Wolf, shoot('D2'))
  assert.equal(resolve(units, orders).units[0].hp, 8)
  const dodge = resolve(units, { ...orders, Hunter: move('D3'), Brewer: shoot('D3') })
  assert.equal(dodge.units[0].hp, 10)
})

test('shots hit after movement and lethal shots are simultaneous', () => {
  const units = squad()
  const result = resolve(units, { ...enemyPlans(units), Hunter: shoot('D5') })
  assert.equal(result.units[2].hp, 8)
  const [hero, , foe] = units
  foe.at = hex('D4')
  hero.hp = foe.hp = 2
  assert.equal(resolve([hero, foe], { Hunter: shoot('D4'), Wolf: shoot('D2') }).outcome, 'Draw')
})

test('each hero has an independent 60-tick budget and the clock resolves action starts', () => {
  const units = squad()
  const lane = [
    { move: 'Step', to: hex('D3') },
    { move: 'Dash', to: hex('D5') },
    { move: 'Quick', target: 'Wolf' },
  ]
  assert.equal(used(lane), 60)
  assert.equal(position(units[0], lane, 14), hex('D3'))
  assert.equal(position(units[0], lane, 15), hex('D5'))
  assert.deepEqual(destinations(units, { Hunter: lane }, units[0], 'Step'), [])
  const lanes = { Hunter: lane, Brewer: [{ move: 'Step', to: hex('D2') }] }
  const frames = playRound(units, lanes, new Map())
  assert.deepEqual(frames.map(f => f.tick), [0, 15, 40])
  assert.equal(frames[0].units[1].at, hex('D2'))
  assert.equal(frames[2].units[2].hp, 8)
  assert.throws(() => playRound(units, { Hunter: [...lane, lane[2]] }, forecast(units)), /budget/)
})

test('a dash stops one short of a clash and cannot pass through cover', () => {
  const units = squad()
  units[2].at = hex('D5')
  const frames = playRound(units, { Hunter: [{ move: 'Dash', to: hex('D4') }] },
    new Map([[0, { Wolf: move('D4') }]]))
  assert.equal(frames[0].units[0].at, hex('D3'))
  assert.equal(frames[0].units[2].at, hex('D5'))
  units[0].at = hex('D3')
  assert.ok(!destinations(units, {}, units[0], 'Dash').includes(hex('B3')))
})

test('shots lock at their own start and defeated units lose later actions', () => {
  const units = squad()
  units[2].at = hex('D4')
  units[2].hp = 5
  const lane = [{ move: 'Aimed', target: 'Wolf' }, { move: 'Quick', target: 'Wolf' }]
  const frames = playRound(units, { Hunter: lane }, new Map([[20, { Wolf: shoot('D2') }]]))
  assert.equal(frames[0].units[2].hp, 0)
  assert.equal(frames[1].units[0].hp, 10)
  assert.equal(frames[2].units[3].hp, 10)
})
