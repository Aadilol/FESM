import { countryAt } from '../src/geography.ts'
import sharp from 'sharp'
import fs from 'node:fs'

const letters = JSON.parse(fs.readFileSync('src/Atlas.tsx', 'utf8')
  .match(/const glyphs = (\[[^\]]+\])/)[1].replaceAll("'", '"').replace(/,\s*\]/, ']'))
let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#e9f0ee"/>'
for (let x = 0; x < 1200; x += 16) svg += '<path stroke="#d3dedb" d="M'+x+' 0v630"/>'
for (let y = 0; y < 630; y += 16) svg += '<path stroke="#d3dedb" d="M0 '+y+'h1200"/>'
function square(x, y, size, fill) {
  svg += '<rect x="'+x+'" y="'+y+'" width="'+size+'" height="'+size+'" fill="'+fill+'"/>'
}
letters.forEach((letter, i) => letter.split('/').forEach((row, y) => {
  for (const [x, bit] of [...row].entries())
    if (bit === '1') square(80 + (6*i+x)*20, 192 + 20*y, 20, '#0c1822')
}))
for (let i = -34; i <= 34; i++) for (let j = -34; j <= 34; j++) {
  const x = i/34, y = j/34, z = 1-x*x-y*y
  if (z < 0) continue
  const id = countryAt(x, y, Math.sqrt(z), -.36, .34)
  square(864+i*8, 312+j*8, 8, id ? ['#1d5cff','#4f8bff','#1d5cff','#9fc3ff'][id%4] : '#d6e6ff')
}
for (const [x,y] of [[808,192],[896,304],[984,232],[664,352]]) square(x,y,16,'#ff9a1f')
svg += '<g font-family="Arial" fill="#0c1822"><text x="80" y="400" font-size="40" font-weight="bold">Four eyes see more.</text></g></svg>'
await sharp(Buffer.from(svg)).png().toFile('public/preview.png')
