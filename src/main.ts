import { connectServices, createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createLogger } from './http/logging.ts';

// Longer than a normal request, shorter than the 30 seconds most hosts wait before they kill a process.
const SHUTDOWN_LIMIT_MS = 25_000;

const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);

const server = createApp(config, logger, connectServices(config)).listen(config.port, (error) => {
  if (error) throw error;
  logger.info(`Server running at http://localhost:${config.port}`);
});

/** Finishes the open requests before leaving, so a deployment does not cut anyone off. */
function shutDown(signal: string) {
  logger.info(`${signal} received, finishing open requests`);
  setTimeout(() => process.exit(1), SHUTDOWN_LIMIT_MS).unref();
  server.close(() => process.exit(0));
}

process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);
