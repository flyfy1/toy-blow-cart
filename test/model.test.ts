// node --test test/  (Node 23+ strips the types). Spec section 3's table, row by row, through the real contact
// model at 60 steps a second: the dust generator, the breath of 1.4 s with its 0.25 s fall, sweeps and holds.
// Several rows sit close to the 0.22 threshold, so b must be exact.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BREATH, Contacts, type Dust, type Out, breathe, hold, sweep } from '../src/model.ts'

type Row = { name: string; cart: Dust; run: (c: Contacts) => void; b: number; out: Out; dirty?: number[] }

const sweeps = (n: number) => (c: Contacts) => {
  for (let k = 0; k < n; k++) breathe(c, sweep(k))
}

const ROWS: Row[] = [
  { name: 'light, none', cart: 'light', run: () => {}, b: 30, out: 'blank' },
  { name: 'light, one hold at the centre', cart: 'light', run: (c) => breathe(c, hold(14.5)), b: 20, out: 'blank' },
  { name: 'light, one sweep', cart: 'light', run: sweeps(1), b: 11, out: 'garbled' },
  { name: 'light, two sweeps', cart: 'light', run: sweeps(2), b: 0, out: 'clean' },
  { name: 'light, hold left then right', cart: 'light', run: (c) => (breathe(c, hold(7)), breathe(c, hold(22))), b: 8, out: 'garbled' },
  { name: 'medium, one sweep', cart: 'medium', run: sweeps(1), b: 29, out: 'blank' },
  { name: 'medium, two sweeps', cart: 'medium', run: sweeps(2), b: 0, out: 'clean' },
  { name: 'heavy, one sweep', cart: 'heavy', run: sweeps(1), b: 30, out: 'blank' },
  { name: 'heavy, two sweeps', cart: 'heavy', run: sweeps(2), b: 3, out: 'light' },
  { name: 'heavy, three sweeps', cart: 'heavy', run: sweeps(3), b: 0, out: 'clean' },
  { name: 'hair, two sweeps', cart: 'hair', run: sweeps(2), b: 3, out: 'light', dirty: [11, 12, 13] },
  { name: 'hair, three sweeps', cart: 'hair', run: sweeps(3), b: 3, out: 'light', dirty: [11, 12, 13] },
  { name: 'hair, two sweeps and a hold on 12', cart: 'hair', run: (c) => (sweeps(2)(c), breathe(c, hold(12))), b: 0, out: 'clean' },
]

for (const r of ROWS) {
  test(r.name, () => {
    const c = Contacts.of(r.cart)
    r.run(c)
    assert.equal(c.count(), r.b)
    assert.equal(c.result(true), r.out)
    if (r.dirty) assert.deepEqual([...c.d].flatMap((d, i) => (d > 0.22 ? [i] : [])), r.dirty)
  })
}

test('heavy: three breaths stay just under wet, a fourth makes it wet', () => {
  const c = Contacts.of('heavy')
  sweeps(3)(c)
  assert.ok(Math.abs(c.m - 0.42) < 1e-6, `m ${c.m}`)
  assert.equal(c.result(true), 'clean')
  breathe(c, sweep(3))
  assert.equal(c.result(true), 'wet')
})

test('loose is loose whatever the dust', () => {
  const c = Contacts.of('light')
  sweeps(2)(c)
  assert.equal(c.result(false), 'loose')
})

test('a breath is 1.4 s', () => assert.equal(BREATH, 1.4))
