import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export function requireIdempotencyKey(value: string | undefined): string {
  if (!value || value.length < 16 || value.length > 128 || !/^[A-Za-z0-9._~-]+$/.test(value)) {
    throw new BadRequestException(
      'Provide an Idempotency-Key containing 16 to 128 letters, numbers, dots, underscores, tildes, or hyphens.',
    );
  }
  return value;
}

export function fingerprintRequest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(sortObject(value)))
    .digest('hex');
}

export function assertSameRequest(existingHash: string | null, requestHash: string): void {
  if (!existingHash || existingHash !== requestHash) {
    throw new ConflictException('This idempotency key was already used with a different request.');
  }
}

export function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function sortObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, sortObject(nested)]),
    );
  }
  return value;
}
