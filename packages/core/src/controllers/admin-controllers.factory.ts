import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  Type,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { AdminAssetsService } from '../assets/admin-assets.service';
import { ADMIN_BASE_PATH, ADMIN_MODULE_OPTIONS } from '../constants';
import { AdminCoreService } from '../engine/admin-core.service';
import { HttpAdapterHelper } from '../http/http-adapter.helper';
import type { AdminModuleOptions } from '../interfaces/options.interface';
import { AdminSecurityGuard } from '../security/admin-auth.guard';
import { AdminExceptionFilter } from '../security/admin-exception.filter';
import { AdminRateLimiter } from '../security/admin-rate-limiter';
import { AdminSessionService } from '../security/admin-session.service';
import { AdminLayout } from '../ui/layout';
import { DashboardContent } from '../ui/pages/dashboard.page';
import {
  RelationOptionsFragment,
  ResourceFormFragment,
  ResourceFormPageContent,
} from '../ui/pages/form.page';
import { ListPageContent, ListTableFragment } from '../ui/pages/list.page';
import { LoginPage } from '../ui/pages/login.page';

function stripLeadingSlash(path: string): string {
  return path.replace(/^\/+/, '');
}

function extractFilters(query: Record<string, unknown>): Record<string, string> {
  const filters: Record<string, string> = {};
  for (const [key, val] of Object.entries(query)) {
    if (key.startsWith('filter_') && val !== undefined && val !== '') {
      filters[key.slice('filter_'.length)] = String(val);
    }
  }
  return filters;
}

/**
 * Sesuai ADR-004: Controller Subclass Factory dengan `basePath` statis
 * sehingga setiap instance/test terisolasi dan urutan route deterministik.
 */
