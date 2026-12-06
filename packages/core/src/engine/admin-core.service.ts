import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ADMIN_ADAPTER } from '../constants';
import { sanitizeAndCoercePayload } from './payload-sanitizer';
import type {
  AdminAdapter,
  ListQueryOptions,
} from '../interfaces/adapter.interface';
import type {
  ActionResult,
  AdminRequestContext,
  ResolvedResource,
} from '../interfaces/resource.interface';
import { AdminRegistryService } from '../registry/admin-registry.service';

export interface DashboardResourceStat {
  resource: ResolvedResource;
  total: number;
}

export interface MutationResult {
  ok: boolean;
  record?: Record<string, unknown>;
  errors: Record<string, string[]>;
}

const EMPTY_CTX: AdminRequestContext = { headers: {} };
const MAX_BULK_IDS = 500;

function coerceFilters(
  resource: ResolvedResource,
  rawFilters?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!rawFilters) return undefined;
  const fieldMap = new Map(resource.fields.map((f) => [f.name, f]));
  const coerced: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(rawFilters)) {
    if (val === undefined || val === '') continue;
    const field = fieldMap.get(key);
    if (!field) continue;

    if (field.type === 'boolean') {
      const norm = String(val).toLowerCase().trim();
      if (norm === 'true' || norm === '1') coerced[key] = true;
      else if (norm === 'false' || norm === '0') coerced[key] = false;
    } else if (field.type === 'number') {
      const n = Number(val);
      if (!Number.isNaN(n)) coerced[key] = n;
    } else {
      coerced[key] = val;
    }
  }
  return coerced;
}

@Injectable()
export class AdminCoreService {
  constructor(
    @Inject(AdminRegistryService)
    private readonly registry: AdminRegistryService,
    @Inject(ADMIN_ADAPTER) private readonly adapter: AdminAdapter,
  ) {}

  getResources(): ResolvedResource[] {
    return this.registry.getAll();
  }

  getResourceOrThrow(slug: string): ResolvedResource {
    const resource = this.registry.getBySlug(slug);
    if (!resource) {
      throw new NotFoundException(`Resource "${slug}" tidak ditemukan.`);
    }
    return resource;
  }

  async getDashboardStats(): Promise<DashboardResourceStat[]> {
    const resources = this.registry.getAll();
    const stats = await Promise.all(
      resources.map(async (resource) => {
        const { total } = await this.adapter.findMany(resource.slug, {
          page: 1,
          perPage: 1,
        });
        return { resource, total };
      }),
    );
    return stats;
  }

  async list(
    slug: string,
    query: Partial<ListQueryOptions>,
  ): Promise<{
    resource: ResolvedResource;
    items: Record<string, unknown>[];
    total: number;
    page: number;
    perPage: number;
    sortBy: string;
    sortOrder: 'ASC' | 'DESC';
  }> {
    const resource = this.getResourceOrThrow(slug);
    const page = Math.max(1, Number(query.page) || 1);
    const perPage = Math.max(1, Math.min(200, Number(query.perPage) || resource.perPage));
    const sortBy = query.sortBy || resource.defaultSort?.field || resource.primaryKey;
    const sortOrder =
      query.sortOrder === 'ASC' || query.sortOrder === 'DESC'
        ? query.sortOrder
        : (resource.defaultSort?.order ?? 'DESC');

    const { items, total } = await this.adapter.findMany(slug, {
      page,
      perPage,
      search: query.search,
      searchFields: resource.searchFields,
      sortBy,
      sortOrder,
      filters: coerceFilters(resource, query.filters),
    });

    return { resource, items, total, page, perPage, sortBy, sortOrder };
  }

  async getOne(slug: string, id: string | number): Promise<{
    resource: ResolvedResource;
    record: Record<string, unknown>;
  }> {
    const resource = this.getResourceOrThrow(slug);
    const record = await this.adapter.findOne(slug, id);
    if (!record) {
      throw new NotFoundException(`Record ${slug}#${id} tidak ditemukan.`);
    }
    return { resource, record };
  }

