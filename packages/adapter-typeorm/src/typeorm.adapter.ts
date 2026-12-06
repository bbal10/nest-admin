import { type InjectionToken, Logger } from '@nestjs/common';
import {
  type AdminAdapter,
  type AdminAdapterProvider,
  type FieldSchema,
  type FieldType,
  type ListQueryOptions,
  type RawResourceSchema,
  SEARCHABLE_FIELD_PATTERN,
  humanizeLabel,
} from '@nestadmin/core';
import { Brackets, DataSource, type EntityMetadata, In } from 'typeorm';

type ColumnMetadata = EntityMetadata['columns'][number];

function toSlug(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase();
}

function mapColumnType(col: ColumnMetadata): FieldType {
  if (col.enum && col.enum.length > 0) return 'enum';

  const type = col.type;
  if (type === Boolean || type === 'boolean' || type === 'bool' || type === 'tinyint') {
    return 'boolean';
  }
  if (
    type === Number ||
    type === 'int' ||
    type === 'integer' ||
    type === 'int2' ||
    type === 'int4' ||
    type === 'int8' ||
    type === 'bigint' ||
    type === 'smallint' ||
    type === 'float' ||
    type === 'double' ||
    type === 'decimal' ||
    type === 'numeric' ||
    type === 'real'
  ) {
    return 'number';
  }
  if (type === 'date') {
    return 'date';
  }
  if (
    type === Date ||
    type === 'datetime' ||
    type === 'timestamp' ||
    type === 'timestamptz' ||
    type === 'timestamp with time zone' ||
    type === 'timestamp without time zone'
  ) {
    return 'datetime';
  }
  if (type === 'json' || type === 'jsonb' || type === 'simple-json') {
    return 'json';
  }
  if (
    type === 'text' ||
    type === 'mediumtext' ||
    type === 'longtext' ||
    type === 'clob'
  ) {
    return 'text';
  }
  return 'string';
}

function pickDisplayField(meta: EntityMetadata): string {
  const stringCol = meta.columns.find((c) => {
    const mapped = mapColumnType(c);
    return mapped === 'string' && SEARCHABLE_FIELD_PATTERN.test(c.propertyName);
  });
  if (stringCol) return stringCol.propertyName;

  const anyStringCol = meta.columns.find((c) => mapColumnType(c) === 'string');
  if (anyStringCol) return anyStringCol.propertyName;

  return meta.primaryColumns[0]?.propertyName ?? 'id';
}

export class TypeOrmAdapter implements AdminAdapter {
  readonly name = 'typeorm';
  private readonly logger = new Logger(TypeOrmAdapter.name);
  private readonly slugToMetadata = new Map<string, EntityMetadata>();
  private readonly slugToDisplayField = new Map<string, string>();

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Factory DI untuk digunakan langsung di `AdminModule.forRoot({ adapter: TypeOrmAdapter.create() })`.
   * Meng-inject TypeORM `DataSource` secara otomatis dari container NestJS.
   */
  static create(dataSourceToken: InjectionToken = DataSource): AdminAdapterProvider {
    return {
      __nestAdminAdapterProvider: true,
      inject: [dataSourceToken],
      useFactory: (dataSource: DataSource) => new TypeOrmAdapter(dataSource),
    };
  }

