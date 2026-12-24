import assert from 'node:assert/strict'
import test from 'node:test'
import { globeCoverage, countryAt, countries, rad } from '../src/geography.ts'
import { rotationSpeed, rotationHz } from '../src/camera.ts'

test('globe samples keep country identity at the center across longitude wraps', () => {
  for (const turn of [-2,0,2]) {
    const area = globeCoverage(32,-10*rad,51*rad+turn*Math.PI)(0,0)
    assert.equal(countries[area].code,'BR')
  }
})

test('majority sampling keeps hard edges with fewer coast flips than point sampling', t => {
  const half = 30
  let previous, singles = 0, sampled = 0
  for (let frame=0;frame<24;frame++) {
    const yaw = -.3 + rotationSpeed * frame / rotationHz
    const area = globeCoverage(half,.35,yaw)
    const cells = []
    for (let i=-half;i<half;i++) for (let j=-half;j<half;j++) {
      const x=(i+.5)/half, y=(j+.5)/half, z=1-x*x-y*y
      if(z<=0) continue
      const point = Number(!!countryAt(x,y,Math.sqrt(z),yaw,.35))
      const fraction = Number(!!area(i,j))
      if (previous) {
        const last=previous[cells.length]
        singles += (point-last.point)**2
        sampled += (fraction-last.fraction)**2
      }
      cells.push({point,fraction})
    }
    previous = cells
  }
  t.diagnostic('Sum of squared land coverage changes: '+singles+' (single) vs '+sampled.toFixed(2)+' (sampled)')
  assert.ok(sampled < singles)
})
