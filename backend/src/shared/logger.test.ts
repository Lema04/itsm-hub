import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';

function memoryStream(): { stream: Writable; output: () => string } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return { stream, output: () => chunks.join('') };
}

describe('createLogger', () => {
  it('redacts credentials at the top level and one level deep', () => {
    const { stream, output } = memoryStream();
    const logger = createLogger({ nodeEnv: 'test', logLevel: 'info' }, stream);

    logger.info(
      {
        password: 'p4ss-top',
        token: 't0k-top',
        user: { password: 'p4ss-deep', refreshToken: 'r3f-deep' },
      },
      'sensitive data',
    );

    const text = output();
    for (const secret of ['p4ss-top', 't0k-top', 'p4ss-deep', 'r3f-deep']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('[REDACTED]');
  });

  it('respects the configured level', () => {
    const { stream, output } = memoryStream();
    const logger = createLogger({ nodeEnv: 'test', logLevel: 'warn' }, stream);

    logger.info('hidden');
    logger.warn('visible');

    expect(output()).not.toContain('hidden');
    expect(output()).toContain('visible');
  });
});
