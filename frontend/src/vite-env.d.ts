/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_CHOREO_IAM_BASE_URL?: string;
  readonly VITE_CHOREO_CLIENT_ID?: string;
  readonly VITE_CHOREO_REDIRECT_URI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
