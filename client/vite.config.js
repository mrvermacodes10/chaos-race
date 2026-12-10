import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Socket.IO traffic is proxied to the local server on :3001.
// In production the client connects to VITE_SERVER_URL, or to its own origin when
// the Node server also serves the built client (the default Render setup).
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    fs: { allow: ['..'] },
    proxy: { '/socket.io': { target: 'http://localhost:3001', ws: true } },
  },
  build: {
    chunkSizeWarningLimit: 4000,
  },
});
