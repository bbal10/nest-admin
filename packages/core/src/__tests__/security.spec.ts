import { afterEach, describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { AdminExceptionFilter } from '../security/admin-exception.filter';
import { AdminRateLimiter } from '../security/admin-rate-limiter';
import { AdminSessionService } from '../security/admin-session.service';

describe('Production Security Suite', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('encrypts & decrypts session tokens with AES-256-GCM and rejects tampered tokens', () => {
    const svc = new AdminSessionService({
      adapter: {} as any,
      auth: { cookieSecret: 'a-very-strong-production-secret-32-chars-min' },
    });

    const token = svc.encryptSession({
      id: 1,
      email: 'admin@example.com',
      role: 'superadmin',
    });

    expect(svc.decryptSession(token)).toEqual({
      id: 1,
      email: 'admin@example.com',
      role: 'superadmin',
    });

    // Tamper with ciphertext
    const tampered = `${token.slice(0, -4)}XXXX`;
    expect(svc.decryptSession(tampered)).toBeNull();
  });

  it('blocks repeated failed login attempts and resets on success', () => {
    const limiter = new AdminRateLimiter();
    const key = '127.0.0.1:admin@example.com';

    for (let i = 0; i < 3; i++) {
      expect(limiter.isBlocked(key, 3)).toBe(false);
      limiter.recordFailure(key);
    }
    expect(limiter.isBlocked(key, 3)).toBe(true);

    limiter.reset(key);
    expect(limiter.isBlocked(key, 3)).toBe(false);
  });

  it('renders HTML error without leaking internal 500 messages in production and sets security headers', () => {
    process.env.NODE_ENV = 'production';
    const filter = new AdminExceptionFilter('/admin', {
      adapter: {} as any,
      title: 'Prod Admin',
    });

    const headers: Record<string, string | string[]> = {};
    let statusCode = 0;
    let body = '';
    const mockRes = {
      status(code: number) {
        statusCode = code;
      },
      setHeader(k: string, v: string | string[]) {
        headers[k] = v;
      },
      send(payload: string) {
        body = payload;
      },
    };
    const mockHost = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
        getResponse: () => mockRes,
      }),
    } as any;

    // 1. Internal 500 error must NOT leak DB password/details in production
    filter.catch(new Error('FATAL: password authentication failed for user "postgres"'), mockHost);
    expect(statusCode).toBe(500);
    expect(body).not.toContain('postgres');
    expect(body).toContain('An unexpected server error occurred.');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Cache-Control']).toBe('no-store');

    // 2. Explicit HttpException (403) renders cleanly
    filter.catch(new ForbiddenException('Invalid CSRF token.'), mockHost);
    expect(statusCode).toBe(403);
    expect(body).toContain('Invalid CSRF token.');
  });
});
