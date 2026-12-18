import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import { cloudflare } from "@cloudflare/vite-plugin";

// React + Vite + Tailwind. `base: './'` makes the built site work from any
// static host path (Cloudflare Pages / Netlify / Vercel).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), cloudflare()],
})
