import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import type { ScannedEntity } from '../scanners/typeorm.scanner';
import { syncAdminRegistry } from './registry.generator';

const SENSITIVE_PATTERN = /password|pass|hash|secret|token|salt|apikey|api_key/i;
const SEARCHABLE_PATTERN = /name|email|title|slug|username|code/i;

export interface EjectResult {
  filePath: string;
  skipped: boolean;
  reason?: string;
}

export function ejectResource(
  cwd: string,
  entity: ScannedEntity,
  options: { force?: boolean } = {},
): EjectResult {
  const resourcesDir = resolve(cwd, 'src/admin/resources');
  mkdirSync(resourcesDir, { recursive: true });

  const filePath = resolve(resourcesDir, `${entity.slug}.admin.ts`);
  if (existsSync(filePath) && !options.force) {
    return {
      filePath,
      skipped: true,
      reason: `File already exists: ${relative(cwd, filePath)} (use --force to overwrite)`,
    };
  }

  const excludeFields = entity.columns
    .filter((c) => SENSITIVE_PATTERN.test(c.name))
    .map((c) => c.name);
  const excludeSet = new Set(excludeFields);

  const visibleCols = entity.columns.filter((c) => !excludeSet.has(c.name));
  const listDisplay = visibleCols.slice(0, 6).map((c) => c.name);
  const searchFields = visibleCols
    .filter((c) => c.isString && SEARCHABLE_PATTERN.test(c.name))
    .map((c) => c.name);

  let entityImportPath = relative(dirname(filePath), entity.filePath)
    .replace(/\\/g, '/')
    .replace(/\.ts$/, '');
  if (!entityImportPath.startsWith('.')) {
    entityImportPath = `./${entityImportPath}`;
  }

  const adminClassName = `${entity.className}Admin`;
  const formatArr = (arr: string[]) =>
    `[${arr.map((s) => `'${s}'`).join(', ')}]`;

  const lines: string[] = [
    "import { Injectable } from '@nestjs/common';",
    "import { Admin, BaseAdmin } from '@nestadmin/core';",
    `import { ${entity.className} } from '${entityImportPath}';`,
    '',
    `@Admin(${entity.className})`,
    '@Injectable()',
    `export class ${adminClassName} extends BaseAdmin<${entity.className}> {`,
  ];

  if (listDisplay.length > 0) {
    lines.push(`  override listDisplay = ${formatArr(listDisplay)};`);
  }
  if (searchFields.length > 0) {
    lines.push(`  override searchFields = ${formatArr(searchFields)};`);
  }
  if (excludeFields.length > 0) {
    lines.push(`  override excludeFields = ${formatArr(excludeFields)};`);
  }

  lines.push('}');
  lines.push('');

  writeFileSync(filePath, lines.join('\n'), 'utf8');
  syncAdminRegistry(cwd);

  return { filePath, skipped: false };
}
