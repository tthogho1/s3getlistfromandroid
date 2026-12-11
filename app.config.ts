import type { ConfigContext, ExpoConfig } from 'expo/config';

// 環境（基本設計 7-7）。EAS Build ではプロファイルごとに eas.json で設定する。
const APP_ENV = process.env.APP_ENV ?? 'development';

// アプリ ID は正式な値が決まるまでの仮置き（詳細設計 0 章 #7）。ANDROID_PACKAGE で差し替えられる。
const BASE_PACKAGE = process.env.ANDROID_PACKAGE ?? 'com.example.s3access';
const androidPackage = APP_ENV === 'development' ? `${BASE_PACKAGE}.dev` : BASE_PACKAGE;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP_ENV === 'development' ? 's3access (dev)' : 's3access',
  slug: 's3access',
  version: '1.0.0',
  scheme: 's3access',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: false,
  },
  android: {
    package: androidPackage,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
          usesCleartextTraffic: false,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: APP_ENV,
  },
});
