# Arsitektur & ADR: `@nestadmin` (v0.1 MVP)

> Dokumen arsitektur teknis untuk library panel admin native NestJS (**Zero-Config + Progressive Eject**).
> Target stack: NestJS v10/v11, TypeScript, `@kitajs/html` (SSR TSX) + HTMX + Alpine.js + pre-compiled Tailwind CSS v4, Express & Fastify parity.

---

## 1. Tujuan & Batasan MVP (v0.1)

### Tujuan Utama
- **Zero-Config Instant Start (< 2 menit):** Pasang `AdminModule.forRoot(...)` dan seluruh entity ORM langsung tersedia di `/admin` dengan proteksi *sensitive masking*, *smart default columns*, dan *smart searchable fields*.
- **Progressive Eject:** User hanya perlu membuat file `*.admin.ts` (`@Admin(Entity)` + `extends BaseAdmin<T>`) untuk resource yang membutuhkan kustomisasi, tetap dengan dukungan penuh NestJS DI.
- **Zero Runtime Bundler & Dual Format:** Build CJS + ESM (`tsup`), tanpa Vite/Webpack di proyek user.
- **Adapter-Agnostic HTTP:** Identik di Express dan Fastify tanpa mewajibkan middleware tambahan (`cookie-parser`, `@fastify/cookie`, `@fastify/formbody`, `serve-static`).

### Non-Goals v0.1
- Bukan headless CMS multi-tenant / page builder.
- Belum mendukung inline nested form untuk `OneToMany` kompleks (fokus pada `ManyToOne` & `OneToOne` via async searchable select).
- ORM utama v0.1: **`@nestadmin/typeorm`** (kontrak `AdminAdapter` tetap agnostik untuk Prisma/Drizzle pasca-v0.1).

---

## 2. Diagram Arsitektur High-Level

```mermaid
graph TD
    Browser["Browser (HTMX + Alpine.js)"] -->|HTTP / HX-Request| HostApp["Host NestJS App (Express / Fastify)"]

    subgraph NestAdminCore ["@nestadmin/core"]
        HostApp --> AdminCtrl["Admin Controllers\n(Dynamic Subclass Factory)"]
        AdminCtrl --> HttpHelper["HttpAdapterHelper\n(Cookie, Form Body, Redirect, ETag)"]
        AdminCtrl --> SecLayer["Security Layer\n(Fail-Safe Guard, Session/Custom Guard, CSRF)"]
        AdminCtrl --> CoreSvc["AdminCoreService\n(Coercion, Whitelist Sanitizer, Hooks)"]
        AdminCtrl --> Renderer["SSR Renderer (@kitajs/html)\n+ SafeHtml Escape Boundary"]
        CoreSvc --> Registry["AdminRegistryService\n(Frozen Map<slug, ResolvedResource>)"]
    end

    subgraph BootPipeline ["onModuleInit() Pipeline"]
        Adapter["AdminAdapter\n(@nestadmin/typeorm)"] -->|introspect()| SmartDef["Smart Defaults Engine"]
        Discovery["NestJS DiscoveryService\n(@Admin + BaseAdmin)"] --> Merger["Smart Merge (Precedence)"]
        SmartDef --> Merger
        Merger --> Registry
    end

    CoreSvc -->|CRUD / findByIds / searchRelation| Adapter
    Adapter --> DB[("Database")]
```

---

## 3. Struktur Monorepo

```text
nest-admin/
├── docs/
│   └── architecture.md
├── packages/
│   ├── core/                 # @nestadmin/core
│   └── adapter-typeorm/      # @nestadmin/typeorm
├── apps/
│   └── playground-express/   # NestJS Express + TypeORM dogfooding & verification
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```

---

## 4. Pipeline Resolusi Zero-Config + Eject

Saat `AdminRegistryService.onModuleInit()` berjalan:

