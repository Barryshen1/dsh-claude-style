/** Check the Codex exports and edit real schemes in the offline DSH palette manager (D92, D97). */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { ROOT } from '../shared/ts-module.mjs'
import { loadTokens } from '../build/theme-tokens.mjs'

const cards = loadTokens(path.join(ROOT, 'packages/client/src')).palette.cards
const skill = path.join(ROOT, 'lib/codex/plugins/codex-style/skills/codex-style')
const command = path.join(skill, 'scripts/dsh.cjs')
const published = readFileSync(path.join(ROOT, 'lib/codex/THEMES.md'), 'utf8').split('\n')
const url = pathToFileURL(path.join(skill, 'assets/DSH-Claude-Style.html'))
const run = (...args) => execFileSync(process.execPath, [command, ...args], { encoding: 'utf8' }).trim()
const parse = text => {
  assert.ok(text.startsWith('codex-theme-v1:'))
  return JSON.parse(text.slice('codex-theme-v1:'.length))
}
assert.deepEqual(run('--list').split('\n'), cards.map(card => card.id))
for (const args of [['forest', 'system'], ['unknown', 'dark'], ['claude', 'light', '--accent', 'red']]) {
  const result = spawnSync(process.execPath, [command, ...args])
  assert.equal(result.status, 1)
  assert.equal(result.stdout.length, 0)
}
const custom = parse(run('forest', 'dark', '--typeface', 'host', '--glass', '--accent', '#114477'))
assert.equal(custom.theme.accent, '#114477')
assert.equal(custom.theme.opaqueWindows, false)
assert.equal(custom.theme.fonts.content, null)

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 890 }, offline: true, locale: 'en-US' })
  const problems = []
  page.on('pageerror', error => problems.push(error.message))
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()) })
  page.on('request', request => { if (/^https?:/.test(request.url())) problems.push(request.url()) })
  page.setDefaultTimeout(20000)
  const button = name => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  const download = async control => {
    const [item] = await Promise.all([page.waitForEvent('download'), control.click()])
    return readFileSync(await item.path(), 'utf8').trim()
  }
  const getTheme = mode => download(page.locator('.variant').nth(mode === 'light' ? 0 : 1).getByRole('button', { name: 'Download' }))
  await page.goto(url.href)
  for (const card of cards) {
    const choice = page.locator('.dsh-claude-palette-card[data-brand="' + card.id + '"], .dsh-claude-palette-card[data-scheme="' + card.id + '"]')
    await choice.locator('.dsh-claude-palette-card-name').click()
    assert.equal(await choice.getAttribute('aria-pressed'), 'true')
    for (const mode of ['light', 'dark']) {
      console.log('Checking', card.id, mode)
      const text = await getTheme(mode)
      assert.equal(text, run(card.id, mode))
      assert.ok(published.includes(text))
      const { theme, variant } = parse(text)
      assert.equal(variant, mode)
      assert.equal(theme.accent, card.accent)
      assert.equal(theme.surface, card.canvas[mode])
      assert.equal(theme.ink, card.text[mode])
      assert.equal(theme.semanticColors.skill, card.link[mode])
    }
  }
  await button('Dark').click()
  await page.locator('body[data-ds-dark-theme]').waitFor()
  await page.locator('[data-brand="claude"] .dsh-claude-palette-swatch').first().click()
  assert.equal(await dialog.getByLabel('Accent', { exact: true }).inputValue(), cards[0].accent)
  await button('Duplicate').click()
  const name = dialog.locator('input.dsh-claude-scheme-name')
  await name.fill('Archive')
  await dialog.getByLabel('Accent', { exact: true }).fill('#824fd3')
  await dialog.getByLabel('Text Dark', { exact: true }).fill('#ebebeb')
  await button('Close').click()
  await dialog.waitFor({ state: 'hidden' })
  await page.reload()
  const stored = JSON.parse(await download(button('Save JSON')))
  assert.equal(stored.name, 'Archive')
  assert.equal(stored.accent, '#824fd3')
  const output = parse(await getTheme('dark'))
  assert.equal(output.theme.ink, '#ebebeb')
  assert.equal(output.theme.accent, stored.accent)
  assert.equal(parse(await getTheme('light')).theme.ink, cards[0].text.light)
  const fromFile = execFileSync(process.execPath, [command, '--scheme', '-', 'dark'], { input: JSON.stringify(stored), encoding: 'utf8' })
  assert.deepEqual(parse(fromFile), output)
  await button('Import scheme').click()
  await dialog.locator('textarea').fill('{}')
  await button('Import as copy').click()
  await dialog.getByRole('alert').waitFor()
  await dialog.locator('textarea').fill(JSON.stringify({ ...stored, name: 'Import' }))
  await button('Import as copy').click()
  assert.equal(JSON.parse(await download(button('Save JSON'))).name, 'Import')
  await button('Manage').click()
  await button('Delete').click()
  await button('Confirm delete').click()
  await dialog.locator('[data-scheme="claude"]').click()
  await dialog.getByLabel('Accent', { exact: true }).fill('#215694')
  await button('Restore default').click()
  assert.equal(await dialog.getByLabel('Accent', { exact: true }).inputValue(), cards[0].accent)
  await button('Close').click()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.preferences').getByRole('button', { name: 'DeepSeek' }).click()
  assert.equal(parse(await getTheme('light')).theme.accent, cards[1].accent)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url.href + '?lang=zh')
  await button('管理').click()
  await dialog.getByLabel('强调色', { exact: true }).waitFor()
  const pane = dialog.locator('.dsh-claude-scheme-editor')
  assert.equal(await pane.evaluate(el => el.scrollWidth <= el.clientWidth), true)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  assert.deepEqual(problems, [])
  console.log('Verified desktop strings, scheme records, editing, persistence, reset, import, deletion and both locales.')
} finally {
  await browser.close()
}
