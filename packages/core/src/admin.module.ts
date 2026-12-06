import { DynamicModule, Module, Provider } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { AdminAssetsService } from './assets/admin-assets.service';
import {
  ADMIN_ADAPTER,
  ADMIN_BASE_PATH,
  ADMIN_MODULE_OPTIONS,
  DEFAULT_ADMIN_PATH,
} from './constants';
import { createAdminControllers } from './controllers/admin-controllers.factory';
import { AdminCoreService } from './engine/admin-core.service';
import { FastifyFormBodyRegistrar } from './http/fastify-formbody.registrar';
import { isAdapterProvider } from './interfaces/adapter.interface';
import type {
  AdminModuleAsyncOptions,
  AdminModuleOptions,
} from './interfaces/options.interface';
import { AdminRegistryService } from './registry/admin-registry.service';
import { AdminSecurityGuard } from './security/admin-auth.guard';
import { AdminExceptionFilter } from './security/admin-exception.filter';
import { AdminRateLimiter } from './security/admin-rate-limiter';
import { AdminSessionService } from './security/admin-session.service';

export function normalizeAdminPath(path?: string): string {
  const raw = (path ?? DEFAULT_ADMIN_PATH).trim();
  if (!raw || raw === '/') return DEFAULT_ADMIN_PATH;
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.replace(/\/+$/, '');
}

const SHARED_CORE_PROVIDERS: Provider[] = [
  FastifyFormBodyRegistrar,
  AdminAssetsService,
  AdminSessionService,
  AdminRateLimiter,
  AdminExceptionFilter,
  AdminSecurityGuard,
  AdminRegistryService,
  AdminCoreService,
];

@Module({})
export class AdminModule {
  static forRoot(options: AdminModuleOptions): DynamicModule {
    const normalizedPath = normalizeAdminPath(options.path);

    const adapterProvider: Provider = isAdapterProvider(options.adapter)
      ? {
          provide: ADMIN_ADAPTER,
          inject: options.adapter.inject,
          useFactory: options.adapter.useFactory,
        }
      : {
          provide: ADMIN_ADAPTER,
          useValue: options.adapter,
        };

    const providers: Provider[] = [
      { provide: ADMIN_BASE_PATH, useValue: normalizedPath },
      { provide: ADMIN_MODULE_OPTIONS, useValue: options },
      adapterProvider,
      ...(options.resources ?? []),
      ...SHARED_CORE_PROVIDERS,
    ];

    return {
      module: AdminModule,
      imports: [DiscoveryModule],
      controllers: createAdminControllers(normalizedPath),
      providers,
      exports: [
        ADMIN_BASE_PATH,
        ADMIN_MODULE_OPTIONS,
        ADMIN_ADAPTER,
        AdminRegistryService,
        AdminCoreService,
      ],
    };
  }

  static forRootAsync(options: AdminModuleAsyncOptions): DynamicModule {
    const normalizedPath = normalizeAdminPath(options.path);

    const providers: Provider[] = [
      { provide: ADMIN_BASE_PATH, useValue: normalizedPath },
      {
        provide: ADMIN_MODULE_OPTIONS,
        inject: options.inject ?? [],
        useFactory: async (...args: any[]): Promise<AdminModuleOptions> => {
          const resolved = await options.useFactory(...args);
          return { ...resolved, path: normalizedPath };
        },
      },
      {
        provide: ADMIN_ADAPTER,
        inject: [ADMIN_MODULE_OPTIONS],
        useFactory: (moduleOptions: AdminModuleOptions) => {
          if (isAdapterProvider(moduleOptions.adapter)) {
            throw new Error(
              '[NestAdmin] Di dalam `AdminModule.forRootAsync()`, kembalikan instance adapter secara langsung (misal `new TypeOrmAdapter(dataSource)`), bukan `TypeOrmAdapter.create()`.',
            );
          }
          return moduleOptions.adapter;
        },
      },
      ...(options.resources ?? []),
      ...SHARED_CORE_PROVIDERS,
    ];

    return {
      module: AdminModule,
      imports: [DiscoveryModule, ...(options.imports ?? [])],
      controllers: createAdminControllers(normalizedPath),
      providers,
      exports: [
        ADMIN_BASE_PATH,
        ADMIN_MODULE_OPTIONS,
        ADMIN_ADAPTER,
        AdminRegistryService,
        AdminCoreService,
      ],
    };
  }
}
