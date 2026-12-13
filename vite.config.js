import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 部署在 https://cann-hccl.github.io/algo/ 子路径下，
// 构建时使用 /algo/ 作为资源基路径；本地开发时仍从根路径访问。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/algo/' : '/',
  plugins: [vue()],
}))
