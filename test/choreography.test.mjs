import test from 'node:test'
import assert from 'node:assert/strict'
import {nextDeck,panelSpace,readingTime,swapInterval} from '../src/choreography.ts'

const stories = letters => [...letters].map(url=>({post:{url,title:'Story '+url}}))
const keys = cards => cards.map(c=>c.post.url).join('')

test('semantic decks replace one story at a time and keep retained stories in place',()=>{
  let deck = stories('abcdef')
  const wanted = stories('fhijak')
  const since = new Map()
  for (let i=0;i<4;i++) {
    const {cards} = nextDeck(deck,wanted,since)
    assert.equal(cards.filter((c,j)=>c.post.url!==deck[j].post.url).length,1)
    assert.equal(new Set(keys(cards)).size,6)
    assert.equal(cards[0].post.url,'a')
    assert.equal(cards[5].post.url,'f')
    deck = cards
  }
  assert.equal(nextDeck(deck,wanted,since),undefined)
})
test('rank changes respect reading time and give the oldest story priority',()=>{
  const plan=nextDeck(stories('ab'),stories('cd'),new Map([['a',5000],['b',2000]]))
  assert.equal(keys(plan.cards),'ad')
  assert.equal(plan.earliest,2000+readingTime)
  assert.ok(swapInterval>=1000)
})
test('near-duplicate headlines never appear together between swaps',()=>{
  const before=stories('ab'), after=stories('cd')
  before[1].post.title=after[0].post.title='Astronomers discover planets around nearby stars'
  assert.equal(keys(nextDeck(before,after,new Map()).cards),'db')
})
test('panel edges interpolate independently and leave equal margins when folded',()=>{
  const start=panelSpace(1366,0,0), mid=panelSpace(1366,.5,0), end=panelSpace(1366,1,1)
  assert.equal(mid.left,(start.left+end.left)/2)
  assert.equal(mid.right,start.right)
  assert.equal(end.left,end.right)
  assert.equal(end.both,1)
})
