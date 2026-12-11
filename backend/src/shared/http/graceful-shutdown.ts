import type { Logger } from 'pino';

/** The subset of http.Server needed to shut down (keeps the handler easy to test). */
export interface ClosableServer {
  close(callback: (error?: Error) => void): unknown;
  closeIdleConnections(): void;
}

export interface ShutdownOptions {
  readonly server: ClosableServer;
  readonly logger: Pick<Logger, 'info' | 'error'>;
  readonly exit: (code: number) => void;
  readonly timeoutMs?: number;
}

/**
 * Returns a handler that stops accepting connections, waits for in-flight
 * requests and exits. A timer forces the exit if it takes too long.
 */
export function createShutdownHandler({
  server,
  logger,
  exit,
  timeoutMs = 10_000,
}: ShutdownOptions): (signal: string) => void {
  let shuttingDown = false;

  return (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');

    const timer = setTimeout(() => {
      logger.error({ timeoutMs }, 'Shutdown timed out, forcing exit');
      exit(1);
    }, timeoutMs);
    timer.unref();

    server.close((error) => {
      clearTimeout(timer);
      if (error) {
        logger.error({ err: error }, 'Error while closing the server');
        exit(1);
        return;
      }
      logger.info('Server closed');
      exit(0);
    });
    server.closeIdleConnections();
  };
}
