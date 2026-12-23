import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[vue(),tailwindcss()],server:{port:5180,strictPort:true,proxy:{'/api':{target:process.env.DOC_HARBOR_API || 'http://127.0.0.1:8088',changeOrigin:false}}},test:{include:['tests/**/*.test.ts'],environment:'jsdom',clearMocks:true}});
