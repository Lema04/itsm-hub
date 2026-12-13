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
  /** Releases resources (for example the database pool) once the server has stopped. */
  readonly cleanup?: () => Promise<void>;
  readonly timeoutMs?: number;
}

/**
 * Returns a handler that stops accepting connections, waits for in-flight
 * requests, releases resources and exits. A timer forces the exit if it takes too long.
 */
export function createShutdownHandler({
  server,
  logger,
  exit,
  cleanup,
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
      if (error) {
        clearTimeout(timer);
        logger.error({ err: error }, 'Error while closing the server');
        exit(1);
        return;
      }
      logger.info('Server closed');

      void (cleanup?.() ?? Promise.resolve()).then(
        () => {
          clearTimeout(timer);
          exit(0);
        },
        (cleanupError: unknown) => {
          clearTimeout(timer);
          logger.error({ err: cleanupError }, 'Error while releasing resources');
          exit(1);
        },
      );
    });
    server.closeIdleConnections();
  };
}
