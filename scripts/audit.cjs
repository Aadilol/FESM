// Local-only integration checks. See AUDIT.md for the isolated test dependencies.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const url = 'http://127.0.0.1:8081/'

async function run(browser) {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  // Exercise text-only fallbacks without contacting image hosts or sharing anything.
  await page.route(/^https:/, route => route.abort())
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
    if (location.hash === '#blocked') {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage denied', 'SecurityError') }
      })
    }
  })
  const button = name => page.getByRole('button', { name, exact: true }).first()
  const activeView = name => page.waitForFunction(view =>
    document.querySelector('nav [aria-current]')?.textContent === view &&
    !document.documentElement.dataset.motion, name)
  const press = key => page.keyboard.press(key)
  await page.goto(url + '#blocked')
  await button('Settings').click()
  const motion = page.getByRole('switch',{name:'Globe motion'})
  assert.equal(await motion.getAttribute('aria-checked'),'true')
  await motion.click()
  assert.equal(await motion.getAttribute('aria-checked'),'false')
  await motion.click()
  await button('Dark').click()
  await press('Escape')
  assert.equal(await page.locator('main').getAttribute('data-dark'), 'true')

  await page.route('**/api/**', route => route.fulfill({ status: 503, body: '{}' }))
  await page.goto(url)
  await page.getByRole('alert').waitFor()
  await press('2')
  await activeView('Briefing')
  await press('Space')
  assert.match(await page.locator('.state').innerText(), /offline/i)
  assert.doesNotMatch(await page.locator('body').innerText(), /preparing your briefing/i)
  await page.unroute('**/api/**')
  await button('Retry').click()
  await page.locator('.daily-head').waitFor()
  for (const [width, height] of [[320,568], [390,844], [667,375], [768,1024], [1366,768]]) {
    await page.setViewportSize({ width, height })
    for (const [index, view] of ['Globe','Briefing','Topics','Emerging'].entries()) {
      await press(String(index + 1))
      await activeView(view)
      await page.locator('#view-content').waitFor()
      assert.equal(await page.locator('nav [aria-current]').textContent(), view)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
  }
  assert.equal(await page.locator('html[data-motion]').count(), 0)
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await button('Briefing').click()
  await activeView('Briefing')
  await button('Internet conversations →').click()
  await page.locator('.brief-list').waitFor()
  await activeView('Briefing')
  await button('← Daily briefing').click()
  await page.locator('.daily-head:visible').waitFor()
  await activeView('Briefing')
  for (const key of ['1','3','2','4']) await press(key)
  await activeView('Emerging')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.locator('.emerging-list li button').first().click()
  await page.locator('.emerging-detail').waitFor()
  await press('Escape')
  await page.locator('.emerging-detail').waitFor({ state:'hidden' })
  await press('2')
  await button('Internet conversations →').click()
  const rows = page.locator('.brief-list button[aria-pressed]')
  await rows.first().waitFor()
  const before = await rows.allTextContents()
  assert.ok(before.length <= 10)
  await rows.last().click()
  assert.deepEqual(await rows.allTextContents(),before)
  assert.equal(await rows.last().getAttribute('aria-pressed'),'true')
  await button('← Daily briefing').click()
  assert.equal(await page.locator('.visit-trigger:visible').count(),0)
  assert.equal(await page.locator('.ranges').count(), 0)
  await press('1')
  await activeView('Globe')
  await button('6h').click()
  await button('Expand Time Machine').click()
  await button('Replay options').click()
  await page.getByLabel('Replay depth').selectOption('168')
  await press('Escape')
  await page.locator('.time-machine .play:enabled').waitFor()
  assert.equal(await button('6h').getAttribute('aria-pressed'), 'true')
  await button('1h').click()
  assert.equal(await page.getByLabel('Replay depth').inputValue(), '168')
  await press('2')
  await page.locator('.edition-options summary').click()
  await page.locator('#daily-archive').selectOption({index:2})
  await button('Story details').click()
  const dialog = page.locator('dialog.story-detail')
  await dialog.waitFor()
  assert.doesNotMatch(await dialog.innerText(),/trace origin|spread|share story/i)
  if (await dialog.getByRole('button',{name:'Timeline',exact:true}).isVisible()) {
    await dialog.getByRole('button',{name:'Timeline',exact:true}).click()
    await dialog.locator('section[aria-label="Timeline"]').waitFor()
  }
  assert.deepEqual(failures, [])
  console.log('Storage denial, outage recovery, 20 viewport/view checks, transitions, Escape, conversation order and story details passed')
}

chromium.launch({channel:'chrome'}).then(async browser => {
  try { await run(browser) } finally { await browser.close() }
}).catch(error => { console.error(error); process.exitCode = 1 })
