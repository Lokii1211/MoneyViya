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
      backgroundColor: '#f1f4f9',
      androidSplashResourceName: 'splash',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'light',
      backgroundColor: '#f1f4f9',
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
    backgroundColor: '#f1f4f9',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#f1f4f9',
    preferredContentMode: 'mobile',
    scheme: 'Viya',
  },
};

export default config;
