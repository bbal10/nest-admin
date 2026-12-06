import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ADMIN_MODULE_OPTIONS } from '../constants';
import { HttpAdapterHelper } from '../http/http-adapter.helper';
import type {
  AdminModuleOptions,
  AdminUser,
} from '../interfaces/options.interface';

const SESSION_COOKIE = 'na_session';
const CSRF_COOKIE = 'na_csrf';
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

interface SessionPayload {
  user: AdminUser;
  exp: number;
}

/**
 * Sesuai ADR-006:
 * - Stateless encrypted session cookie (AES-256-GCM, HttpOnly, SameSite=Lax, Secure di prod)
 * - Signed Double-Submit CSRF token
 */
@Injectable()
export class AdminSessionService {
  private readonly key: Buffer;
  private readonly isProd: boolean;

  constructor(
    @Inject(ADMIN_MODULE_OPTIONS)
    private readonly options: AdminModuleOptions,
  ) {
    this.isProd = process.env.NODE_ENV === 'production';
    const rawSecret =
      this.options.auth?.cookieSecret ||
      `nestadmin-dev-ephemeral-${randomBytes(24).toString('hex')}`;
    this.key = createHash('sha256').update(rawSecret).digest();
  }

  encryptSession(user: AdminUser): string {
    const payload: SessionPayload = {
      user,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    };
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]).toString('base64url');
  }

  decryptSession(token: string): AdminUser | null {
    try {
      const buf = Buffer.from(token, 'base64url');
      if (buf.length < 28) return null;
      const iv = buf.subarray(0, 12);
      const tag = buf.subarray(12, 28);
      const ciphertext = buf.subarray(28);

      const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');

      const parsed = JSON.parse(plaintext) as SessionPayload;
      if (!parsed.user || typeof parsed.exp !== 'number') return null;
      if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
      return parsed.user;
    } catch {
      return null;
    }
  }

  getSessionUser(req: any): AdminUser | null {
    const cookies = HttpAdapterHelper.parseCookies(req);
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;
    return this.decryptSession(token);
  }

  setSessionCookie(res: any, user: AdminUser, basePath: string): void {
    const value = this.encryptSession(user);
    HttpAdapterHelper.appendSetCookie(
      res,
      HttpAdapterHelper.serializeCookie(SESSION_COOKIE, value, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: this.isProd,
        path: basePath,
        maxAge: SESSION_TTL_SECONDS,
      }),
    );
  }

  clearSessionCookie(res: any, basePath: string): void {
    HttpAdapterHelper.appendSetCookie(
      res,
      HttpAdapterHelper.serializeCookie(SESSION_COOKIE, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: this.isProd,
        path: basePath,
        maxAge: 0,
      }),
    );
  }

  private signCsrfNonce(nonce: string): string {
    return createHmac('sha256', this.key).update(nonce).digest('base64url');
  }

  /**
   * Mengambil atau membuat token CSRF terikat cookie HttpOnly (Signed Double-Submit).
   */
  ensureCsrfToken(req: any, res: any, basePath: string): string {
    const cookies = HttpAdapterHelper.parseCookies(req);
    const existing = cookies[CSRF_COOKIE];
    if (existing && this.isValidSignedCsrf(existing)) {
      return existing;
    }

    const nonce = randomBytes(16).toString('base64url');
    const token = `${nonce}.${this.signCsrfNonce(nonce)}`;
    HttpAdapterHelper.appendSetCookie(
      res,
      HttpAdapterHelper.serializeCookie(CSRF_COOKIE, token, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: this.isProd,
        path: basePath,
        maxAge: SESSION_TTL_SECONDS,
      }),
    );
    return token;
  }

  private isValidSignedCsrf(token: string): boolean {
    const dot = token.indexOf('.');
    if (dot <= 0) return false;
    const nonce = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = this.signCsrfNonce(nonce);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  verifyCsrf(req: any): boolean {
    const cookies = HttpAdapterHelper.parseCookies(req);
    const cookieToken = cookies[CSRF_COOKIE];
    if (!cookieToken || !this.isValidSignedCsrf(cookieToken)) {
      return false;
    }

    const headerToken = HttpAdapterHelper.getHeader(req, 'x-csrf-token');
    const bodyToken =
      req?.body && typeof req.body._csrf === 'string'
        ? req.body._csrf
        : undefined;
    const submitted = headerToken || bodyToken;
    if (!submitted) return false;

    const a = Buffer.from(cookieToken);
    const b = Buffer.from(submitted);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
