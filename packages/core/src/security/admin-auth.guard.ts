import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ADMIN_BASE_PATH, ADMIN_MODULE_OPTIONS } from '../constants';
import { HttpAdapterHelper } from '../http/http-adapter.helper';
import type { AdminModuleOptions } from '../interfaces/options.interface';
import { AdminSessionService } from './admin-session.service';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class AdminSecurityGuard implements CanActivate {
  constructor(
    @Inject(ADMIN_MODULE_OPTIONS)
    private readonly options: AdminModuleOptions,
    @Inject(ADMIN_BASE_PATH)
    private readonly basePath: string,
    @Inject(AdminSessionService)
    private readonly sessionService: AdminSessionService,
    @Inject(ModuleRef)
    private readonly moduleRef: ModuleRef,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();

    // 1. Cek custom guards jika dikonfigurasi oleh pengguna
    if (this.options.guards && this.options.guards.length > 0) {
      for (const GuardClass of this.options.guards) {
        const guard = await this.moduleRef.resolve(GuardClass, undefined, {
          strict: false,
        }).catch(() => this.moduleRef.create(GuardClass));
        const allowed = await guard.canActivate(context);
        if (!allowed) {
          throw new UnauthorizedException('Access denied by custom admin guard.');
        }
      }
    }

    // 2. Cek built-in session auth jika auth.authenticate aktif
    if (typeof this.options.auth?.authenticate === 'function') {
      const user = this.sessionService.getSessionUser(req);
      if (!user) {
        HttpAdapterHelper.redirect(req, res, `${this.basePath}/login`);
        return false;
      }
      req.adminUser = user;
    }

    // 3. Validasi CSRF pada semua mutasi (POST/PUT/PATCH/DELETE)
    const method = String(req?.method || 'GET').toUpperCase();
    if (MUTATING_METHODS.has(method)) {
      if (!this.sessionService.verifyCsrf(req)) {
        throw new ForbiddenException(
          'Invalid or missing CSRF token. Refresh the page and try again.',
        );
      }
    }

    return true;
  }
}
