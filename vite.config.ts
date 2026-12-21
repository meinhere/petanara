/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Tanpa modulepreload: chunk lazy (three, editor) hanya diminta saat
    // layarnya benar-benar dibuka, bukan ikut termuat di rute lain.
    modulePreload: false,
    rollupOptions: {
      output: {
        // Chunk 3D dipisah agar layar non-peta tidak memuat three.js.
        // React diberi chunk sendiri: tanpa itu bundler menggabungkan React
        // ke chunk three (dependensi bersama) dan rute editor ikut memuatnya.
        manualChunks(id) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/') ||
            id.includes('node_modules/zustand/') ||
            id.includes('node_modules/idb/')
          ) {
            return 'react'
          }
          if (id.includes('node_modules/three') || id.includes('@react-three')) {
            return 'three'
          }
          return undefined
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
})
