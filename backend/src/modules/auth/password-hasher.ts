import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const argon2Async = promisify(argon2);

export interface PasswordHashParams {
  readonly memoryKiB: number;
  readonly passes: number;
  readonly parallelism: number;
}

/** Argon2id parameters (ADR-029): 46 MiB of memory, 1 pass, 1 lane. */
export const DEFAULT_HASH_PARAMS: PasswordHashParams = {
  memoryKiB: 47_104,
  passes: 1,
  parallelism: 1,
};

const TAG_LENGTH = 32;
const SALT_LENGTH = 16;
const MIN_SALT_LENGTH = 8;
const PHC_PATTERN =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

// A tampered hash could otherwise request absurd amounts of memory or time from the server.
const MAX_PARAMS: PasswordHashParams = { memoryKiB: 262_144, passes: 10, parallelism: 4 };

interface ParsedHash {
  readonly params: PasswordHashParams;
  readonly salt: Buffer;
  readonly tag: Buffer;
}

function encodeBase64(buffer: Buffer): string {
  return buffer.toString('base64').replace(/=+$/, '');
}

function parseHash(encoded: string): ParsedHash | undefined {
  const match = PHC_PATTERN.exec(encoded);
  if (!match) {
    return undefined;
  }
  const [, memory, passes, parallelism, salt, tag] = match;
  const params = {
    memoryKiB: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  };
  const saltBytes = Buffer.from(salt ?? '', 'base64');
  const tagBytes = Buffer.from(tag ?? '', 'base64');

  const valid =
    params.parallelism >= 1 &&
    params.parallelism <= MAX_PARAMS.parallelism &&
    params.passes >= 1 &&
    params.passes <= MAX_PARAMS.passes &&
    params.memoryKiB >= 8 * params.parallelism &&
    params.memoryKiB <= MAX_PARAMS.memoryKiB &&
    saltBytes.length >= MIN_SALT_LENGTH &&
    tagBytes.length >= 4;

  return valid ? { params, salt: saltBytes, tag: tagBytes } : undefined;
}

function derive(
  password: string,
  salt: Buffer,
  params: PasswordHashParams,
  tagLength: number,
): Promise<Buffer> {
  return argon2Async('argon2id', {
    message: password,
    nonce: salt,
    parallelism: params.parallelism,
    tagLength,
    memory: params.memoryKiB,
    passes: params.passes,
  });
}

/** Hashes and verifies passwords with Argon2id, stored in the standard PHC string format. */
export class PasswordHasher {
  private dummyHash: Promise<string> | undefined;

  constructor(private readonly params: PasswordHashParams = DEFAULT_HASH_PARAMS) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const tag = await derive(password, salt, this.params, TAG_LENGTH);
    const { memoryKiB, passes, parallelism } = this.params;

    return `$argon2id$v=19$m=${memoryKiB.toString()},t=${passes.toString()},p=${parallelism.toString()}$${encodeBase64(salt)}$${encodeBase64(tag)}`;
  }

  async verify(password: string, encoded: string): Promise<boolean> {
    const parsed = parseHash(encoded);
    if (!parsed) {
      return false;
    }

    try {
      const candidate = await derive(password, parsed.salt, parsed.params, parsed.tag.length);
      return candidate.length === parsed.tag.length && timingSafeEqual(candidate, parsed.tag);
    } catch {
      return false;
    }
  }

  /** True when the stored hash uses weaker parameters than the current ones (rehash on login). */
  needsRehash(encoded: string): boolean {
    const parsed = parseHash(encoded);
    if (!parsed) {
      return true;
    }
    const { params } = parsed;
    return (
      params.memoryKiB < this.params.memoryKiB ||
      params.passes < this.params.passes ||
      params.parallelism < this.params.parallelism
    );
  }

  /**
   * Spends the same time as a real verification. Used when the account does not exist, so the
   * response time does not reveal which emails are registered.
   */
  async verifyDummy(password: string): Promise<void> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    await this.verify(password, await this.dummyHash);
  }
}
