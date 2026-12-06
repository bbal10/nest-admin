# Production Deployment Checklist (`@nestadmin`)

Sebelum menjalankan `@nestadmin` di environment `NODE_ENV=production`, pastikan semua poin berikut terpenuhi:

## 1. Autentikasi & Secret (Wajib)
`AdminModule` memiliki **Fail-Safe Production Guard** dan akan menolak boot di `NODE_ENV=production` jika tidak ada `guards` maupun `auth.authenticate`.

- **Built-in Session Auth:**
  - Set `auth.cookieSecret` dari environment variable (minimal **32 karakter acak**, misal `openssl rand -hex 32`).
  - Pastikan aplikasi berjalan di balik HTTPS agar cookie `Secure` + `HttpOnly` + `SameSite=Lax` bekerja optimal.
  - Jika berada di balik reverse proxy (Nginx, Cloudflare, ALB), aktifkan `trust proxy` pada Express (`app.set('trust proxy', 1)`) atau Fastify (`new FastifyAdapter({ trustProxy: true })`) agar rate-limiter login membaca IP klien yang akurat.
- **Custom Guard / RBAC:**
  - Gunakan `guards: [JwtAuthGuard, RolesGuard]` jika ingin mengintegrasikan RBAC/SSO perusahaan.

## 2. Global Prefix & Versioning NestJS
Jika host app memakai `app.setGlobalPrefix('api')`, kecualikan path admin agar tetap bisa diakses di `/admin`:

```ts
app.setGlobalPrefix('api', {
  exclude: ['admin', 'admin/(.*)'],
});
```

## 3. Verifikasi Pre-Deploy
Jalankan perintah berikut pada pipeline CI/CD proyek Anda:

```bash
npx @nestadmin/cli doctor
```

Pastikan tidak ada peringatan `Admin Registry Sync` maupun `Production Security`.

## 4. Proteksi Bawaan yang Aktif Otomatis
- **Security Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Cache-Control: no-store` pada semua halaman HTML admin.
- **Error Sanitization:** `AdminExceptionFilter` menyembunyikan pesan error internal HTTP 500 saat `NODE_ENV=production`.
- **CSRF Protection:** Signed Double-Submit Cookie aktif pada semua `POST`/`PUT`/`PATCH`/`DELETE`.
- **Brute-Force Protection:** Rate-limiter login otomatis memblokir (HTTP 429) setelah 10 kali gagal per kombinasi IP + email dalam jendela 15 menit.
- **Mass Assignment & Bulk Safety:** Whitelist hanya `editableFields` + batas maksimal 500 ID per operasi bulk.
