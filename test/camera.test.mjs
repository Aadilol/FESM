import test from 'node:test'
import assert from 'node:assert/strict'
import { flight, rotationHz, rotationStep } from '../src/camera.ts'
import { countryAt, flatRow, landAt, rad, unfoldingRow } from '../src/geography.ts'

const home = {yaw:0,pitch:0,zoom:1,projection:0}
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8)

test('idle rotation keeps its previous angular speed at twelve ticks per second', () => {
  assert.equal(rotationHz,12)
  near(rotationHz*rotationStep,0.018)
})
test('camera takes the shortest route and settles exactly even after a missed frame', () => {
  const start = {...home,yaw:179*rad}
  const path = flight(start,{...home,yaw:-179*rad})
  near(path.at(path.duration/2).yaw,Math.PI)
  near(path.at(2000).yaw,181*rad)
  assert.ok(path.duration < flight(home,start).duration)
  assert.equal(flight(home,home).duration,0)
})
test('distant close-ups pull back and an interrupted projection reverses from its current pose', () => {
  const path = flight({...home,zoom:5},{...home,yaw:Math.PI,zoom:5})
  near(path.at(path.duration/2).zoom,1)
  const unfold = flight(home,{...home,projection:1})
  assert.equal(unfold.duration,450)
  const middle = unfold.at(225)
  const reverse = flight(middle,home)
  assert.deepEqual(reverse.at(0),middle)
  assert.deepEqual(reverse.at(225),home)
})
test('unfolding preserves the center and matches both geographic projections at the endpoints', () => {
  for (const [lon,lat] of [[-51,-10],[78,22],[135,-24],[-101,40],[15,64]]) {
    const yaw = -lon*rad, pitch = lat*rad
    for (let i=0;i<=10;i++) assert.equal(unfoldingRow(0,pitch,i/10).sample(0,yaw),landAt(-yaw,pitch))
    for (const v of [-0.25,-0.06,0.1,0.35]) {
      const row = flatRow(v,pitch)
      for (const u of [-0.45,-0.1,0.25]) {
        assert.equal(unfoldingRow(v,pitch,0).sample(u,yaw),countryAt(u,v,Math.sqrt(1-u*u-v*v),yaw,pitch))
        if (row) assert.equal(unfoldingRow(v,pitch,1).sample(u,yaw),landAt(u*Math.PI/row.width-yaw,row.lat))
      }
    }
  }
})
