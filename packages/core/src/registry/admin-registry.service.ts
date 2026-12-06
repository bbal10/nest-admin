import 'reflect-metadata';
import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { BaseAdmin } from '../base-admin';
import {
  ADMIN_ADAPTER,
  ADMIN_MODEL_METADATA,
  ADMIN_MODULE_OPTIONS,
  RESERVED_ADMIN_SLUGS,
} from '../constants';
import { applySmartDefaults } from '../engine/smart-defaults';
import { mergeEjectedAdmin } from '../engine/smart-merge';
import type {
  AdminAdapter,
  RawResourceSchema,
} from '../interfaces/adapter.interface';
import type { AdminModuleOptions } from '../interfaces/options.interface';
import type { ResolvedResource } from '../interfaces/resource.interface';

function matchesTarget(
  raw: RawResourceSchema,
  filter: string | Function,
): boolean {
  if (typeof filter === 'string') {
    return (
      raw.slug === filter ||
      raw.modelName === filter ||
      raw.slug.toLowerCase() === filter.toLowerCase() ||
      raw.modelName.toLowerCase() === filter.toLowerCase()
    );
  }
  return raw.target === filter || raw.modelName === filter.name;
}

interface DiscoveredAdminEntry {
  target: Function | string;
  instance: BaseAdmin<any>;
}

@Injectable()
export class AdminRegistryService implements OnModuleInit {
  private readonly logger = new Logger(AdminRegistryService.name);
  private resources = new Map<string, ResolvedResource>();
  private initialized = false;

  constructor(
    @Inject(ADMIN_MODULE_OPTIONS)
    private readonly options: AdminModuleOptions,
    @Inject(ADMIN_ADAPTER)
    private readonly adapter: AdminAdapter,
    @Optional()
    @Inject(DiscoveryService)
    private readonly discoveryService?: DiscoveryService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.assertProductionSecurity();

    const startTime = performance.now();
    const rawSchemas = await this.adapter.introspect();
    const ejectedAdmins = this.discoverEjectedAdmins();
    const autoDiscoverAll = this.options.autoDiscoverAll ?? true;

    const nextMap = new Map<string, ResolvedResource>();

    for (const raw of rawSchemas) {
      const ejected = ejectedAdmins.find((entry) =>
        matchesTarget(raw, entry.target),
      );

      if (!this.shouldIncludeResource(raw, autoDiscoverAll, Boolean(ejected))) {
        continue;
      }

      if (RESERVED_ADMIN_SLUGS.has(raw.slug)) {
        this.logger.warn(
          `Resource "${raw.modelName}" memakai slug tercadang "${raw.slug}" dan dilewati.`,
        );
        continue;
      }

      if (nextMap.has(raw.slug)) {
        this.logger.warn(
          `Duplikat slug resource "${raw.slug}" untuk model "${raw.modelName}" dilewati.`,
        );
        continue;
      }

      const defaults = applySmartDefaults(raw);
      const resolved = ejected
        ? mergeEjectedAdmin(defaults, ejected.instance)
        : defaults;

      nextMap.set(resolved.slug, Object.freeze(resolved));
    }

    this.resources = nextMap;
    this.initialized = true;

    const elapsedMs = (performance.now() - startTime).toFixed(1);
    this.logger.log(
      `AdminRegistry initialized (${this.adapter.name}): ${this.resources.size} resources discovered (${ejectedAdmins.length} ejected) in ${elapsedMs}ms.`,
    );
  }

  private discoverEjectedAdmins(): DiscoveredAdminEntry[] {
    if (!this.discoveryService) return [];

    const discovered: DiscoveredAdminEntry[] = [];
    for (const wrapper of this.discoveryService.getProviders()) {
      const { metatype, instance } = wrapper;
      if (!metatype || !instance) continue;
      if (!(instance instanceof BaseAdmin)) continue;

      const target = Reflect.getMetadata(ADMIN_MODEL_METADATA, metatype) as
        | Function
        | string
        | undefined;
      if (!target) continue;

      discovered.push({ target, instance });
    }
    return discovered;
  }

  private assertProductionSecurity(): void {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) return;

    const hasGuards = (this.options.guards?.length ?? 0) > 0;
    const hasAuth = typeof this.options.auth?.authenticate === 'function';
    const allowUnauth = this.options.allowUnauthenticatedInProduction === true;

    if (!hasGuards && !hasAuth && !allowUnauth) {
      throw new Error(
        '[NestAdmin] Fail-Safe Production Guard: AdminModule tidak boleh dijalankan di NODE_ENV=production tanpa `guards` atau `auth.authenticate`. ' +
          'Tambahkan guard/autentikasi atau setel `allowUnauthenticatedInProduction: true` secara eksplisit jika memang disengaja.',
      );
    }

    if (
      hasAuth &&
      (!this.options.auth?.cookieSecret ||
        this.options.auth.cookieSecret.length < 32)
    ) {
      throw new Error(
        '[NestAdmin] `auth.cookieSecret` wajib diisi minimal 32 karakter saat mode autentikasi bawaan aktif di produksi.',
      );
    }
  }

  private shouldIncludeResource(
    raw: RawResourceSchema,
    autoDiscoverAll: boolean,
    hasEjectedAdmin: boolean,
  ): boolean {
    if (!autoDiscoverAll && !hasEjectedAdmin) {
      return false;
    }

    const { includeResources, excludeResources } = this.options;

    if (!hasEjectedAdmin && includeResources && includeResources.length > 0) {
      const included = includeResources.some((item) =>
        matchesTarget(raw, item),
      );
      if (!included) return false;
    }

    if (excludeResources && excludeResources.length > 0) {
      const excluded = excludeResources.some((item) =>
        matchesTarget(raw, item),
      );
      if (excluded) return false;
    }

    return true;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  getAll(): ResolvedResource[] {
    return Array.from(this.resources.values());
  }

  getBySlug(slug: string): ResolvedResource | undefined {
    return this.resources.get(slug);
  }

  has(slug: string): boolean {
    return this.resources.has(slug);
  }
}
