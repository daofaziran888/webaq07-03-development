import { createRouter, createWebHistory } from 'vue-router'

import PrintProofs from '@/views/PrintProofs.vue'
import Overview from '@/views/Overview.vue'
import PublishBoard from '@/views/PublishBoard.vue'
import SchoolDelivery from '@/views/SchoolDelivery.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/print-proofs', name: 'print-proofs', component: PrintProofs },
    { path: '/publish-board', name: 'publish-board', component: PublishBoard },
    { path: '/school', name: 'school-delivery', component: SchoolDelivery, meta: { public: true } },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
