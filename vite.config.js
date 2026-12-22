import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 자이로 센서는 HTTPS 주소에서만 동작하므로 개발 서버를 https로 띄웁니다.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: command === 'serve' ? [basicSsl()] : [viteSingleFile()],
  server: { host: true, port: 5180 },
}));
