import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';

function extractCookies(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}

function mergeCookies(existing: string, incoming: string): string {
  const map = new Map<string, string>();
  for (const src of [existing, incoming]) {
    for (const part of src.split(';')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) map.set(trimmed.slice(0, idx), trimmed.slice(idx + 1));
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function extractCsrfFromHtml(html: string): string {
  const inputMatch = html.match(/name="_csrf"\s+value="([^"]+)"/);
  if (inputMatch) return inputMatch[1];
  const headerMatch = html.match(/X-CSRF-Token&quot;:&quot;([^&]+)&quot;/);
  return headerMatch?.[1] ?? '';
}

describe('Playground Fastify E2E (Auth, CSRF, Form Body Auto-Parser, SSR, HTMX, XSS)', () => {
  let app: NestFastifyApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    // Tanpa @fastify/cookie & tanpa @fastify/formbody (ADR-001 & ADR-005)
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.listen(0, '127.0.0.1');
    baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('serves static assets with ETag and 304 support without auth', async () => {
    const cssRes = await fetch(`${baseUrl}/admin/_assets/admin.css`);
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get('content-type')).toContain('text/css');
    const etag = cssRes.headers.get('etag');
    expect(etag).toBeTruthy();

    const notModified = await fetch(`${baseUrl}/admin/_assets/admin.css`, {
      headers: { 'If-None-Match': etag! },
    });
    expect(notModified.status).toBe(304);

    const jsRes = await fetch(`${baseUrl}/admin/_assets/admin.js`);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('content-type')).toContain('javascript');
  });

  it('redirects unauthenticated requests to /admin/login and supports full login + CRUD + XSS escaping', async () => {
    // 1. Unauthenticated redirect
    const unauth = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    expect(unauth.status).toBe(303);
    expect(unauth.headers.get('location')).toBe('/admin/login');

    // 2. Get login page & CSRF cookie
    const loginPage = await fetch(`${baseUrl}/admin/login`);
    expect(loginPage.status).toBe(200);
    let cookies = extractCookies(loginPage);
    const loginHtml = await loginPage.text();
    const csrf = extractCsrfFromHtml(loginHtml);
    expect(csrf).toBeTruthy();

    // 3. Reject POST login without CSRF
    const badCsrf = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        email: 'admin@example.com',
        password: 'secret123',
      }),
    });
    expect(badCsrf.status).toBe(403);

    // 4. Valid login (auto-parsed form body in Fastify!)
    const loginRes = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookies,
      },
      body: new URLSearchParams({
        _csrf: csrf,
        email: 'admin@example.com',
        password: 'secret123',
      }),
    });
    expect(loginRes.status).toBe(303);
    cookies = mergeCookies(cookies, extractCookies(loginRes));

    // 5. Authenticated Dashboard
    const dashRes = await fetch(`${baseUrl}/admin`, {
      headers: { Cookie: cookies },
    });
    expect(dashRes.status).toBe(200);
    const dashHtml = await dashRes.text();
    expect(dashHtml).toContain('Fastify Admin');
    expect(dashHtml).toContain('Organization');

    // 6. Create Organization with XSS payload via HTMX
    const createRes = await fetch(`${baseUrl}/admin/organizations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookies,
        'HX-Request': 'true',
        'X-CSRF-Token': csrf,
      },
      body: new URLSearchParams({
        name: '<script>alert("xss")</script>Acme',
      }),
    });
    expect(createRes.status).toBe(200);
    expect(createRes.headers.get('hx-redirect')).toBe('/admin/organizations');

    // 7. List View partial (HX-Request: true) escapes XSS payload (ADR-002)
    const listPartial = await fetch(`${baseUrl}/admin/organizations`, {
      headers: { Cookie: cookies, 'HX-Request': 'true' },
    });
    expect(listPartial.status).toBe(200);
    const listHtml = await listPartial.text();
    expect(listHtml).toContain('id="na-table-container"');
    expect(listHtml).not.toContain('<!doctype html>');
    expect(listHtml).not.toContain('<script>alert("xss")</script>');
    expect(listHtml).toContain('&lt;script>alert(&#34;xss&#34;)&lt;/script>Acme');

    // 8. Relation search endpoint
    const relRes = await fetch(`${baseUrl}/admin/_relations/organizations?q=acme`, {
      headers: { Cookie: cookies },
    });
    expect(relRes.status).toBe(200);
    expect(await relRes.text()).toContain('Acme');
  });
});