1. **Introspect:** `adapter.introspect()` membaca metadata entity ORM dan menghasilkan `RawResourceSchema[]`. Tabel tanpa single primary key (misalnya join table dengan composite PK) di-skip dengan warning log yang jelas.
2. **Filter:** Terapkan `autoDiscoverAll`, `includeResources`, dan `excludeResources`. Guard terhadap collision slug internal (`_assets`, `_relations`, `login`, `logout`).
3. **Apply Smart Defaults:** Fungsi murni `applySmartDefaults(raw)`:
   - Menyembunyikan kolom sensitif (`/password|pass|hash|secret|token|salt|apikey/i`).
   - Memilih maksimal 6 kolom `listDisplay` (prioritas: PK, identitas teks, status/boolean, `createdAt`).
   - Mengisi `searchFields` dari kolom string cocok pola `/name|email|title|slug|username|code/i`.
   - Menandai kolom non-editable (`isEditable === false` atau PK auto-generated) sebagai `readonlyFields`.
4. **Discover Ejected Admins (Fase 3):** `DiscoveryService` memindai provider berdekorator `@Admin(Target)` yang mewarisi `BaseAdmin`.
5. **Smart Merge (Precedence):** Properti eksplisit pada class `*Admin` menimpa smart defaults; daftar `fields` tetap berasal dari metadata ORM terbaru (auto-sync) dikurangi `excludeFields`.
6. **Freeze Registry:** Cache `Map<slug, ResolvedResource>` di memori agar runtime tidak mengulang introspection.

---

## 5. Kontrak Inti (`AdminAdapter` & Sanitization)

- `AdminAdapter` menyertakan:
  - `introspect()`
  - `findMany(slug, query)` — mendukung eager/join projection untuk `relation.displayField` guna mencegah N+1 query di List View.
  - `findOne(slug, id)`
  - `findByIds(slug, ids)` — untuk mengeksekusi `@AdminAction` tanpa N+1 query.
  - `searchRelation(targetSlug, query, limit?)`
  - `create(slug, payload)`
  - `update(slug, id, payload)`
  - `deleteMany(slug, ids)`
  - `validate?(slug, payload, mode)`
- **Mass Assignment Protection & Coercion:** Sebelum `adapter.create()` / `adapter.update()`, `AdminPayloadSanitizer` menyaring field hanya yang terdaftar di `ResolvedResource.fields` dengan `isEditable === true` (bukan `excludeFields` / `readonlyFields`) sekaligus melakukan *schema-aware coercion* dari nilai form HTML (`string` -> `boolean`, `number`, `Date`, `json`, `"" -> null` untuk field nullable).

---

## 6. Architecture Decision Records (ADRs)

### ADR-001: Isolasi Response Admin via `HttpAdapterHelper` + `@Res()`
- **Status:** Accepted
- **Konteks:** Aplikasi host NestJS sering memasang global `TransformInterceptor` (membungkus response ke JSON) dan berbeda implementasi antara Express dan Fastify.
- **Keputusan:** Semua endpoint admin mengirim response (HTML, redirect, `HX-Redirect`, `Set-Cookie`, static assets) lewat `HttpAdapterHelper` dengan `@Res()`, `AdminExceptionFilter` lokal, dan parsing cookie langsung dari `req.headers.cookie`. Aset statis dimuat ke memori sekali saat boot beserta `ETag`.
- **Alternatif:** Return string langsung dari controller (rusak oleh global interceptor); mewajibkan `cookie-parser` / `@fastify/cookie` (melanggar Zero-Config).
- **Trade-off:** Sedikit boilerplate pada controller internal, namun menjamin paritas Express/Fastify dan bebas konflik dengan global interceptor host.

