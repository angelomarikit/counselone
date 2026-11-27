import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

function absoluteOgImageUrl(siteUrl: string | undefined): string | null {
  if (!siteUrl?.trim()) return null
  return `${siteUrl.replace(/\/$/, '')}/og-image.jpg`
}

export default defineConfig(() => {
  const siteUrl = process.env.VITE_SITE_URL
  const ogImage = absoluteOgImageUrl(siteUrl)

  return {
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'counselone-og-image-url',
      transformIndexHtml(html) {
        if (!ogImage) return html
        return html.replaceAll('content="/og-image.jpg"', `content="${ogImage}"`)
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
  }
})