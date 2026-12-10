/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：Vue 前端构建配置；开发服务器不与后端代码耦合。
 */
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
})