### ADR-002: Explicit Escape Boundary di `@kitajs/html`
- **Status:** Accepted
- **Konteks:** `@kitajs/html` tidak melakukan auto-escaping secara default, sehingga data mentah database berisiko XSS.
- **Keputusan:** Seluruh nilai primitif dari DB wajib melalui `escapeHtml()` di renderer; hanya branded type `SafeHtml` (dibuat lewat helper `ui.*` terverifikasi) yang boleh dirender sebagai raw HTML.
- **Alternatif:** Mengganti ke template engine lain seperti Eta/Nunjucks (kehilangan full TSX type-safety).
- **Trade-off:** Disiplin ekstra saat membangun komponen UI internal, tetapi aman dari XSS secara struktural dan sangat cepat.

### ADR-003: Adapter DI Provider Pattern (`TypeOrmAdapter.create()`)
- **Status:** Accepted
- **Konteks:** `TypeOrmAdapter` membutuhkan `DataSource` dari NestJS DI container yang belum tersedia secara sinkron saat `AdminModule.forRoot()` dipanggil.
- **Keputusan:** `AdminModuleOptions.adapter` menerima instance `AdminAdapter` **atau** `AdminAdapterProvider` (descriptor DI seperti `TypeOrmAdapter.create()` yang otomatis meng-inject `DataSource` via token NestJS).
- **Alternatif:** Memaksa semua pengguna memakai `AdminModule.forRootAsync()` (mengurangi ergonomis Zero-Config).
- **Trade-off:** Sedikit tambahan logika registrasi provider di `DynamicModule`, namun menjaga `AdminModule.forRoot()` tetap 1 baris.

### ADR-004: Static Top-Level `path` pada `forRootAsync` + Controller Subclass Factory
- **Status:** Accepted
- **Konteks:** NestJS membaca `PATH_METADATA` controller saat registrasi modul sebelum `useFactory` asinkron dieksekusi.
- **Keputusan:** Properti `path` diletakkan di top-level `forRoot` maupun `forRootAsync` (default `'/admin'`). Controller di-generate via subclass factory berdekorator `@Controller(normalizedPath)` agar terisolasi antar instance/test.
- **Alternatif:** Memutasi metadata class tunggal secara global (rawan konflik di unit test) atau memasang middleware manual (kehilangan integrasi native Guard/Filter NestJS).
- **Trade-off:** `path` tidak bisa dimuat secara async dari DB, tetapi selalu dapat dibaca dari `process.env`.

### ADR-005: Auto-Register Form-Body Parser Ringan di Fastify
- **Status:** Accepted
- **Konteks:** Fastify tidak mem-parse `application/x-www-form-urlencoded` secara default tanpa `@fastify/formbody`.
- **Keputusan:** Saat `onModuleInit()`, jika HTTP adapter adalah Fastify dan `!fastify.hasContentTypeParser('application/x-www-form-urlencoded')`, daftarkan parser ringan berbasis `URLSearchParams` (zero-dep, batas aman 1MB, dukungan array `field[]`). Jika host sudah memasang `@fastify/formbody`, tidak ditimpa.
- **Alternatif:** Mewajibkan user Fastify menginstal `@fastify/formbody` manual (merusak pengalaman Zero-Config).
- **Trade-off:** Tidak mendukung nested object syntax kompleks (`a[b][c]`), namun sepenuhnya cukup untuk form flat v0.1.

### ADR-006: Stateless Encrypted Session Cookie + Signed Double-Submit CSRF
- **Status:** Accepted
- **Konteks:** Autentikasi bawaan harus berjalan tanpa infrastruktur eksternal (Redis/DB session table) namun tetap aman di produksi.
- **Keputusan:** Session disimpan di cookie terenkripsi AES-256-GCM (`HttpOnly`, `SameSite=Lax`, `Secure` di prod) dengan key dari `cookieSecret` (min 32 char). Mutasi dilindungi Signed Double-Submit CSRF token yang disuntikkan SSR ke `hx-headers` dan hidden input form.
- **Alternatif:** In-memory session store (gagal di multi-instance) atau DB session table (butuh migrasi skema).
- **Trade-off:** Logout tidak melakukan *server-side revocation* sebelum TTL habis; gunakan TTL pendek atau custom `guards` untuk kebutuhan enterprise.
