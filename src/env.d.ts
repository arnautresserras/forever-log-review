declare const __APP_VERSION__: string
declare const __COMMIT__: string

interface ImportMetaEnv {
  /** The public Warcraft Logs client's ID; never in the repo. */
  readonly VITE_WCL_CLIENT_ID?: string
}