  introspect(): RawResourceSchema[] {
    this.slugToMetadata.clear();
    this.slugToDisplayField.clear();

    const schemas: RawResourceSchema[] = [];

    for (const meta of this.dataSource.entityMetadatas) {
      if (meta.isJunction) {
        continue;
      }

      if (meta.primaryColumns.length !== 1) {
        this.logger.warn(
          `Entity "${meta.name}" memiliki ${meta.primaryColumns.length} primary key (butuh tepat 1). Dilewati dari auto-discovery.`,
        );
        continue;
      }

      const slug = toSlug(meta.tableName || meta.name);
      this.slugToMetadata.set(slug, meta);
      this.slugToDisplayField.set(slug, pickDisplayField(meta));
    }

    for (const [slug, meta] of this.slugToMetadata.entries()) {
      const primaryKey = meta.primaryColumns[0].propertyName;
      const uniqueColumns = new Set<string>();
      for (const u of meta.uniques) {
        if (u.columns.length === 1) {
          uniqueColumns.add(u.columns[0].propertyName);
        }
      }

      // Pemetaan foreign key column -> relation metadata (owning side)
      const fkToRelation = new Map<
        string,
        {
          propertyName: string;
          targetSlug: string;
          displayField: string;
          cardinality: 'many-to-one' | 'one-to-one';
        }
      >();

      for (const rel of meta.relations) {
        if (
          (rel.isManyToOne || (rel.isOneToOne && rel.isOwning)) &&
          rel.joinColumns.length === 1
        ) {
          const targetMeta = rel.inverseEntityMetadata;
          const targetSlug = toSlug(targetMeta.tableName || targetMeta.name);
          const fkProp = rel.joinColumns[0].propertyName;
          fkToRelation.set(fkProp, {
            propertyName: rel.propertyName,
            targetSlug,
            displayField: pickDisplayField(targetMeta),
            cardinality: rel.isManyToOne ? 'many-to-one' : 'one-to-one',
          });
        }
      }

      const fields: FieldSchema[] = [];

      for (const col of meta.columns) {
        const relInfo = fkToRelation.get(col.propertyName);
        const isAutoManaged =
          col.isGenerated ||
          col.isCreateDate ||
          col.isUpdateDate ||
          col.isDeleteDate ||
          col.isVersion;

        if (relInfo) {
          fields.push({
            name: col.propertyName,
            label: humanizeLabel(relInfo.propertyName),
            type: 'relation',
            isPrimary: col.isPrimary,
            isNullable: col.isNullable,
            isEditable: !isAutoManaged,
            isUnique: uniqueColumns.has(col.propertyName),
            relation: {
              targetSlug: relInfo.targetSlug,
              foreignKey: col.propertyName,
              displayField: relInfo.displayField,
              cardinality: relInfo.cardinality,
            },
          });
          continue;
        }

        const fieldType = mapColumnType(col);
        fields.push({
          name: col.propertyName,
          label: humanizeLabel(col.propertyName),
          type: fieldType,
          isPrimary: col.isPrimary,
          isNullable: col.isNullable,
          isEditable: !isAutoManaged,
          isUnique: uniqueColumns.has(col.propertyName),
          enumValues: col.enum
            ? col.enum.map((v) => String(v))
            : undefined,
        });
      }

      schemas.push({
        slug,
        modelName: meta.name,
        target: meta.target,
        primaryKey,
        fields,
      });
    }

    return schemas;
  }

  private getMetaOrThrow(slug: string): EntityMetadata {
    const meta = this.slugToMetadata.get(slug);
    if (!meta) {
      throw new Error(`[NestAdmin:TypeORM] Resource "${slug}" tidak ditemukan.`);
    }
    return meta;
  }

  private getOwningRelationNames(meta: EntityMetadata): string[] {
    return meta.relations
      .filter((rel) => rel.isManyToOne || (rel.isOneToOne && rel.isOwning))
      .map((rel) => rel.propertyName);
  }

