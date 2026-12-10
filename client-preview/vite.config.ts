import { defineConfig } from 'vite'
import { people, previewPolicyIds } from './people'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpSync, mkdirSync } from 'node:fs'
const root = fileURLToPath(new URL('.', import.meta.url))
const output = fileURLToPath(new URL('../dist/client-preview', import.meta.url))
export default defineConfig({
  root,
  envDir: false,
  publicDir: false,
  define: { 'import.meta.env.VITE_CLIENT_PREVIEW': 'true' },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'preview-public-assets',
      writeBundle() {
        for (const dir of [
          'brand',
          'dashboard',
          'attendance',
          'avatars',
          'team',
          'company',
          'documents',
          'leaves',
          'ai',
          'icons',
          'fonts',
          'favicon.svg',
        ]) {
          cpSync(fileURLToPath(new URL('../public/' + dir, import.meta.url)), output + '/' + dir, {
            recursive: true,
          })
        }
        cpSync(root + 'static', output, { recursive: true })
        const pages = [
          '',
          '/team',
          '/ai',
          '/attendance',
          '/company',
          '/documents',
          '/leaves',
          ...people.map((p) => '/team/records/' + p.id),
          ...previewPolicyIds.map((id) => '/company/policies/' + id),
        ]
        for (const path of pages) {
          const target = output + '/w/acme' + path + '.html'
          mkdirSync(dirname(target), { recursive: true })
          cpSync(output + '/index.html', target)
        }
      },
    },
  ],
  build: { outDir: output, emptyOutDir: true, sourcemap: false, target: 'es2022' },
})
