import { Router } from 'express';

export interface ReadinessCheck {
  readonly name: string;
  readonly check: () => Promise<void>;
}

export interface HealthRouterOptions {
  readonly readinessChecks?: readonly ReadinessCheck[];
  readonly timeoutMs?: number;
}

async function runCheck(check: ReadinessCheck, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Readiness check "${check.name}" timed out`));
    }, timeoutMs);
  });

  try {
    await Promise.race([check.check(), timeout]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * /health: the process is alive. /ready: its dependencies respond.
 * Each dependency registers its own check; failure details are never exposed.
 */
export function createHealthRouter({
  readinessChecks = [],
  timeoutMs = 2_000,
}: HealthRouterOptions = {}): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (_req, res) => {
    const results = await Promise.all(
      readinessChecks.map(async (check) => [check.name, await runCheck(check, timeoutMs)] as const),
    );
    const checks = Object.fromEntries(results.map(([name, up]) => [name, up ? 'up' : 'down']));
    const ready = results.every(([, up]) => up);

    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable', checks });
  });

  return router;
}
