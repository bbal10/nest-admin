import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminRegistryService } from '@nestadmin/core';
import { MailService } from './admin/user.admin';
import { AppModule } from './app.module';

function extractCookies(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}

function extractCsrfFromHtml(html: string): string {
  const inputMatch = html.match(/name="_csrf"\s+value="([^"]+)"/);
  if (inputMatch) return inputMatch[1];
  const headerMatch = html.match(
    /X-CSRF-Token(?:&quot;|&#34;):(?:&quot;|&#34;)([^&"]+)(?:&quot;|&#34;)/,
  );
  return headerMatch?.[1] ?? '';
}

describe('Playground Express Zero-Config & HTTP E2E', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('auto-discovers entities and masks sensitive fields', () => {
    const registry = app.get(AdminRegistryService);
    expect(registry.isInitialized()).toBe(true);

    const slugs = registry.getAll().map((r) => r.slug);
    expect(slugs).toContain('users');
    expect(slugs).toContain('organizations');

    const userRes = registry.getBySlug('users')!;
    expect(userRes.group).toBe('User Management');
    expect(userRes.excludeFields).toContain('passwordHash');
    expect(userRes.listDisplay).toEqual(['id', 'email', 'name', 'statusBadge']);
    expect(userRes.searchFields).toEqual(['email', 'name']);
    expect(userRes.displayColumns.has('statusBadge')).toBe(true);
    expect(userRes.actions.has('resendVerification')).toBe(true);
  });

  it('supports full SSR Dashboard, List (@AdminDisplay), Create (beforeCreate hook), @AdminAction with DI, Edit, Delete, and CSRF protection on Express', async () => {
    // 1. Dashboard SSR
    const dashRes = await fetch(`${baseUrl}/admin`);
    expect(dashRes.status).toBe(200);
    const cookies = extractCookies(dashRes);
    const dashHtml = await dashRes.text();
    const csrf = extractCsrfFromHtml(dashHtml);
    expect(dashHtml).toContain('Playground Admin');
    expect(dashHtml).toContain('User Management');
    expect(csrf).toBeTruthy();

    // 2. Reject POST without CSRF
    const noCsrf = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'a@b.com', name: 'A' }),
    });
    expect(noCsrf.status).toBe(403);

    // 3. Create User via HTMX (tests beforeCreate lowercase hook!)
    const createRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookies,
        'HX-Request': 'true',
        'X-CSRF-Token': csrf,
      },
      body: new URLSearchParams({
        email: '  ALICE@EXAMPLE.COM  ',
        name: 'Alice',
        isActive: 'true',
      }),
    });
    expect(createRes.status).toBe(200);
    expect(createRes.headers.get('hx-redirect')).toBe('/admin/users');

    // 4. List View shows lowercased email, @AdminDisplay badge ("Active"), hides passwordHash
    const listRes = await fetch(`${baseUrl}/admin/users`, {
      headers: { Cookie: cookies },
    });
    expect(listRes.status).toBe(200);
    const listHtml = await listRes.text();
    expect(listHtml).toContain('alice@example.com');
    expect(listHtml).toContain('Active');
    expect(listHtml).toContain('Resend Verification');
    expect(listHtml).not.toContain('changeme');

    // 5. Execute custom @AdminAction (verifies NestJS DI MailService invocation!)
    const actionRes = await fetch(
      `${baseUrl}/admin/users/actions/resendVerification`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: cookies,
          'HX-Request': 'true',
          'X-CSRF-Token': csrf,
        },
        body: new URLSearchParams({ 'ids[]': '1' }),
      },
    );
    expect(actionRes.status).toBe(200);
    expect(actionRes.headers.get('hx-trigger')).toContain(
      'Sent verification to 1 user(s).',
    );
    const mailService = app.get(MailService);
    expect(mailService.sentTo).toEqual(['alice@example.com']);

    // 5. Update User via HTMX
    const updateRes = await fetch(`${baseUrl}/admin/users/1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookies,
        'HX-Request': 'true',
        'X-CSRF-Token': csrf,
      },
      body: new URLSearchParams({
        email: 'alice@example.com',
        name: 'Alice Updated',
        isActive: 'true',
      }),
    });
    expect(updateRes.status).toBe(200);
    expect(await updateRes.text()).toContain('Alice Updated');

    // 6. Delete User via HTMX
    const delRes = await fetch(`${baseUrl}/admin/users/1`, {
      method: 'DELETE',
      headers: {
        Cookie: cookies,
        'HX-Request': 'true',
        'X-CSRF-Token': csrf,
      },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.headers.get('hx-trigger')).toContain('deleted');
  });
});
