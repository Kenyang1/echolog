import type { ExpoConfig } from 'expo/config';

import en from './src/locales/en.json';

const config: ExpoConfig = {
  name: en.app.name,
  slug: 'echolog',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'echolog',
  userInterfaceStyle: 'light',
  backgroundColor: '#FAF8F4',
  ios: {
    bundleIdentifier: 'com.echolog.app',
    icon: './assets/images/icon.png',
  },
  android: {
    package: 'com.echolog.app',
    adaptiveIcon: {
      backgroundColor: '#17132B',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FAF8F4',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    'expo-secure-store',
    [
      'expo-audio',
      {
        microphonePermission: en.native.microphonePermission,
      },
    ],
    'expo-font',
    'expo-asset',
    'expo-apple-authentication',
    'expo-web-browser',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
