import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.viyanexus.viya',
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
      backgroundColor: '#050508',
      androidSplashResourceName: 'splash',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'dark',
      backgroundColor: '#050508',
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
    backgroundColor: '#050508',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#050508',
    preferredContentMode: 'mobile',
    scheme: 'Viya',
  },
};

export default config;
