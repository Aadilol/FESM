import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCloud, matchCards, nearestAngle, project } from '../src/geometry.ts'
import { topics } from '../src/topics.ts'

test('flying to any topic puts its marker at the center, facing the viewer', () => {
  topics.forEach(({ lon, lat }, i) => {
    const yaw = nearestAngle(5 * Math.PI, -lon)
    assert.ok(Math.abs(yaw - 5 * Math.PI) <= Math.PI)
    const { x, y, z } = project(yaw, lat)[i]
    assert.ok(Math.hypot(x, y) < 1e-9 && z > 0.99999)
  })
})

test('every camera orientation has four different front-facing card anchors', () => {
  let previous = []
  for (let i = 0; i < 120; i++) {
    for (const pitch of [-1.46, -0.82, 0, 0.82, 1.46]) {
      const points = project((i * Math.PI) / 60, pitch)
      for (const zoom of [0.65, 1, 1.5, 2.25]) {
        previous = matchCards(points, previous, zoom)
        assert.equal(new Set(previous).size, 4)
        for (const id of previous) assert.ok(points[id]?.z >= 0.13)
      }
    }
  }
})

test('the opening cards match the four primary clusters', () => {
  assert.deepEqual(matchCards(project(0, 0), []), [0, 1, 2, 3])
})

test('every pixel belongs to a known topic and every topic has pixels', () => {
  const cloud = makeCloud()
  const groups = new Set()
  for (let i = 0; i < cloud.length; i += 8) {
    const length = Math.hypot(cloud[i], cloud[i + 1], cloud[i + 2])
    assert.ok(Math.abs(length - 1) < 1e-6)
    groups.add(cloud[i + 6])
  }
  assert.deepEqual(groups, new Set(topics.keys()))
})

test('empty clusters cannot be attached to a real post card', () => {
  const intensity = topics.map((_, i) => (i === 2 ? 1 : 0))
  const result = matchCards(project(0, 0), [], 1, intensity)
  assert.deepEqual(
    result.filter((i) => i !== -1),
    [2],
  )
})
