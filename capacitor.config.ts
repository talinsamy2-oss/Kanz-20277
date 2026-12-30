const config = {
  appId: 'com.kanzalyemen.app',
  appName: 'كنز اليمن',
  webDir: 'dist',
  server: {
    // Production live URL (update when deploying a new host)
    url: 'https://ais-pre-mwuo763yag756raxdwqw72-1012547033472.europe-west2.run.app',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#F7F6F2',
    // For full Capacitor native builds (optional; primary path is TWA/Bubblewrap)
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#F7F6F2',
      showSpinner: false,
    },
  },
};

export default config;
