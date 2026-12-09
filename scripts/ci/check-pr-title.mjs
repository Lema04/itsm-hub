#!/usr/bin/env node
// Validates that a pull request title follows Conventional Commits (see ADR-020).
// The title is read from the PR_TITLE environment variable and is never interpolated into a shell command.
import { fileURLToPath } from 'node:url';

export const ALLOWED_TYPES = ['feat', 'fix', 'docs', 'test', 'chore', 'refactor', 'ci'];

const PATTERN = new RegExp(`^(${ALLOWED_TYPES.join('|')})(\\([a-z0-9][a-z0-9-]*\\))?!?: \\S.*$`);

export function validateTitle(title) {
  return PATTERN.test(title.trim());
}

function main() {
  const title = process.env.PR_TITLE ?? '';

  if (validateTitle(title)) {
    console.log(`PR title OK: ${title.trim()}`);
    return;
  }

  console.error(`Invalid PR title: "${title}"`);
  console.error('');
  console.error('Expected format: <type>(<optional-scope>)<optional !>: <description>');
  console.error(`Allowed types:   ${ALLOWED_TYPES.join(', ')}`);
  console.error('Examples:');
  console.error('  feat(auth): add refresh token rotation');
  console.error('  fix(tickets)!: reject invalid state transitions');
  console.error('  docs: add stage 1 architecture decisions');
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
