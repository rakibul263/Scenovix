# Scenovix Security Architecture

## Threat Mitigations

| Threat                                  | Mitigation Implemented                                                                                                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Brute-Force & Credential Stuffing**   | Sliding-window rate limiting (`RateLimitGuard` / `@RateLimit`) on auth endpoints + credential lockout after 5 failed attempts (`locked_until` for 15 minutes)                                       |
| **Password Theft**                      | Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`); password hashes are never returned in API responses or logs                                                                        |
| **Refresh Token Theft / Replay**        | Refresh tokens stored as SHA-256 hashes in `refresh_tokens`, rotated on every `/refresh`, with automatic family + session revocation on reuse detection                                             |
| **JWT Misuse**                          | Strict `HS256` algorithm enforcement, `iss`/`aud`/`exp` verification, short 10-minute TTL, and server-side `sessionId` + `tokenVersion` checks                                                      |
| **Session Hijacking / Stale Tokens**    | Immediate revocation via `logout`, `logout-all`, `DELETE /sessions/:id`, account deactivation, and password reset (`token_version + 1`)                                                             |
| **CSRF**                                | `HttpOnly` + `SameSite=lax` refresh cookies scoped to `/api/v1/auth` + double-submit `X-CSRF-Token` validation (`CsrfGuard`) + `Origin` verification                                                |
| **CORS Misconfiguration**               | Explicit `CORS_ORIGIN` allowlist enforced on boot (`*` wildcard is rejected when `credentials: true` is active)                                                                                     |
| **User Enumeration**                    | Constant-time login verification path, uniform `"Invalid credentials."` error, and generic `200` responses on `forgot-password` and `resend-verification`                                           |
| **Cross-Branch & Privilege Escalation** | Public registration hardcodes `CUSTOMER` role; `ValidationPipe` (`forbidNonWhitelisted: true`) rejects extra role fields; `RolesGuard`, `PermissionsGuard`, and `BranchAccessGuard` verify DB state |
| **IDOR on Sessions**                    | `DELETE /api/v1/sessions/:sessionId` scopes updates strictly by `WHERE id = :sessionId AND user_id = :currentUserId`                                                                                |

---

## Audit Logging

[`AuditService`](../apps/api/src/modules/audit/audit.service.ts) persists security events to `audit_logs` with automatic redaction of sensitive keys (`password`, `passwordHash`, `token`, `refreshToken`, `accessToken`, `csrfToken`, `secret`):

- `CUSTOMER_REGISTERED`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_LOCKED`, `LOGIN_BLOCKED_LOCKED`, `LOGIN_REJECTED_INACTIVE`
- `ADMIN_LOGIN_DENIED`, `EMPLOYEE_LOGIN_DENIED`
- `USER_LOGOUT`, `LOGOUT_ALL`, `SESSION_REVOKED`, `REFRESH_TOKEN_REUSE_DETECTED`
- `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED`, `EMAIL_VERIFIED`, `EMAIL_VERIFICATION_RESENT`
- `USER_DEACTIVATED`, `USER_RESTORED`, `ROLE_ASSIGNED`, `ROLE_REVOKED`, `ROLE_PERMISSIONS_UPDATED`
- `UNAUTHORIZED_BRANCH_ACCESS_ATTEMPT`
