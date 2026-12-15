import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: true, port: 3500, strictPort: true },
  preview: { host: true, port: 3500, strictPort: true },
})
