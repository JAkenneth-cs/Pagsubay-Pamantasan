import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const outDir =
    mode === 'student'
      ? 'dist-student'
      : mode === 'registrar'
        ? 'dist-registrar'
        : 'dist';

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_APP_PORTAL': JSON.stringify(
        mode === 'student' || mode === 'registrar' ? mode : 'both'
      ),
    },
    build: {
      outDir,
    },
  };
});
