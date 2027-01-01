// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import Actions from '../../src/ui/Actions.vue'

const busy = ref(false)
vi.mock('../../src/app/workspace', () => ({
  useSpace: () => ({
    busy,
    error: ref(''),
    db: ref({ students: [], lessons: [], homework: [], materials: [] }),
  }),
}))

test('после отправки удаления нельзя отменить или повторить запрос', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const wrapper = mount(Actions, {
    props: { kind: 'students', id: 1 },
    global: { provide: { closeEditedDialog: vi.fn(), markDialogSaved: vi.fn() } },
  })
  await wrapper.get('button').trigger('click')
  const cancel = wrapper.get('dialog button.secondary')
  expect(cancel.attributes('disabled')).toBeUndefined()
  busy.value = true
  await wrapper.vm.$nextTick()
  expect(cancel.attributes('disabled')).toBeDefined()
  expect(wrapper.get('dialog button.destructive').attributes('disabled')).toBeDefined()
  expect(wrapper.get('dialog button.destructive').text()).toBe('Удаление…')
  wrapper.unmount()
})
