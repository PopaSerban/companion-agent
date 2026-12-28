import { connectServices, createApp, createWorkers } from './app.ts';
import { loadConfig } from './config.ts';
import { createLogger } from './http/logging.ts';

// Longer than a normal request, shorter than the 30 seconds most hosts wait before they kill a process.
const SHUTDOWN_LIMIT_MS = 25_000;

const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);

const services = connectServices(config);
const workers = createWorkers(config, logger, services);

const server = createApp(config, logger, services).listen(config.port, (error) => {
  if (error) throw error;
  workers.forEach((worker) => worker.start());
  logger.info(`Server running at http://localhost:${config.port}`);
});

/**
 * Finishes the open requests and jobs before leaving. A job that needs longer is not lost:
 * another server, or this one after its restart, starts it again.
 */
function shutDown(signal: string) {
  logger.info(`${signal} received, finishing open work`);
  setTimeout(() => process.exit(1), SHUTDOWN_LIMIT_MS).unref();
  const closed = new Promise((resolve) => server.close(resolve));
  void Promise.all([closed, ...workers.map((worker) => worker.stop())]).then(() => process.exit(0));
}

process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);
