import {test} from 'node:test'
import assert from 'node:assert/strict'
import {countries, flatPoint, flatRow, landAt, rad} from '../src/geography.ts'
import {areas, continentByCode, localPerspective, localPublishers, regional} from '../src/regions.ts'
import {feeds} from '../server/regional.ts'
import {publisherCountry} from '../server/editions.ts'
import {paint,layout} from '../src/raster.ts'

test('geographic canvas hit tests follow the projection and borders strengthen with zoom',()=>{
  const original = globalThis.getComputedStyle
  globalThis.getComputedStyle=()=>({getPropertyValue:key=>key})
  try {
    const country = countries.findIndex(c=>c.code==='BR')
    const el = {querySelector:()=>({getBoundingClientRect:()=>({width:0,bottom:600,top:600,height:20})})}
    for(const flat of [false,true]) for(const zoom of [1,4]) {
      const l = {...layout(1000,680,zoom,false),flat}
      const edges = new Set()
      const batch = {resize(){},flush(){},rect(x,y,w,h,color,opacity){
        if(color==='--ink') edges.add(opacity)
      }}
      const hit = paint(batch,el,l,[],51*rad,-10*rad,-1,0,[],0,false,false,false,0,undefined,new Map([[country,[{}]]]))
      assert.equal(hit(l.cx,l.cy),country)
      assert.ok(edges.has(zoom===1 ? .12 : .58))
    }
  } finally {
    if (original) globalThis.getComputedStyle=original
    else delete globalThis.getComputedStyle
  }
})

test('flat pins and country raster agree after moving the camera across the date line',()=>{
  for(const [lon,lat,code] of [[-51,-10,'BR'],[78,22,'IN'],[135,-24,'AU'],[-101,40,'US']]) {
    const yaw=179*rad, pitch=32*rad
    const {x,y}=flatPoint(lon,lat,yaw,pitch)
    assert.ok(Math.abs(x)<=1)
    const row=flatRow(y,pitch)
    assert.equal(countries[landAt(x*Math.PI/row.width-yaw,row.lat)].code,code)
  }
  assert.ok(Math.abs(flatPoint(-179,0,-179*rad,0).x-2/180)<1e-10)
})
test('Equal Earth map preserves relative area and bounds the poles',()=>{
  const ratio = lat=>{
    const dx=flatPoint(.001,lat,0,0).x
    const dy=flatPoint(0,lat-.001,0,0).y-flatPoint(0,lat+.001,0,0).y
    return dx*dy/Math.cos(lat*rad)
  }
  for (const lat of [30,60,85]) assert.ok(Math.abs(ratio(lat)/ratio(0)-1)<1e-6)
  assert.ok(flatPoint(180,90,0,0).x<.7)
  assert.equal(flatRow(.6,0),undefined)
})
test('regions share a single country assignment and filter geographic reports',()=>{
  const codes=areas.filter(a=>a.parent).flatMap(a=>a.codes)
  assert.equal(new Set(codes).size,codes.length)
  assert.equal(continentByCode.get('TT'),'Americas')
  const caribbean=areas.find(a=>a.name==='Caribbean')
  const id=code=>countries.findIndex(c=>c.code===code)
  const input=new Map([[id('TT'),[1]],[id('US'),[2]],[0,[3]]])
  assert.deepEqual([...regional(input,caribbean).keys()],[id('TT')])
  assert.equal(regional(input),input)
  assert.equal(input.size,3)
})
test('publisher gaps use distinct configured outlets despite multiple feeds and downtime',()=>{
  const sources = Object.keys(feeds).map(name=>({name,country:publisherCountry(name),error:'offline'}))
  const results=localPublishers(sources)
  assert.ok(results.get('GB').has('BBC'))
  assert.ok(!results.get('GB').has('BBC Africa'))
  assert.ok(!results.has(undefined))
  assert.ok(results.get('IN').has('The Hindu'))
})
test('local perspective promotes domestic leads without dropping evidence or rearranging the original list',()=>{
  const wire={publisherCountry:'GB',published:8}, earlier={publisherCountry:'IN',published:1}
  const local={publisherCountry:'IN',published:3}
  const a={lead:wire,reports:[wire]}, b={lead:wire,reports:[wire,earlier,local]}
  const output=localPerspective([a,b],'IN')
  assert.equal(output[0].lead,local)
  assert.equal(output[0].reports.length,3)
  assert.equal(output[1].lead,wire)
  assert.equal(b.lead,wire)
  assert.equal(b.reports[0],wire)
})
