import { Inject, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

const MAX_FORM_BODY_BYTES = 1024 * 1024; // 1MB

export function parseUrlEncodedBody(raw: string): Record<string, unknown> {
  const params = new URLSearchParams(raw);
  const result: Record<string, unknown> = {};

  for (const [rawKey, value] of params.entries()) {
    const isArrayKey = rawKey.endsWith('[]');
    const key = isArrayKey ? rawKey.slice(0, -2) : rawKey;

    if (isArrayKey) {
      const existing = result[key];
      if (Array.isArray(existing)) {
        existing.push(value);
      } else {
        result[key] = [value];
      }
    } else if (Object.prototype.hasOwnProperty.call(result, key)) {
      const existing = result[key];
      if (Array.isArray(existing)) {
        existing.push(value);
      } else {
        result[key] = [existing, value];
      }
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Sesuai ADR-005: otomatis mendaftarkan parser `application/x-www-form-urlencoded`
 * ringan di Fastify jika aplikasi host belum memasang `@fastify/formbody`.
 */
@Injectable()
export class FastifyFormBodyRegistrar implements OnModuleInit {
  private readonly logger = new Logger(FastifyFormBodyRegistrar.name);

  constructor(
    @Optional()
    @Inject(HttpAdapterHost)
    private readonly httpAdapterHost?: HttpAdapterHost,
  ) {}

  onModuleInit(): void {
    const adapter = this.httpAdapterHost?.httpAdapter;
    if (!adapter || adapter.getType() !== 'fastify') {
      return;
    }

    const fastify = adapter.getInstance();
    if (
      typeof fastify?.hasContentTypeParser !== 'function' ||
      typeof fastify?.addContentTypeParser !== 'function'
    ) {
      return;
    }

    if (fastify.hasContentTypeParser('application/x-www-form-urlencoded')) {
      return;
    }

    fastify.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string', bodyLimit: MAX_FORM_BODY_BYTES },
      (_req: unknown, body: string, done: (err: Error | null, parsed?: unknown) => void) => {
        try {
          done(null, parseUrlEncodedBody(body));
        } catch (err) {
          done(err instanceof Error ? err : new Error(String(err)));
        }
      },
    );

    this.logger.log(
      'Registered lightweight application/x-www-form-urlencoded parser for Fastify.',
    );
  }
}
