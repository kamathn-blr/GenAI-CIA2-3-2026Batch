import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "https://campus-connect-4kd8.onrender.com",
        changeOrigin: true,
        secure: true,
      },
    },
  },
});
