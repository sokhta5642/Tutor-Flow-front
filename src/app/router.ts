import { createRouter, createWebHashHistory } from 'vue-router'
const pages = {
  dashboard: () => import('../pages/Dashboard.vue'),
  students: () => import('../pages/Students.vue'),
  student: () => import('../pages/Profile.vue'),
  lessons: () => import('../pages/Lessons.vue'),
  lesson: () => import('../pages/Lesson.vue'),
  calendar: () => import('../pages/Calendar.vue'),
  homework: () => import('../pages/Homework.vue'),
  materials: () => import('../pages/Materials.vue'),
  analytics: () => import('../pages/Analytics.vue'),
  settings: () => import('../pages/Settings.vue'),
}
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'root', component: { render: () => null } },
    ...Object.entries(pages).map(([name, component]) => ({
      name,
      component,
      path: '/w/:workspace/' + (name === 'student' || name === 'lesson' ? name + 's/:id(\\d+)' : name),
    })),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? false : { top: 0 }),
})
