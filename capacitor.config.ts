import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bilgesancak.app',
  appName: 'Bilge Sancak',
  webDir: 'dist',
  backgroundColor: '#1b1410',
  plugins: {
    // Koyu arka planda açık renkli saat/pil simgeleri
    SystemBars: { style: 'DARK' },
    SplashScreen: { launchShowDuration: 400, backgroundColor: '#1b1410' },
  },
};

export default config;
