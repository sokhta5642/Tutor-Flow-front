// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import Pager from '../../src/ui/Pager.vue'
import Heading from '../../src/ui/Heading.vue'
import Dialog from '../../src/ui/Dialog.vue'
test('переходы по страницам и границы', async () => {
  const wrap = mount(Pager, { props: { count: 11, size: 10, modelValue: 1 } })
  const [prev, next] = wrap.findAll('button')
  expect(prev.element.disabled).toBe(true)
  await next.trigger('click')
  expect(wrap.emitted('update:modelValue')).toEqual([[2]])
  await wrap.setProps({ modelValue: 2 })
  expect(next.element.disabled).toBe(true)
})
test('действие доступно при переданном разрешении', async () => {
  const w = mount(Heading, { props: { title: 'Список', subtitle: 'Ученики' } })
  expect(w.find('button').exists()).toBe(false)
  await w.setProps({ action: 'Добавить' })
  await w.get('button').trigger('click')
  expect(w.emitted('create')).toHaveLength(1)
})
test('при отправке запроса диалог не закрывается по Escape', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const w = mount(Dialog, { props: { title: 'Форма', busy: true } })
  const close = w.get('button[aria-label="Закрыть окно"]')
  expect(close.attributes('type')).toBe('button')
  expect(close.attributes('disabled')).toBeDefined()
  await w.trigger('cancel')
  expect(w.emitted('close')).toBeUndefined()
  await w.setProps({ busy: false })
  await w.trigger('cancel')
  expect(w.emitted('close')).toHaveLength(1)
})
