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
    infoPlist: {
      // Export compliance (audit W41): the app uses only standard, exempt
      // encryption — HTTPS in transit and AES for the user's own data at
      // rest (largeSecureStore). Without this key every TestFlight upload
      // stalls on the App Store Connect questionnaire. This is the owner's
      // legal determination, recorded here per the release-readiness gate.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  // Links this repo to the EAS project that builds it (@kenyang1/echolog,
  // created by `npx eas-cli init` on 2026-09-05 — closes audit NB1). The CLI
  // cannot write into a dynamic config, so the values live here by hand; the
  // projectId is an identifier, not a secret.
  owner: 'kenyang1',
  extra: {
    eas: { projectId: 'c8c0f8a2-323f-4cca-ad2f-bde767c2e4d0' },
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
