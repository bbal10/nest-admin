import { resolve } from 'node:path';
import { Project } from 'ts-morph';
import { toKebabCase } from '../utils/project';

export interface ScannedEntity {
  className: string;
  slug: string;
  filePath: string;
  columns: { name: string; isPrimary: boolean; isString: boolean }[];
}

const COLUMN_DECORATORS = new Set([
  'Column',
  'PrimaryGeneratedColumn',
  'PrimaryColumn',
  'CreateDateColumn',
  'UpdateDateColumn',
]);

export function scanTypeOrmEntities(cwd: string): ScannedEntity[] {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { allowJs: false },
  });

  project.addSourceFilesAtPaths([
    resolve(cwd, 'src/**/*.ts'),
    `!${resolve(cwd, 'src/**/*.spec.ts')}`,
    `!${resolve(cwd, 'src/**/*.test.ts')}`,
    `!${resolve(cwd, 'src/admin/**/*.ts')}`,
  ]);

  const entities: ScannedEntity[] = [];

  for (const sf of project.getSourceFiles()) {
    for (const cls of sf.getClasses()) {
      const entityDec = cls.getDecorator('Entity');
      if (!entityDec) continue;

      const className = cls.getName();
      if (!className) continue;

      const columns: ScannedEntity['columns'] = [];
      for (const prop of cls.getProperties()) {
        const decorators = prop.getDecorators();
        const hasCol = decorators.some((d) =>
          COLUMN_DECORATORS.has(d.getName()),
        );
        if (!hasCol) continue;

        const isPrimary = decorators.some(
          (d) =>
            d.getName() === 'PrimaryGeneratedColumn' ||
            d.getName() === 'PrimaryColumn',
        );
        const typeText = prop.getTypeNode()?.getText() ?? '';
        const isString = /\bstring\b/.test(typeText);

        columns.push({
          name: prop.getName(),
          isPrimary,
          isString,
        });
      }

      entities.push({
        className,
        slug: toKebabCase(className),
        filePath: sf.getFilePath(),
        columns,
      });
    }
  }

  return entities.sort((a, b) => a.className.localeCompare(b.className));
}
