import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['recharts'],
          exports: ['xlsx', 'jspdf', 'jspdf-autotable'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
