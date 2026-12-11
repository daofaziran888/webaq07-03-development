import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { bootstrapRelatedData } from './publish/store'
import './styles/global.css'

// 首次打开即播种合成校样与联动的统计/稽核/复核记录（幂等，不覆盖已有数据）。
bootstrapRelatedData()

const app = createApp(App)
app.use(router)
app.mount('#app')
