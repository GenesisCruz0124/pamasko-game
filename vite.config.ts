import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Relative base lets the same build run on Vercel or in a subfolder.
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] })
