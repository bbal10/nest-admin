import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Project, QuoteKind, SyntaxKind } from 'ts-morph';
import type { DetectedOrm } from '../utils/project';
import { syncAdminRegistry } from './registry.generator';

export interface InitInjectResult {
  modified: boolean;
  alreadyConfigured: boolean;
  appModulePath: string;
  registryPath: string;
}

/**
 * Idempotent AST injection of AdminModule.forRoot(...) into src/app.module.ts.
 */
export function injectAdminModuleIntoAppModule(
  cwd: string,
  orm: DetectedOrm = 'typeorm',
): InitInjectResult {
  const { registryPath } = syncAdminRegistry(cwd);
  const appModulePath = resolve(cwd, 'src/app.module.ts');

  if (!existsSync(appModulePath)) {
    throw new Error(
      `File ${appModulePath} tidak ditemukan. Pastikan perintah dijalankan di root proyek NestJS.`,
    );
  }

  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    manipulationSettings: { quoteKind: QuoteKind.Single },
  });
  const sf = project.addSourceFileAtPath(appModulePath);

  // Idempotency check: jangan suntik ulang jika AdminModule sudah diimpor
  const hasAdminImport = sf
    .getImportDeclarations()
    .some((imp) => imp.getModuleSpecifierValue() === '@nestadmin/core');
  if (hasAdminImport) {
    return {
      modified: false,
      alreadyConfigured: true,
      appModulePath,
      registryPath,
    };
  }

  sf.addImportDeclaration({
    moduleSpecifier: '@nestadmin/core',
    namedImports: ['AdminModule'],
  });

  if (orm === 'typeorm') {
    sf.addImportDeclaration({
      moduleSpecifier: '@nestadmin/typeorm',
      namedImports: ['TypeOrmAdapter'],
    });
  }

  sf.addImportDeclaration({
    moduleSpecifier: './admin/admin.registry',
    namedImports: ['ADMIN_RESOURCES'],
  });

  const appModuleClass = sf
    .getClasses()
    .find((cls) => Boolean(cls.getDecorator('Module')));

  if (!appModuleClass) {
    throw new Error('Tidak ditemukan class berdekorator @Module() di src/app.module.ts.');
  }

  const moduleDec = appModuleClass.getDecorator('Module')!;
  const arg = moduleDec.getArguments()[0];
  if (!arg || !arg.isKind(SyntaxKind.ObjectLiteralExpression)) {
    throw new Error('Argumen @Module() harus berupa object literal.');
  }

  const adapterSnippet =
    orm === 'typeorm'
      ? 'TypeOrmAdapter.create()'
      : '/* TODO: pass your AdminAdapter */';

  const adminForRootSnippet = `AdminModule.forRoot({
      adapter: ${adapterSnippet},
      autoDiscoverAll: true,
      resources: ADMIN_RESOURCES,
    })`;

  const importsProp = arg.getProperty('imports');
  if (importsProp && importsProp.isKind(SyntaxKind.PropertyAssignment)) {
    const init = importsProp.getInitializer();
    if (init && init.isKind(SyntaxKind.ArrayLiteralExpression)) {
      init.addElement(adminForRootSnippet);
    }
  } else {
    arg.addPropertyAssignment({
      name: 'imports',
      initializer: `[${adminForRootSnippet}]`,
    });
  }

  sf.saveSync();

  return {
    modified: true,
    alreadyConfigured: false,
    appModulePath,
    registryPath,
  };
}
