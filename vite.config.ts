import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Yalnızca oyunun kendi dosyaları çalışır; dışarıya tek izin Supabase'e. (Geliştirme sunucusunda kapalıdır.) */
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://yunusdag-dev.github.io",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const securityHeaders = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
  ],
});

export default defineConfig(({ mode }) => {
  // Mağaza sürümü, veri sorumlusu bilgisi ve gerçek reklam kimlikleri olmadan derlenmez
  if (mode === 'magaza') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const missing = ['VITE_CONTROLLER_NAME', 'VITE_CONTROLLER_EMAIL', 'VITE_AUTH_PROVIDERS', 'VITE_ADMOB_REWARDED', 'VITE_ADMOB_INTERSTITIAL'].filter((k) => !env[k]);
    if (missing.length) throw new Error(`Mağaza sürümü için .env ya da .env.magaza içinde eksik: ${missing.join(', ')}`);
  }
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  return { plugins: [react(), tailwindcss(), securityHeaders()], define: { __APP_VERSION__: JSON.stringify(version) } };
});
