/** An address as it is given when the site is built (https or wss), as the one to call. */
const toCall = (given: string) => `${given.trim().replace(/^http/, 'ws').replace(/\/+$/, '').replace(/\/play$/, '')}/play`;

/**
 * Where the match server is. A build of the site is told with VITE_MATCH_SERVER, and one that is not
 * has no online play; while developing it is expected beside the page, as `npm run server` starts it.
 */
export const MATCH_SERVER: string | null =
  import.meta.env.VITE_MATCH_SERVER ? toCall(import.meta.env.VITE_MATCH_SERVER)
  : import.meta.env.DEV ? `ws://${location.hostname}:8787/play`
  : null;
