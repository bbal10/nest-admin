import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type PackageManager = 'pnpm' | 'yarn' | 'bun' | 'npm';
export type DetectedOrm = 'typeorm' | 'prisma' | 'drizzle' | 'unknown';

export function detectPackageManager(cwd: string): PackageManager {
  if (existsSync(resolve(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(resolve(cwd, 'yarn.lock'))) return 'yarn';
  if (existsSync(resolve(cwd, 'bun.lock')) || existsSync(resolve(cwd, 'bun.lockb'))) {
    return 'bun';
  }
  return 'npm';
}

export function readPackageJson(cwd: string): Record<string, any> | null {
  const pkgPath = resolve(cwd, 'package.json');
  if (!existsSync(pkgPath)) return null;
  try {
    return JSON.parse(readFileSync(pkgPath, 'utf8'));
  } catch {
    return null;
  }
}

export function detectOrm(cwd: string): DetectedOrm {
  const pkg = readPackageJson(cwd);
  if (!pkg) return 'unknown';
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  if (deps['typeorm'] || deps['@nestjs/typeorm']) return 'typeorm';
  if (deps['@prisma/client'] || deps['prisma']) return 'prisma';
  if (deps['drizzle-orm']) return 'drizzle';
  return 'unknown';
}

export function toKebabCase(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase();
}

export function getInstallCommand(
  pm: PackageManager,
  packages: string[],
): { cmd: string; args: string[] } {
  switch (pm) {
    case 'pnpm':
      return { cmd: 'pnpm', args: ['add', ...packages] };
    case 'yarn':
      return { cmd: 'yarn', args: ['add', ...packages] };
    case 'bun':
      return { cmd: 'bun', args: ['add', ...packages] };
    default:
      return { cmd: 'npm', args: ['install', ...packages] };
  }
}
