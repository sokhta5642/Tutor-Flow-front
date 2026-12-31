export const nav = [
  {
    label: 'Главная',
    items: [
      ['dashboard', 'Обзор', 'home'],
      ['calendar', 'Календарь', 'calendar'],
    ],
  },
  {
    label: 'Обучение',
    items: [
      ['students', 'Ученики', 'users'],
      ['lessons', 'Уроки', 'book'],
      ['homework', 'Домашние задания', 'check'],
      ['materials', 'Материалы', 'folder'],
    ],
  },
  { label: 'Аналитика', items: [['analytics', 'Статистика', 'chart']] },
  { label: 'Система', items: [['settings', 'Настройки', 'settings']] },
] as const
