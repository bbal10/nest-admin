import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Project } from 'ts-morph';
import { detectOrm, readPackageJson } from '../utils/project';

export interface DoctorCheck {
  name: string;
  status: 'ok' | 'warn' | 'error';
  message: string;
}

export function runDoctor(cwd: string): DoctorCheck[] {
  const checks: DoctorCheck[] = [];
  const pkg = readPackageJson(cwd);

  if (!pkg) {
    checks.push({
      name: 'package.json',
      status: 'error',
      message: 'package.json tidak ditemukan di direktori saat ini.',
    });
    return checks;
  }

  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };

  // 1. Check @nestadmin/core
  if (deps['@nestadmin/core']) {
    checks.push({
      name: '@nestadmin/core',
      status: 'ok',
      message: `Terpasang (${deps['@nestadmin/core']}).`,
    });
  } else {
    checks.push({
      name: '@nestadmin/core',
      status: 'error',
      message: '@nestadmin/core belum terpasang. Jalankan `npx nestadmin init`.',
    });
  }

  // 2. Check ORM & adapter
  const orm = detectOrm(cwd);
  if (orm === 'typeorm') {
    checks.push(
      deps['@nestadmin/typeorm']
        ? {
            name: 'ORM Adapter',
            status: 'ok',
            message: `TypeORM + @nestadmin/typeorm (${deps['@nestadmin/typeorm']}) terdeteksi.`,
          }
        : {
            name: 'ORM Adapter',
            status: 'error',
            message: 'TypeORM terdeteksi, tetapi @nestadmin/typeorm belum terpasang.',
          },
    );
  } else {
    checks.push({
      name: 'ORM Adapter',
      status: 'warn',
      message: `ORM terdeteksi: ${orm}. Pastikan adapter @nestadmin terkait sudah terpasang.`,
    });
  }

  // 3. Check NestJS peer compatibility
  const nestCommon = String(deps['@nestjs/common'] ?? '');
  if (nestCommon && /(10|11|12)\./.test(nestCommon)) {
    checks.push({
      name: 'NestJS Version',
      status: 'ok',
      message: `@nestjs/common ${nestCommon} kompatibel (v10/v11/v12).`,
    });
  } else if (nestCommon) {
    checks.push({
      name: 'NestJS Version',
      status: 'warn',
      message: `@nestjs/common ${nestCommon} mungkin tidak kompatibel (dukungan resmi: v10, v11 & v12).`,
    });
  }

  // 4. Check unregistered *.admin.ts files
  const resourcesDir = resolve(cwd, 'src/admin/resources');
  const registryPath = resolve(cwd, 'src/admin/admin.registry.ts');
  if (existsSync(resourcesDir)) {
    const project = new Project({ skipAddingFilesFromTsConfig: true });
    project.addSourceFilesAtPaths(resolve(resourcesDir, '*.admin.ts'));
    const exportedAdmins: string[] = [];
    for (const sf of project.getSourceFiles()) {
      for (const cls of sf.getClasses()) {
        if (cls.isExported() && cls.getName()) {
          exportedAdmins.push(cls.getName()!);
        }
      }
    }

    const registryContent = existsSync(registryPath)
      ? readFileSync(registryPath, 'utf8')
      : '';
    const missing = exportedAdmins.filter(
      (name) => !registryContent.includes(name),
    );

    if (missing.length > 0) {
      checks.push({
        name: 'Admin Registry Sync',
        status: 'warn',
        message: `Class berikut belum terdaftar di src/admin/admin.registry.ts: ${missing.join(', ')}. Jalankan \`npx nestadmin sync\`.`,
      });
    } else {
      checks.push({
        name: 'Admin Registry Sync',
        status: 'ok',
        message: `${exportedAdmins.length} file *.admin.ts tersinkronisasi di admin.registry.ts.`,
      });
    }
  }

  // 5. Check production auth/guard configuration in app.module.ts
  const appModulePath = resolve(cwd, 'src/app.module.ts');
  if (existsSync(appModulePath)) {
    const content = readFileSync(appModulePath, 'utf8');
    const hasAuthOrGuards = /\b(guards|auth)\s*:/.test(content);
    checks.push(
      hasAuthOrGuards
        ? {
            name: 'Production Security',
            status: 'ok',
            message: 'Konfigurasi `guards` atau `auth` ditemukan di src/app.module.ts.',
          }
        : {
            name: 'Production Security',
            status: 'warn',
            message:
              'Belum ada `guards` atau `auth` di src/app.module.ts. AdminModule akan menolak boot saat NODE_ENV=production.',
          },
    );
  }

  return checks;
}
