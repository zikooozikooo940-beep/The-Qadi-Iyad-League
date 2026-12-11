import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/The-Qadi-Iyad-League/',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:4000' } }
});
