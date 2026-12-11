import { createApp } from 'vue'

import SchoolDelivery from './views/SchoolDelivery.vue'
import { bootstrapRelatedData } from './publish/store'
import './styles/global.css'

// 独立的学校校样交付入口（构建为 school.html，随印次交付到 public）。
bootstrapRelatedData()
createApp(SchoolDelivery).mount('#school-app')