export function createAdminControllers(basePath: string): Type<any>[] {
  const controllerPrefix = stripLeadingSlash(basePath);

  @Controller(`${controllerPrefix}/_assets`)
  class AdminAssetsController {
    constructor(
      @Inject(AdminAssetsService)
      private readonly assetsService: AdminAssetsService,
    ) {}

    @Get(':file')
    serveAsset(@Param('file') file: string, @Req() req: any, @Res() res: any) {
      const asset = this.assetsService.getAsset(file);
      if (!asset) {
        HttpAdapterHelper.sendEmpty(res, 404);
        return;
      }

      const ifNoneMatch = HttpAdapterHelper.getHeader(req, 'if-none-match');
      if (ifNoneMatch === asset.etag) {
        HttpAdapterHelper.sendEmpty(res, 304, {
          ETag: asset.etag,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        return;
      }

      HttpAdapterHelper.sendBuffer(res, asset.buffer, asset.contentType, 200, {
        ETag: asset.etag,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
    }
  }

  @Controller(controllerPrefix)
  @UseFilters(AdminExceptionFilter)
  class AdminAuthController {
    constructor(
      @Inject(ADMIN_MODULE_OPTIONS)
      private readonly options: AdminModuleOptions,
      @Inject(ADMIN_BASE_PATH)
      private readonly path: string,
      @Inject(AdminSessionService)
      private readonly sessionService: AdminSessionService,
      @Inject(AdminRateLimiter)
      private readonly rateLimiter: AdminRateLimiter,
    ) {}

    @Get('login')
    loginPage(@Req() req: any, @Res() res: any) {
      if (typeof this.options.auth?.authenticate !== 'function') {
        HttpAdapterHelper.redirect(req, res, this.path);
        return;
      }
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const html = LoginPage({
        brandTitle: this.options.title ?? 'NestAdmin',
        basePath: this.path,
        csrfToken,
        defaultTheme: this.options.defaultTheme ?? 'system',
      });
      HttpAdapterHelper.sendHtml(res, html, 200);
    }

    @Post('login')
    async handleLogin(@Req() req: any, @Res() res: any) {
      const authenticate = this.options.auth?.authenticate;
      if (typeof authenticate !== 'function') {
        HttpAdapterHelper.redirect(req, res, this.path);
        return;
      }

      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      if (!this.sessionService.verifyCsrf(req)) {
        const html = LoginPage({
          brandTitle: this.options.title ?? 'NestAdmin',
          basePath: this.path,
          csrfToken,
          defaultTheme: this.options.defaultTheme ?? 'system',
          error: 'Session expired or invalid CSRF token. Please try again.',
        });
        HttpAdapterHelper.sendHtml(res, html, 403);
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim();
      const password = String(body.password ?? '');
      const rateKey = `${HttpAdapterHelper.getClientIp(req)}:${email.toLowerCase()}`;

      if (this.rateLimiter.isBlocked(rateKey)) {
        const html = LoginPage({
          brandTitle: this.options.title ?? 'NestAdmin',
          basePath: this.path,
          csrfToken,
          defaultTheme: this.options.defaultTheme ?? 'system',
          email,
          error: 'Too many failed login attempts. Please try again later.',
        });
        HttpAdapterHelper.sendHtml(res, html, 429);
        return;
      }

      const user = await authenticate(email, password);
      if (!user) {
        this.rateLimiter.recordFailure(rateKey);
        const html = LoginPage({
          brandTitle: this.options.title ?? 'NestAdmin',
          basePath: this.path,
          csrfToken,
          defaultTheme: this.options.defaultTheme ?? 'system',
          email,
          error: 'Invalid email or password.',
        });
        HttpAdapterHelper.sendHtml(res, html, 401);
        return;
      }

      this.rateLimiter.reset(rateKey);
      this.sessionService.setSessionCookie(res, user, this.path);
      HttpAdapterHelper.redirect(req, res, this.path);
    }

    @Post('logout')
    handleLogout(@Req() req: any, @Res() res: any) {
      if (!this.sessionService.verifyCsrf(req)) {
        HttpAdapterHelper.sendEmpty(res, 403);
        return;
      }
      this.sessionService.clearSessionCookie(res, this.path);
      HttpAdapterHelper.redirect(req, res, `${this.path}/login`);
    }
  }

  @Controller(controllerPrefix)
  @UseFilters(AdminExceptionFilter)
  @UseGuards(AdminSecurityGuard)
  class AdminResourceController {
    constructor(
      @Inject(ADMIN_MODULE_OPTIONS)
      private readonly options: AdminModuleOptions,
      @Inject(ADMIN_BASE_PATH)
      private readonly path: string,
      @Inject(AdminCoreService)
      private readonly core: AdminCoreService,
      @Inject(AdminSessionService)
      private readonly sessionService: AdminSessionService,
    ) {}

    private renderPage(
      req: any,
      res: any,
      title: string,
      content: string,
      activeSlug?: string,
      statusCode = 200,
      headers?: Record<string, string>,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      if (HttpAdapterHelper.isHtmxRequest(req)) {
        HttpAdapterHelper.sendHtml(res, content, statusCode, headers);
        return;
      }

      const fullHtml = AdminLayout({
        title,
        brandTitle: this.options.title ?? 'NestAdmin',
        basePath: this.path,
        csrfToken,
        defaultTheme: this.options.defaultTheme ?? 'system',
        resources: this.core.getResources(),
        activeSlug,
        user: req.adminUser ?? null,
        hasAuth: typeof this.options.auth?.authenticate === 'function',
        children: content,
      });
      HttpAdapterHelper.sendHtml(res, fullHtml, statusCode, headers);
    }

    @Get()
    async dashboard(@Req() req: any, @Res() res: any) {
      const stats = await this.core.getDashboardStats();
      const content = DashboardContent({ basePath: this.path, stats });
      this.renderPage(req, res, 'Dashboard', content);
    }

    @Get('_relations/:targetSlug')
    async searchRelation(
      @Param('targetSlug') targetSlug: string,
      @Query('q') q: string | undefined,
      @Res() res: any,
    ) {
      const options = await this.core.searchRelation(targetSlug, q ?? '');
      HttpAdapterHelper.sendHtml(res, RelationOptionsFragment(options), 200);
    }

    @Get(':slug')
    async listResource(
      @Param('slug') slug: string,
      @Query() query: Record<string, unknown>,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const filters = extractFilters(query);
      const search =
        typeof query.search === 'string' ? query.search : undefined;
      const sortBy =
        typeof query.sortBy === 'string' ? query.sortBy : undefined;
      const sortOrder =
        query.sortOrder === 'ASC' || query.sortOrder === 'DESC'
          ? query.sortOrder
          : undefined;

      const data = await this.core.list(slug, {
        page: Number(query.page) || 1,
        perPage: query.perPage ? Number(query.perPage) : undefined,
        search,
        sortBy,
        sortOrder,
        filters,
      });

      const tableProps = {
        basePath: this.path,
        resource: data.resource,
        items: data.items,
        total: data.total,
        page: data.page,
        perPage: data.perPage,
        search,
        sortBy: data.sortBy,
        sortOrder: data.sortOrder,
        filters,
        csrfToken,
      };

      if (HttpAdapterHelper.isHtmxRequest(req)) {
        HttpAdapterHelper.sendHtml(res, ListTableFragment(tableProps), 200);
        return;
      }

      const content = ListPageContent(tableProps);
      this.renderPage(req, res, data.resource.label, content, data.resource.slug);
    }

    @Get(':slug/new')
    createForm(
      @Param('slug') slug: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const resource = this.core.getResourceOrThrow(slug);
      const content = ResourceFormPageContent({
        basePath: this.path,
        resource,
        mode: 'create',
        csrfToken,
      });
      this.renderPage(req, res, `New ${resource.label}`, content, resource.slug);
    }

    private buildRequestContext(req: any) {
      return {
        user: req.adminUser,
        headers: (req.headers ?? {}) as Record<
          string,
          string | string[] | undefined
        >,
      };
    }

    @Post(':slug')
    async createRecord(
      @Param('slug') slug: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const resource = this.core.getResourceOrThrow(slug);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await this.core.create(
        slug,
        body,
        this.buildRequestContext(req),
      );

      if (!result.ok) {
        const formProps = {
          basePath: this.path,
          resource,
          mode: 'create' as const,
          record: body,
          errors: result.errors,
          csrfToken,
        };
        if (HttpAdapterHelper.isHtmxRequest(req)) {
          HttpAdapterHelper.sendHtml(res, ResourceFormFragment(formProps), 422);
          return;
        }
        this.renderPage(
          req,
          res,
          `New ${resource.label}`,
          ResourceFormPageContent(formProps),
          resource.slug,
          422,
        );
        return;
      }

      HttpAdapterHelper.redirect(
        req,
        res,
        `${this.path}/${encodeURIComponent(slug)}`,
        { message: `${resource.label} created successfully.`, variant: 'success' },
      );
    }

    @Post(':slug/bulk-delete')
    async bulkDelete(
      @Param('slug') slug: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawIds = body.ids ?? body['ids[]'];
      const ids = Array.isArray(rawIds)
        ? rawIds.map((v) => String(v))
        : rawIds !== undefined && rawIds !== ''
          ? [String(rawIds)]
          : [];

      const deleted = await this.core.deleteMany(
        slug,
        ids,
        this.buildRequestContext(req),
      );

      if (HttpAdapterHelper.isHtmxRequest(req)) {
        const data = await this.core.list(slug, { page: 1 });
        HttpAdapterHelper.sendHtml(
          res,
          ListTableFragment({
            basePath: this.path,
            resource: data.resource,
            items: data.items,
            total: data.total,
            page: data.page,
            perPage: data.perPage,
            sortBy: data.sortBy,
            sortOrder: data.sortOrder,
            csrfToken,
          }),
          200,
          {
            'HX-Trigger': JSON.stringify({
              naToast: {
                message: `Deleted ${deleted} record(s).`,
                variant: 'success',
              },
            }),
          },
        );
        return;
      }

      HttpAdapterHelper.redirect(req, res, `${this.path}/${encodeURIComponent(slug)}`);
    }

    @Post(':slug/actions/:actionName')
    async runAction(
      @Param('slug') slug: string,
      @Param('actionName') actionName: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawIds = body.ids ?? body['ids[]'];
      const ids = Array.isArray(rawIds)
        ? rawIds.map((v) => String(v))
        : rawIds !== undefined && rawIds !== ''
          ? [String(rawIds)]
          : [];

      const actionResult = await this.core.executeAction(
        slug,
        actionName,
        ids,
        this.buildRequestContext(req),
      );

      if (HttpAdapterHelper.isHtmxRequest(req)) {
        const data = await this.core.list(slug, { page: 1 });
        HttpAdapterHelper.sendHtml(
          res,
          ListTableFragment({
            basePath: this.path,
            resource: data.resource,
            items: data.items,
            total: data.total,
            page: data.page,
            perPage: data.perPage,
            sortBy: data.sortBy,
            sortOrder: data.sortOrder,
            csrfToken,
          }),
          200,
          {
            'HX-Trigger': JSON.stringify({
              naToast: {
                message: actionResult.message,
                variant: actionResult.variant ?? 'success',
              },
            }),
          },
        );
        return;
      }

      HttpAdapterHelper.redirect(req, res, `${this.path}/${encodeURIComponent(slug)}`);
    }

    @Get(':slug/:id')
    async editForm(
      @Param('slug') slug: string,
      @Param('id') id: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const { resource, record } = await this.core.getOne(slug, id);
      const content = ResourceFormPageContent({
        basePath: this.path,
        resource,
        mode: 'edit',
        record,
        csrfToken,
      });
      this.renderPage(
        req,
        res,
        `Edit ${resource.label}`,
        content,
        resource.slug,
      );
    }

    @Post(':slug/:id')
    async updateRecord(
      @Param('slug') slug: string,
      @Param('id') id: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const csrfToken = this.sessionService.ensureCsrfToken(req, res, this.path);
      const resource = this.core.getResourceOrThrow(slug);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await this.core.update(
        slug,
        id,
        body,
        this.buildRequestContext(req),
      );

      if (!result.ok) {
        const formProps = {
          basePath: this.path,
          resource,
          mode: 'edit' as const,
          record: { ...body, [resource.primaryKey]: id },
          errors: result.errors,
          csrfToken,
        };
        if (HttpAdapterHelper.isHtmxRequest(req)) {
          HttpAdapterHelper.sendHtml(res, ResourceFormFragment(formProps), 422);
          return;
        }
        this.renderPage(
          req,
          res,
          `Edit ${resource.label}`,
          ResourceFormPageContent(formProps),
          resource.slug,
          422,
        );
        return;
      }

      if (HttpAdapterHelper.isHtmxRequest(req)) {
        const formProps = {
          basePath: this.path,
          resource,
          mode: 'edit' as const,
          record: result.record,
          csrfToken,
        };
        HttpAdapterHelper.sendHtml(res, ResourceFormFragment(formProps), 200, {
          'HX-Trigger': JSON.stringify({
            naToast: {
              message: `${resource.label} updated.`,
              variant: 'success',
            },
          }),
        });
        return;
      }

      HttpAdapterHelper.redirect(
        req,
        res,
        `${this.path}/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
      );
    }

    @Delete(':slug/:id')
    async deleteRecord(
      @Param('slug') slug: string,
      @Param('id') id: string,
      @Req() req: any,
      @Res() res: any,
    ) {
      const resource = this.core.getResourceOrThrow(slug);
      await this.core.deleteMany(slug, [id], this.buildRequestContext(req));

      if (HttpAdapterHelper.isHtmxRequest(req)) {
        HttpAdapterHelper.sendHtml(res, '', 200, {
          'HX-Trigger': JSON.stringify({
            naToast: {
              message: `${resource.label} #${id} deleted.`,
              variant: 'success',
            },
          }),
        });
        return;
      }

      HttpAdapterHelper.redirect(req, res, `${this.path}/${encodeURIComponent(slug)}`);
    }
  }

  return [AdminAssetsController, AdminAuthController, AdminResourceController];
}
