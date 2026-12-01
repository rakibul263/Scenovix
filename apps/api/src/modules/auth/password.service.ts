import { scryptSync, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

@Injectable()
export class PasswordService {
  async hash(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verify(storedHash: string, plainPassword: string): Promise<boolean> {
    if (storedHash.startsWith('$argon2')) {
      try {
        return await argon2.verify(storedHash, plainPassword);
      } catch {
        return false;
      }
    }

    if (storedHash.startsWith('scrypt$')) {
      const parts = storedHash.split('$');
      const salt = parts[1];
      const expectedHex = parts[2];
      if (!salt || !expectedHex) {
        return false;
      }
      const derived = scryptSync(plainPassword, salt, 64);
      const expected = Buffer.from(expectedHex, 'hex');
      return derived.length === expected.length && timingSafeEqual(derived, expected);
    }

    return false;
  }

  needsRehash(storedHash: string): boolean {
    if (!storedHash.startsWith('$argon2id$')) {
      return true;
    }
    return argon2.needsRehash(storedHash);
  }
}
