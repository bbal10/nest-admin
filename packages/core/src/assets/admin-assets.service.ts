import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

export interface CachedAsset {
  buffer: Buffer;
  contentType: string;
  etag: string;
}

@Injectable()
export class AdminAssetsService implements OnModuleInit {
  private readonly logger = new Logger(AdminAssetsService.name);
  private readonly assets = new Map<string, CachedAsset>();

  onModuleInit(): void {
    const candidateDirs = this.resolveAssetDirectories();

    this.loadAsset('admin.css', 'text/css; charset=utf-8', candidateDirs);
    this.loadAsset(
      'admin.js',
      'application/javascript; charset=utf-8',
      candidateDirs,
    );
  }

  private resolveAssetDirectories(): string[] {
    const dirs: string[] = [];
    try {
      const currentDir =
        typeof __dirname !== 'undefined'
          ? __dirname
          : dirname(fileURLToPath(import.meta.url));
      dirs.push(resolve(currentDir, 'assets'));
      dirs.push(resolve(currentDir, '../assets'));
      dirs.push(resolve(currentDir, '../../dist/assets'));
    } catch {
      // ignore
    }
    return dirs;
  }

  private loadAsset(
    filename: string,
    contentType: string,
    dirs: string[],
  ): void {
    for (const dir of dirs) {
      const fullPath = resolve(dir, filename);
      if (existsSync(fullPath)) {
        const buffer = readFileSync(fullPath);
        const etag = `"${createHash('sha256').update(buffer).digest('hex').slice(0, 16)}"`;
        this.assets.set(filename, { buffer, contentType, etag });
        return;
      }
    }
    this.logger.warn(
      `Static asset "${filename}" tidak ditemukan. Jalankan build pada @nestadmin/core.`,
    );
  }

  getAsset(filename: string): CachedAsset | undefined {
    return this.assets.get(filename);
  }
}
