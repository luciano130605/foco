interface ImportMetaEnv {
  /** Dirección de foco-back, por ejemplo https://api.foco.lucianodelapena.com */
  readonly PUBLIC_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
