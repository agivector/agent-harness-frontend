/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：Vue 应用启动入口，挂载组合根并加载全局设计令牌。
 */

import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

createApp(App).mount('#app')

