import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A relative base, so the build works from any subfolder of the site.
export default defineConfig({
  base: './',
  plugins: [react()],
});
