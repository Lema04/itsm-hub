import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createShutdownHandler } from './graceful-shutdown.js';

function setup(options: { timeoutMs?: number; cleanup?: () => Promise<void> } = {}) {
  const callbacks: ((error?: Error) => void)[] = [];
  const server = {
    close: vi.fn((callback: (error?: Error) => void) => {
      callbacks.push(callback);
    }),
    closeIdleConnections: vi.fn(),
  };
  const logger = { info: vi.fn(), error: vi.fn() };
  const exit = vi.fn();
  const shutdown = createShutdownHandler({
    server,
    logger,
    exit,
    ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs }),
    ...(options.cleanup !== undefined && { cleanup: options.cleanup }),
  });
  return { callbacks, server, logger, exit, shutdown };
}

describe('createShutdownHandler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes the server and exits with 0 when it closes cleanly', async () => {
    const { callbacks, server, exit, shutdown } = setup();

    shutdown('SIGTERM');
    expect(server.close).toHaveBeenCalledOnce();
    expect(server.closeIdleConnections).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();

    callbacks[0]?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits with 1 when closing the server fails', () => {
    const { callbacks, exit, shutdown } = setup();

    shutdown('SIGINT');
    callbacks[0]?.(new Error('boom'));

    expect(exit).toHaveBeenCalledWith(1);
  });

  it('ignores a second signal while shutting down', () => {
    const { server, shutdown } = setup();

    shutdown('SIGTERM');
    shutdown('SIGINT');

    expect(server.close).toHaveBeenCalledOnce();
  });

  it('forces the exit when in-flight requests never finish', () => {
    const { exit, logger, shutdown } = setup({ timeoutMs: 5_000 });

    shutdown('SIGTERM');
    vi.advanceTimersByTime(4_999);
    expect(exit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(logger.error).toHaveBeenCalled();
  });

  it('releases resources after the server closes and before exiting', async () => {
    const order: string[] = [];
    const cleanup = vi.fn(() => {
      order.push('cleanup');
      return Promise.resolve();
    });
    const { callbacks, exit, shutdown } = setup({ cleanup });
    exit.mockImplementation(() => order.push('exit'));

    shutdown('SIGTERM');
    expect(cleanup).not.toHaveBeenCalled();

    callbacks[0]?.();
    await vi.advanceTimersByTimeAsync(0);

    expect(order).toEqual(['cleanup', 'exit']);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits with 1 when releasing resources fails', async () => {
    const cleanup = vi.fn(() => Promise.reject(new Error('pool.end failed')));
    const { callbacks, exit, logger, shutdown } = setup({ cleanup });

    shutdown('SIGTERM');
    callbacks[0]?.();
    await vi.advanceTimersByTimeAsync(0);

    expect(exit).toHaveBeenCalledWith(1);
    expect(logger.error).toHaveBeenCalled();
  });
});
