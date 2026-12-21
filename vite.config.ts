import { defineConfig, loadEnv } from 'vite'
import uniPlugin from '@dcloudio/vite-plugin-uni'

const uni = typeof uniPlugin === 'function' ? uniPlugin : (uniPlugin as any).default

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (!env.VITE_BASE_URL?.trim()) {
    throw new Error(`VITE_BASE_URL is required for mode "${mode}": configure it in .env.${mode}`)
  }

  return {
    publicDir: 'static',
    plugins: [uni()]
  }
})