  async create(
    slug: string,
    rawBody: Record<string, unknown>,
    ctx: AdminRequestContext = EMPTY_CTX,
  ): Promise<MutationResult> {
    const resource = this.getResourceOrThrow(slug);
    const { payload, errors } = sanitizeAndCoercePayload(resource, rawBody);

    if (this.adapter.validate) {
      const adapterErrors = await this.adapter.validate(slug, payload, 'create');
      for (const [k, msgs] of Object.entries(adapterErrors)) {
        errors[k] = [...(errors[k] ?? []), ...msgs];
      }
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    try {
      const hook = resource.adminInstance?.beforeCreate;
      const finalPayload = hook
        ? ((await hook.call(resource.adminInstance, payload, ctx)) ?? payload)
        : payload;

      const record = await this.adapter.create(slug, finalPayload);

      if (resource.adminInstance?.afterCreate) {
        await resource.adminInstance.afterCreate(record, ctx);
      }

      return { ok: true, record, errors: {} };
    } catch (err) {
      return {
        ok: false,
        errors: { _form: [err instanceof Error ? err.message : String(err)] },
      };
    }
  }

  async update(
    slug: string,
    id: string | number,
    rawBody: Record<string, unknown>,
    ctx: AdminRequestContext = EMPTY_CTX,
  ): Promise<MutationResult> {
    const resource = this.getResourceOrThrow(slug);
    const { payload, errors } = sanitizeAndCoercePayload(resource, rawBody);

    if (this.adapter.validate) {
      const adapterErrors = await this.adapter.validate(slug, payload, 'update');
      for (const [k, msgs] of Object.entries(adapterErrors)) {
        errors[k] = [...(errors[k] ?? []), ...msgs];
      }
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    try {
      const hook = resource.adminInstance?.beforeUpdate;
      const finalPayload = hook
        ? ((await hook.call(resource.adminInstance, id, payload, ctx)) ?? payload)
        : payload;

      const record = await this.adapter.update(slug, id, finalPayload);

      if (resource.adminInstance?.afterUpdate) {
        await resource.adminInstance.afterUpdate(record, ctx);
      }

      return { ok: true, record, errors: {} };
    } catch (err) {
      return {
        ok: false,
        errors: { _form: [err instanceof Error ? err.message : String(err)] },
      };
    }
  }

  async deleteMany(
    slug: string,
    ids: (string | number)[],
    ctx: AdminRequestContext = EMPTY_CTX,
  ): Promise<number> {
    if (ids.length > MAX_BULK_IDS) {
      throw new BadRequestException(
        `Maksimal ${MAX_BULK_IDS} record dapat dihapus sekaligus.`,
      );
    }
    const resource = this.getResourceOrThrow(slug);
    if (resource.adminInstance?.beforeDelete) {
      await resource.adminInstance.beforeDelete(ids, ctx);
    }
    return this.adapter.deleteMany(slug, ids);
  }

  async executeAction(
    slug: string,
    actionName: string,
    ids: (string | number)[],
    ctx: AdminRequestContext = EMPTY_CTX,
  ): Promise<ActionResult> {
    if (ids.length > MAX_BULK_IDS) {
      throw new BadRequestException(
        `Maksimal ${MAX_BULK_IDS} record dapat diproses per aksi.`,
      );
    }
    const resource = this.getResourceOrThrow(slug);
    const action = resource.actions.get(actionName);
    if (!action) {
      throw new NotFoundException(
        `Action "${actionName}" tidak ditemukan pada resource "${slug}".`,
      );
    }

    const records = await this.adapter.findByIds(slug, ids);
    const result = await action.execute(records, ctx);
    return (
      result ?? {
        message: `${action.label} completed for ${records.length} record(s).`,
        variant: 'success',
      }
    );
  }

  async searchRelation(
    targetSlug: string,
    query: string,
    limit = 20,
  ): Promise<{ id: string | number; label: string }[]> {
    this.getResourceOrThrow(targetSlug);
    return this.adapter.searchRelation(targetSlug, query, limit);
  }
}
