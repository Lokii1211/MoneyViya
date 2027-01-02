import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.heyviya.app',
  appName: 'Viya',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#0b0c12',
      androidSplashResourceName: 'splash',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'dark',
      backgroundColor: '#0b0c12',
    },
    Haptics: {},
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#00B870',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
  android: {
    includePlugins: ['@capacitor/haptics', '@capacitor/local-notifications', '@capacitor/splash-screen', '@capacitor/status-bar'],
    allowMixedContent: false,
    backgroundColor: '#0b0c12',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#0b0c12',
    preferredContentMode: 'mobile',
    scheme: 'Viya',
  },
};

export default config;
