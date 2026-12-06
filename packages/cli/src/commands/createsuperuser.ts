import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { intro, isCancel, log, outro, password, text } from '@clack/prompts';
import { defineCommand } from 'citty';

export const createSuperUserCommand = defineCommand({
  meta: {
    name: 'createsuperuser',
    description: 'Create an initial admin user via AdminModule auth.createSuperUser',
  },
  args: {
    entry: {
      type: 'string',
      description: 'Compiled AppModule path (default: dist/app.module.js)',
      default: 'dist/app.module.js',
    },
  },
  async run({ args }) {
    const cwd = process.cwd();
    intro('nestadmin createsuperuser');

    const entryPath = resolve(cwd, String(args.entry));
    if (!existsSync(entryPath)) {
      log.error(
        `Compiled AppModule not found at ${entryPath}. Build your NestJS app first (e.g. \`npm run build\`) so emitDecoratorMetadata is preserved.`,
      );
      process.exitCode = 1;
      return;
    }

    const email = await text({
      message: 'Superuser email:',
      validate: (v) => (!v || !v.includes('@') ? 'Enter a valid email' : undefined),
    });
    if (isCancel(email)) return;

    const pwd = await password({
      message: 'Superuser password (min 8 chars):',
      validate: (v) => (!v || v.length < 8 ? 'Minimum 8 characters' : undefined),
    });
    if (isCancel(pwd)) return;

    try {
      const nestCoreUrl = pathToFileURL(
        resolve(cwd, 'node_modules/@nestjs/core/index.js'),
      ).href;
      const adminCoreUrl = pathToFileURL(
        resolve(cwd, 'node_modules/@nestadmin/core/dist/index.js'),
      ).href;

      const [{ NestFactory }, { ADMIN_MODULE_OPTIONS }, appMod] =
        await Promise.all([
          import(nestCoreUrl),
          import(adminCoreUrl),
          import(pathToFileURL(entryPath).href),
        ]);

      const AppModule = appMod.AppModule ?? appMod.default;
      const ctx = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
      });

      const options = ctx.get(ADMIN_MODULE_OPTIONS);
      if (typeof options?.auth?.createSuperUser !== 'function') {
        log.error(
          '`auth.createSuperUser` callback is not configured in AdminModule.forRoot().',
        );
        await ctx.close();
        process.exitCode = 1;
        return;
      }

      await options.auth.createSuperUser({
        email: String(email),
        password: String(pwd),
      });
      await ctx.close();

      log.success(`Superuser "${email}" created successfully.`);
      outro('Done.');
    } catch (err) {
      log.error(
        `Failed to create superuser: ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exitCode = 1;
    }
  },
});
