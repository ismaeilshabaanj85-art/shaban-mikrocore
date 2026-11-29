export interface CapacitorAppConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    url?: string;
    cleartext?: boolean;
    androidScheme?: string;
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
  };
}

const config: CapacitorAppConfig = {
  appId: 'com.shaban.mikrocore',
  appName: 'Shaban MikroCore',
  webDir: 'dist',
  server: {
    url: 'https://ismaeilshabaanj85-art.github.io/shaban-mikrocore/',
    cleartext: true,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#050A18',
  },
};

export default config;
