import { firestoreStore } from './firestore';
import { startServer } from './server';
import { memoryStore } from './store';

/*
 * Starts the match server. Its settings come from the environment:
 *
 *   PORT      where to listen (8787)
 *   STORE     "firestore" to keep the matches there; otherwise they live as long as this process
 *   ORIGINS   the websites whose pages may connect, such as "https://example.com,https://www.example.com";
 *             pages from the same host always may, which is all it takes on one's own network
 *   PROXIES   how many proxies stand in front of the server (0; 1 on Cloud Run)
 */
const { PORT = '8787', STORE = 'memory', ORIGINS = '', PROXIES = '0' } = process.env;

startServer({
  store: STORE === 'firestore' ? firestoreStore() : memoryStore(),
  port: Number(PORT),
  origins: ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean),
  proxies: Number(PROXIES),
}).then(({ port, stop }) => {
  console.log(`The match server listens on port ${port} and keeps its matches in ${STORE}.`);
  // How Cloud Run says that this copy is no longer needed; it leaves ten seconds to finish.
  process.once('SIGTERM', () => void stop().then(() => process.exit(0)));
}, error => {
  console.error('The match server could not start:', error);
  process.exit(1);
});
