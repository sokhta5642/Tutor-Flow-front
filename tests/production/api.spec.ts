import { test, expect } from '@playwright/test'
import { preview, type PreviewServer } from 'vite'
import { account, seed } from '../../src/mocks/seed'
import { dayKey, shift } from '../../src/shared/domain'
import { change } from '../../src/mocks/service'
let server: PreviewServer
test.beforeAll(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 8445, strictPort: true } })
})
test.afterAll(async () => {
  await server?.close()
})
test('production uses HTTP, handles network failures and retries without MSW', async ({ page }) => {
  await page.route('**/api/v1/session', (route) => route.fulfill({ json: account }))
  let attempts = 0
  await page.route('**/api/v1/workspaces/main', (route) =>
    ++attempts === 1 ? route.abort() : route.fulfill({ json: seed('main') }),
  )
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Не удалось связаться')
  await page.getByText('Повторить').click()
  await expect(page.getByText('Здравствуйте, Анна')).toBeVisible()
  expect(
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
  ).toBe(0)
  expect(attempts).toBe(2)
})

test('сбой завершения не стирает итоги и задание, повтор создаёт одну запись', async ({ page }) => {
  const db = seed('main')
  const initialCount = db.homework.length
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/v1/session', (route) => route.fulfill({ json: account }))
  await page.route('**/api/v1/workspaces/main', (route) => route.fulfill({ json: db }))
  let attempts = 0
  await page.route('**/api/v1/workspaces/main/lessons/3/finish', (route) => {
    if (++attempts === 1) return route.abort()
    return route.fulfill({ json: change(db, 'POST', 'finish', 3, route.request().postDataJSON()) })
  })
  await page.goto('/#/w/main/lessons/3')
  await page.getByLabel('Что получилось').fill('Верное решение')
  const assignment = page.locator('summary').filter({ hasText: 'Домашнее задание' })
  await assignment.click()
  await page.getByLabel('Название').fill('Разбор задачи')
  async function finish() {
    await page.getByRole('button', { name: 'Завершить урок' }).click()
    await page.getByRole('button', { name: 'Подтвердить завершение' }).click()
  }
  await finish()
  await expect(page.getByRole('alert')).toContainText('Не удалось связаться')
  await expect(page.getByRole('alert')).toBeInViewport()
  expect(db.homework).toHaveLength(initialCount)
  await page.reload()
  await expect(page.getByLabel('Что получилось')).toHaveValue('Верное решение')
  await assignment.click()
  await expect(page.getByLabel('Название')).toHaveValue('Разбор задачи')
  await finish()
  await expect(page).toHaveURL(/students\/3$/)
  expect(attempts).toBe(2)
  expect(db.homework).toHaveLength(initialCount + 1)
})

test('100 учеников, 1000 уроков и 200 материалов, сохранение страницы при возврате', async ({
  page,
}) => {
  const db = seed('main')
  db.students = Array.from({ length: 100 }, (_, i) => ({ ...db.students[i % 5], id: i + 1 }))
  db.lessons = Array.from({ length: 1000 }, (_, i) => ({
    ...db.lessons[4],
    id: i + 1,
    studentId: (i % 100) + 1,
    date: shift(dayKey(), -i),
    topic: 'Тема ' + i,
  }))
  db.materials = Array.from({ length: 200 }, (_, i) => ({
    ...db.materials[i % 4],
    id: i + 1,
    title: 'Материал ' + i,
  }))
  await page.route('**/api/v1/session', (route) => route.fulfill({ json: account }))
  await page.route('**/api/v1/workspaces/main', (route) => route.fulfill({ json: db }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/w/main/lessons')
  const rows = page.locator('.lesson-list > button')
  await expect(rows).toHaveCount(10)
  await page.getByRole('button', { name: 'Далее', exact: true }).click()
  await expect(rows.first()).toContainText('Тема 10')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('2 / 100', { exact: true })).toBeVisible()
  await rows.first().click()
  await expect(page).toHaveURL(/lessons\/11$/)
  await page.goBack()
  await expect(rows.first()).toContainText('Тема 10')
  await page.goto('/#/w/main/materials')
  await expect(page.locator('.material-card')).toHaveCount(12)
  await expect(page.getByText('1 / 17', { exact: true })).toBeVisible()
  await page.goto('/#/w/main/analytics')
  await expect(page.locator('.metric').first()).toContainText('28')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.setViewportSize({ width: 1024, height: 320 })
  await page.keyboard.press('Meta+k')
  const search = page.getByLabel('Поиск ученика или урока')
  await expect(search).toBeFocused()
  await search.fill('ТЕМА 9')
  const matches = page.locator('header').getByRole('option', { name: /Тема \d+ / })
  await expect(matches).toHaveCount(6)
  await matches.last().scrollIntoViewIfNeeded()
  await expect(matches.last()).toBeInViewport()
  await page.getByRole('button', { name: /Все результаты/ }).click()
  await expect(matches).toHaveCount(111)
  await search.fill('Тема 999')
  await expect(matches).toHaveCount(1)
  await search.press('Enter')
  await expect(page).toHaveURL(/lessons\/1000$/)
})
