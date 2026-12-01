import { ConfigService } from '@nestjs/config';

import { TicketCredentialService } from './ticket-credential.service';
import { computeEntryWindowBounds, evaluateShowtimeEntryWindow } from './ticket-entry-policy';
import { TicketStateMachineService } from './ticket-state-machine.service';

describe('Phase 12 Digital Ticket Domain Logic', () => {
  const credentialService = new TicketCredentialService(
    new ConfigService({
      JWT_ACCESS_SECRET: 'unit-test-secret-with-at-least-32-characters',
      TICKET_QR_HMAC_SECRET: 'unit-hmac-secret-at-least-32-characters',
      TICKET_QR_ENCRYPTION_SECRET: 'unit-enc-secret-at-least-32-characters',
      payment: {
        frontendAppUrl: 'http://localhost:3000',
      },
    }),
  );
  const stateMachine = new TicketStateMachineService();

  it('generates high-entropy URL-safe credentials, verifies HMAC hashes in constant time, and encrypts/decrypts symmetrically', () => {
    const first = credentialService.generateIssuedCredential();
    const second = credentialService.generateIssuedCredential();

    expect(first.rawToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(second.rawToken).not.toBe(first.rawToken);
    expect(first.tokenHash).toBe(credentialService.hashRawToken(first.rawToken));
    expect(credentialService.timingSafeCompareHashes(first.tokenHash, first.tokenHash)).toBe(true);
    expect(credentialService.timingSafeCompareHashes(first.tokenHash, second.tokenHash)).toBe(
      false,
    );

    const url = credentialService.buildQrVerificationUrl(first.rawToken);
    expect(url).toBe(`http://localhost:3000/ticket/verify/${first.rawToken}`);
    expect(credentialService.extractRawToken(url)).toBe(first.rawToken);
    expect(credentialService.extractRawToken(first.rawToken)).toBe(first.rawToken);
    expect(credentialService.extractRawToken('bad')).toBeNull();

    expect(credentialService.decryptToken(first.encryptedCredential)).toBe(first.rawToken);
    expect(
      credentialService.buildQrPayloadFromStoredCiphertext(first.encryptedCredential, null),
    ).toBe(url);
    expect(
      credentialService.buildQrPayloadFromStoredCiphertext(first.encryptedCredential, new Date()),
    ).toBeNull();
  });

  it('enforces strict one-way ticket status state machine', () => {
    expect(stateMachine.canTransition('ISSUED', 'CHECKED_IN')).toBe(true);
    expect(stateMachine.canTransition('ISSUED', 'REFUNDED')).toBe(true);
    expect(stateMachine.canTransition('ISSUED', 'VOIDED')).toBe(true);

    // CHECKED_IN and terminal states cannot revert or transition
    expect(stateMachine.canTransition('CHECKED_IN', 'ISSUED')).toBe(false);
    expect(stateMachine.canTransition('CHECKED_IN', 'CANCELLED')).toBe(false);
    expect(stateMachine.canTransition('CANCELLED', 'ISSUED')).toBe(false);
    expect(stateMachine.canTransition('REFUNDED', 'ISSUED')).toBe(false);
    expect(stateMachine.canTransition('EXPIRED', 'ISSUED')).toBe(false);
    expect(stateMachine.canTransition('VOIDED', 'ISSUED')).toBe(false);

    expect(() => stateMachine.assertCanTransition('CHECKED_IN', 'ISSUED', 'TCK-1')).toThrow();
  });

  it('evaluates configurable cinema entry windows before, during, and after cutoff', () => {
    const showtimeStart = new Date('2026-12-01T14:00:00.000Z');
    const showtimeEnd = new Date('2026-12-01T16:30:00.000Z');

    const bounds = computeEntryWindowBounds({
      showtimeStart,
      showtimeEnd,
      entryOpenMinutesBefore: 45,
      entryCloseMinutesAfterStart: 30,
    });
    expect(bounds.windowOpenAt.toISOString()).toBe('2026-12-01T13:15:00.000Z');
    expect(bounds.windowCloseAt.toISOString()).toBe('2026-12-01T14:30:00.000Z');

    expect(
      evaluateShowtimeEntryWindow({
        now: new Date('2026-12-01T13:00:00.000Z'),
        showtimeStart,
        showtimeEnd,
        entryOpenMinutesBefore: 45,
        entryCloseMinutesAfterStart: 30,
      }).resultCode,
    ).toBe('NOT_YET_VALID');

    expect(
      evaluateShowtimeEntryWindow({
        now: new Date('2026-12-01T13:45:00.000Z'),
        showtimeStart,
        showtimeEnd,
        entryOpenMinutesBefore: 45,
        entryCloseMinutesAfterStart: 30,
      }).resultCode,
    ).toBe('VALID');

    expect(
      evaluateShowtimeEntryWindow({
        now: new Date('2026-12-01T14:31:00.000Z'),
        showtimeStart,
        showtimeEnd,
        entryOpenMinutesBefore: 45,
        entryCloseMinutesAfterStart: 30,
      }).resultCode,
    ).toBe('SHOWTIME_CLOSED');
  });
});
