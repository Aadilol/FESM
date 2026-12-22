import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tree } from '../src/treemap.ts'

test('small treemap regions keep 40px targets and a cell gutter even with a dominant topic', () => {
  for (const [w, h, c] of [
    [57, 82, 6],
    [45, 32, 6],
    [95, 48, 8],
    [152, 66, 8],
  ]) {
    const items = Array.from({ length: 20 }, (_, id) => ({ id, count: id ? 21 - id : 4900 }))
    const tiles = tree(items, 0, 0, w, h, Math.ceil(40 / c) + 1)
    assert.equal(tiles.length, items.length)
    for (const a of tiles) {
      assert.ok((a.w - 1) * c >= 40 && (a.h - 1) * c >= 40)
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h)
      for (const b of tiles)
        if (a !== b)
          assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)
    }
  }
})
