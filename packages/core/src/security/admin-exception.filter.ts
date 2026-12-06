import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import { ADMIN_BASE_PATH, ADMIN_MODULE_OPTIONS } from '../constants';
import { HttpAdapterHelper } from '../http/http-adapter.helper';
import type { AdminModuleOptions } from '../interfaces/options.interface';
import { escapeHtml } from '../ui/safe-html';

/**
 * Scoped exception filter untuk controller admin (ADR-001).
 * Mencegah kebocoran stack trace/error internal di produksi dan memastikan
 * browser/HTMX selalu menerima respon HTML/Toast alih-alih JSON mentah.
 */
@Catch()
export class AdminExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(AdminExceptionFilter.name);

  constructor(
    @Inject(ADMIN_BASE_PATH) private readonly basePath: string,
    @Inject(ADMIN_MODULE_OPTIONS)
    private readonly options: AdminModuleOptions,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest();
    const res = ctx.getResponse();

    // Jika response sudah dikirim (misal redirect dari guard), jangan kirim ulang
    if (res?.headersSent || res?.sent) {
      return;
    }

    const isProd = process.env.NODE_ENV === 'production';
    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = 'Internal server error.';
    if (isHttp) {
      const resp = exception.getResponse();
      if (typeof resp === 'string') {
        message = resp;
      } else if (resp && typeof resp === 'object' && 'message' in resp) {
        const msg = (resp as { message: unknown }).message;
        message = Array.isArray(msg) ? msg.join(', ') : String(msg);
      } else {
        message = exception.message;
      }
    } else if (!isProd && exception instanceof Error) {
      message = exception.message;
    }

    if (status >= 500) {
      this.logger.error(
        `Unhandled admin error (${status}): ${exception instanceof Error ? exception.message : String(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
      if (isProd) {
        message = 'An unexpected server error occurred.';
      }
    }

    if (HttpAdapterHelper.isHtmxRequest(req)) {
      HttpAdapterHelper.sendHtml(
        res,
        `<div class="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">${escapeHtml(message)}</div>`,
        status,
        {
          'HX-Trigger': JSON.stringify({
            naToast: { message, variant: 'danger' },
          }),
        },
      );
      return;
    }

    const brand = escapeHtml(this.options.title ?? 'NestAdmin');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Error ${status} — ${brand}</title>
  <link rel="stylesheet" href="${escapeHtml(this.basePath)}/_assets/admin.css" />
</head>
<body class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
  <div class="max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
    <div class="text-xs font-semibold uppercase tracking-wider text-rose-600">HTTP ${status}</div>
    <h1 class="text-xl font-semibold">${escapeHtml(message)}</h1>
    <a href="${escapeHtml(this.basePath)}" class="inline-block px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium">Back to Dashboard</a>
  </div>
</body>
</html>`;

    HttpAdapterHelper.sendHtml(res, html, status);
  }
}
