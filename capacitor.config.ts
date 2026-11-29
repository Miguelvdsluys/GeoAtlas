import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.geoatlas.game',
  appName: 'GeoAtlas',
  webDir: 'dist',
  backgroundColor: '#07131f',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never', backgroundColor: '#07131f' },
  plugins: {
    SplashScreen: { launchShowDuration: 1200, launchAutoHide: true, backgroundColor: '#0b1b2b', showSpinner: false, androidScaleType: 'CENTER_CROP' },
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] },
    StatusBar: { style: 'DARK', backgroundColor: '#0b1b2b', overlaysWebView: false },
  },
};

export default config;