  async findMany(
    slug: string,
    query: ListQueryOptions,
  ): Promise<{ items: Record<string, unknown>[]; total: number }> {
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const alias = 'entity';
    const qb = repo.createQueryBuilder(alias);

    // Eager-join owning relations untuk menghindari N+1 saat menampilkan label relasi di List View
    for (const relName of this.getOwningRelationNames(meta)) {
      qb.leftJoinAndSelect(`${alias}.${relName}`, `rel_${relName}`);
    }

    const validColumnNames = new Set(meta.columns.map((c) => c.propertyName));

    if (query.search && query.search.trim().length > 0 && query.searchFields?.length) {
      const searchable = query.searchFields.filter((f) => validColumnNames.has(f));
      if (searchable.length > 0) {
        const pattern = `%${query.search.trim().toLowerCase()}%`;
        qb.andWhere(
          new Brackets((sub) => {
            searchable.forEach((field, idx) => {
              const param = `search_${idx}`;
              const clause = `LOWER(${alias}.${field}) LIKE :${param}`;
              if (idx === 0) {
                sub.where(clause, { [param]: pattern });
              } else {
                sub.orWhere(clause, { [param]: pattern });
              }
            });
          }),
        );
      }
    }

    if (query.filters) {
      let filterIdx = 0;
      for (const [key, value] of Object.entries(query.filters)) {
        if (value === undefined || value === '' || !validColumnNames.has(key)) {
          continue;
        }
        const param = `filter_${filterIdx++}`;
        qb.andWhere(`${alias}.${key} = :${param}`, { [param]: value });
      }
    }

    const sortBy =
      query.sortBy && validColumnNames.has(query.sortBy)
        ? query.sortBy
        : meta.primaryColumns[0].propertyName;
    const sortOrder = query.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy(`${alias}.${sortBy}`, sortOrder);

    const page = Math.max(1, query.page || 1);
    const perPage = Math.max(1, Math.min(200, query.perPage || 25));
    qb.skip((page - 1) * perPage).take(perPage);

    const [items, total] = await qb.getManyAndCount();
    return {
      items: items as Record<string, unknown>[],
      total,
    };
  }

  async findOne(
    slug: string,
    id: string | number,
  ): Promise<Record<string, unknown> | null> {
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const pk = meta.primaryColumns[0].propertyName;

    const record = await repo.findOne({
      where: { [pk]: id } as any,
      relations: this.getOwningRelationNames(meta),
    });

    return (record as Record<string, unknown>) ?? null;
  }

  async findByIds(
    slug: string,
    ids: (string | number)[],
  ): Promise<Record<string, unknown>[]> {
    if (ids.length === 0) return [];
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const pk = meta.primaryColumns[0].propertyName;

    const records = await repo.find({
      where: { [pk]: In(ids) } as any,
    });
    return records as Record<string, unknown>[];
  }

  async searchRelation(
    targetSlug: string,
    query: string,
    limit = 20,
  ): Promise<{ id: string | number; label: string }[]> {
    const meta = this.getMetaOrThrow(targetSlug);
    const repo = this.dataSource.getRepository(meta.target);
    const pk = meta.primaryColumns[0].propertyName;
    const displayField = this.slugToDisplayField.get(targetSlug) ?? pk;

    const qb = repo.createQueryBuilder('target').take(Math.min(50, Math.max(1, limit)));

    if (query.trim().length > 0 && displayField !== pk) {
      qb.where(`LOWER(target.${displayField}) LIKE :q`, {
        q: `%${query.trim().toLowerCase()}%`,
      });
    }

    const rows = (await qb.getMany()) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: row[pk] as string | number,
      label: String(row[displayField] ?? row[pk]),
    }));
  }

  async create(
    slug: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const entity = repo.create(payload);
    const saved = await repo.save(entity);
    return saved as Record<string, unknown>;
  }

  async update(
    slug: string,
    id: string | number,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const pk = meta.primaryColumns[0].propertyName;

    const existing = await repo.findOneBy({ [pk]: id } as any);
    if (!existing) {
      throw new Error(`[NestAdmin:TypeORM] Record ${slug}#${id} tidak ditemukan.`);
    }

    const merged = repo.merge(existing, payload);
    const saved = await repo.save(merged);
    return saved as Record<string, unknown>;
  }

  async deleteMany(slug: string, ids: (string | number)[]): Promise<number> {
    if (ids.length === 0) return 0;
    const meta = this.getMetaOrThrow(slug);
    const repo = this.dataSource.getRepository(meta.target);
    const pk = meta.primaryColumns[0].propertyName;

    const result = await repo.delete({ [pk]: In(ids) } as any);
    return result.affected ?? 0;
  }
}
