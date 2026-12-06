export interface CookieSerializeOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Lax' | 'Strict' | 'None';
  path?: string;
  maxAge?: number;
}

/**
 * Abstraksi HTTP agnostik Express & Fastify (ADR-001).
 * Tidak bergantung pada `req.cookies`, `res.sendFile`, atau API spesifik Express.
 */
export class HttpAdapterHelper {
  static getHeader(req: any, name: string): string | undefined {
    const raw = req?.headers?.[name.toLowerCase()];
    if (Array.isArray(raw)) return raw[0];
    return typeof raw === 'string' ? raw : undefined;
  }

  static isHtmxRequest(req: any): boolean {
    return this.getHeader(req, 'hx-request') === 'true';
  }

  static parseCookies(req: any): Record<string, string> {
    const header = this.getHeader(req, 'cookie');
    if (!header) return {};

    const result: Record<string, string> = {};
    for (const part of header.split(';')) {
      const eqIdx = part.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      if (!key) continue;
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
    return result;
  }

  static serializeCookie(
    name: string,
    value: string,
    opts: CookieSerializeOptions = {},
  ): string {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    parts.push(`Path=${opts.path ?? '/'}`);
    if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAge)}`);
    if (opts.httpOnly !== false) parts.push('HttpOnly');
    parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
    if (opts.secure) parts.push('Secure');
    return parts.join('; ');
  }

  static appendSetCookie(res: any, cookieHeader: string): void {
    const existing = this.getResponseHeader(res, 'Set-Cookie');
    const next = existing
      ? Array.isArray(existing)
        ? [...existing, cookieHeader]
        : [String(existing), cookieHeader]
      : [cookieHeader];
    this.setHeader(res, 'Set-Cookie', next);
  }

  static getResponseHeader(res: any, name: string): unknown {
    if (typeof res.getHeader === 'function') return res.getHeader(name);
    if (typeof res.header === 'function' && res.raw?.getHeader) {
      return res.raw.getHeader(name);
    }
    return undefined;
  }

  static setHeader(res: any, name: string, value: string | string[]): void {
    if (typeof res.header === 'function') {
      res.header(name, value);
    } else if (typeof res.setHeader === 'function') {
      res.setHeader(name, value);
    }
  }

  static setStatus(res: any, statusCode: number): void {
    if (typeof res.code === 'function') {
      res.code(statusCode);
    } else if (typeof res.status === 'function') {
      res.status(statusCode);
    } else {
      res.statusCode = statusCode;
    }
  }

  static getClientIp(req: any): string {
    const xff = this.getHeader(req, 'x-forwarded-for');
    if (xff) return xff.split(',')[0].trim();
    return String(req?.ip || req?.socket?.remoteAddress || 'unknown');
  }

  static sendHtml(
    res: any,
    html: string,
    statusCode = 200,
    headers?: Record<string, string>,
  ): void {
    this.setStatus(res, statusCode);
    this.setHeader(res, 'Content-Type', 'text/html; charset=utf-8');
    this.setHeader(res, 'X-Frame-Options', 'DENY');
    this.setHeader(res, 'X-Content-Type-Options', 'nosniff');
    this.setHeader(res, 'Referrer-Policy', 'same-origin');
    this.setHeader(res, 'Cache-Control', 'no-store');
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        this.setHeader(res, k, v);
      }
    }
    res.send(html);
  }

  static sendBuffer(
    res: any,
    buffer: Buffer,
    contentType: string,
    statusCode = 200,
    headers?: Record<string, string>,
  ): void {
    this.setStatus(res, statusCode);
    this.setHeader(res, 'Content-Type', contentType);
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        this.setHeader(res, k, v);
      }
    }
    res.send(buffer);
  }

  static sendEmpty(
    res: any,
    statusCode = 204,
    headers?: Record<string, string>,
  ): void {
    this.setStatus(res, statusCode);
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        this.setHeader(res, k, v);
      }
    }
    res.send('');
  }

  static redirect(
    req: any,
    res: any,
    url: string,
    toast?: { message: string; variant?: 'success' | 'warning' | 'danger' },
  ): void {
    if (this.isHtmxRequest(req)) {
      const headers: Record<string, string> = { 'HX-Redirect': url };
      if (toast) {
        headers['HX-Trigger'] = JSON.stringify({ naToast: toast });
      }
      this.sendEmpty(res, 200, headers);
      return;
    }

    this.setStatus(res, 303);
    this.setHeader(res, 'Location', url);
    res.send('');
  }
}
