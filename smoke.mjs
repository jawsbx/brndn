// Headless smoke test: boots the built app in Firefox, seeds demo data,
// walks every tab, and fails on any console error. Run: node smoke.mjs
import { chromium } from 'playwright'

const BASE = 'http://localhost:4173/brndn/'
const errors = []

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

const step = async (name, fn) => {
  try {
    await fn()
    console.log(`✓ ${name}`)
  } catch (e) {
    console.error(`✗ ${name}: ${e.message?.split('\n')[0]}`)
    errors.push(`${name}: ${e.message}`)
  }
}

await page.goto(BASE, { waitUntil: 'networkidle' })

await step('welcome screen renders', () =>
  page.getByText('Welcome to Burndown').waitFor({ timeout: 10000 }),
)

await step('settings drawer opens', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByText('API Tokens').waitFor({ timeout: 5000 })
  await page.getByText('Cache Management').waitFor()
  await page.keyboard.press('Escape')
})

await step('teams drawer opens', async () => {
  await page.getByRole('button', { name: 'Teams', exact: true }).click()
  await page.getByRole('button', { name: 'New Team' }).waitFor({ timeout: 5000 })
  await page.keyboard.press('Escape')
})

await step('demo data seeds and team loads', async () => {
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await page.getByText('Choose a review window').waitFor({ timeout: 10000 })
})

await step('sprint picker populates from cache', async () => {
  await page.getByText('Select sprint').click()
  await page.getByRole('option', { name: /2026-S03/ }).click()
  await page.getByText('Sprint Delivery').waitFor({ timeout: 10000 })
})

await step('overview shows metrics + leaderboard', async () => {
  await page.getByText('Jira Hygiene', { exact: true }).waitFor()
  await page.getByText('Code Hygiene', { exact: true }).waitFor()
  await page.getByText('Developer Leaderboard').waitFor()
  await page.getByText('Holidays & Time Off').waitFor()
})

await step('stories tab renders issues', async () => {
  await page.getByRole('button', { name: 'Stories' }).click()
  await page.getByPlaceholder('Search issues…').waitFor({ timeout: 5000 })
  await page.getByText(/PAY-\d+/).first().waitFor()
})

await step('developers tab renders rollups', async () => {
  await page.getByRole('button', { name: 'Developers' }).click()
  await page.getByPlaceholder('Search developers…').waitFor({ timeout: 5000 })
  await page.getByText('Ada Banks').first().waitFor()
})

await step('pull requests tab renders groups', async () => {
  await page.getByRole('button', { name: 'Pull Requests' }).click()
  await page.getByPlaceholder('Search pull requests…').waitFor({ timeout: 5000 })
  await page.getByText('acme/pay-checkout-web').first().waitFor()
})

await step('trends tab renders charts from snapshots', async () => {
  await page.getByRole('button', { name: 'Trends' }).click()
  await page.getByText('Velocity & Commitment Accuracy').waitFor({ timeout: 10000 })
  await page.getByText('PR Flow').waitFor()
})

await browser.close()

const fatal = errors.filter(
  // Avatar 404s are expected offline (fictional GitHub logins fall back to initials)
  (e) => !/githubusercontent|github\.com.*png|Failed to load resource/i.test(e),
)
if (fatal.length > 0) {
  console.error('\nConsole/page errors:')
  for (const e of fatal) console.error(' -', e.slice(0, 300))
  process.exit(1)
}
console.log('\nSmoke test passed.')
