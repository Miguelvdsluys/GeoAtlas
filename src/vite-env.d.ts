/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_APP_VERSION_CODE?: string;
  readonly VITE_APP_VERSION_NAME?: string;
  readonly VITE_NATIVE_HASH?: string;
  readonly VITE_UPDATE_FEED?: string;
}
