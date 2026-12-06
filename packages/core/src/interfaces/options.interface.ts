import type {
  CanActivate,
  InjectionToken,
  ModuleMetadata,
  OptionalFactoryDependency,
  Type,
} from '@nestjs/common';
import type { BaseAdmin } from '../base-admin';
import type { AdminAdapterInput } from './adapter.interface';

export interface AdminUser {
  id: string | number;
  email: string;
  name?: string;
  role?: string;
}

export interface AdminAuthConfig {
  /** Verifikasi kredensial untuk form login bawaan */
  authenticate?: (
    email: string,
    password: string,
  ) => Promise<AdminUser | null>;
  /** Secret penandatangan/enkripsi session cookie & CSRF token (min 32 karakter) */
  cookieSecret?: string;
  /** Handler opsional untuk perintah CLI `nestadmin createsuperuser` */
  createSuperUser?: (input: {
    email: string;
    password: string;
  }) => Promise<void>;
}

export interface AdminModuleOptions {
  /** Base URL panel admin (default: '/admin') */
  path?: string;
  /** Judul branding pada sidebar dan title browser */
  title?: string;
  /** Instance adapter ORM atau DI provider descriptor (misal TypeOrmAdapter.create()) */
  adapter: AdminAdapterInput;
  /** Mode Zero-Config: tampilkan seluruh tabel ORM otomatis (default: true) */
  autoDiscoverAll?: boolean;
  /** Daftar class *Admin hasil eject */
  resources?: Type<BaseAdmin<any>>[];
  /** Whitelist resource untuk mode autoDiscoverAll */
  includeResources?: (string | Function)[];
  /** Blacklist resource untuk mode autoDiscoverAll */
  excludeResources?: (string | Function)[];
  /** Guard NestJS kustom yang diterapkan ke semua route admin */
  guards?: Type<CanActivate>[];
  /** Konfigurasi autentikasi session bawaan */
  auth?: AdminAuthConfig;
  /** Bypass proteksi fail-safe di produksi (default: false) */
  allowUnauthenticatedInProduction?: boolean;
  /** Tema warna awal (default: 'system') */
  defaultTheme?: 'system' | 'light' | 'dark';
}

/**
 * Sesuai ADR-004: `path` diletakkan di top-level (statis) agar registrasi
 * controller NestJS tetap deterministik sebelum `useFactory` asinkron selesai.
 */
export interface AdminModuleAsyncOptions
  extends Pick<ModuleMetadata, 'imports'> {
  /** Base URL panel admin (default: '/admin') */
  path?: string;
  /** Daftar class *Admin hasil eject yang didaftarkan sebagai provider */
  resources?: Type<BaseAdmin<any>>[];
  inject?: (InjectionToken | OptionalFactoryDependency)[];
  useFactory: (
    ...args: any[]
  ) => Promise<Omit<AdminModuleOptions, 'path'>> | Omit<AdminModuleOptions, 'path'>;
}
