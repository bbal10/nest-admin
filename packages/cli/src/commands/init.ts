import { execFileSync } from 'node:child_process';
import { intro, log, outro, spinner } from '@clack/prompts';
import { defineCommand } from 'citty';
import { injectAdminModuleIntoAppModule } from '../generators/init.generator';
import {
  detectOrm,
  detectPackageManager,
  getInstallCommand,
} from '../utils/project';

export const initCommand = defineCommand({
  meta: {
    name: 'init',
    description: 'Initialize @nestadmin in an existing NestJS project',
  },
  args: {
    skipInstall: {
      type: 'boolean',
      description: 'Skip installing @nestadmin packages',
      default: false,
    },
  },
  async run({ args }) {
    const cwd = process.cwd();
    intro('nestadmin init');

    const pm = detectPackageManager(cwd);
    const orm = detectOrm(cwd);
    log.info(`Detected package manager: ${pm} | ORM: ${orm}`);

    if (!args.skipInstall) {
      const pkgs = ['@nestadmin/core'];
      if (orm === 'typeorm') pkgs.push('@nestadmin/typeorm');
      const { cmd, args: installArgs } = getInstallCommand(pm, pkgs);

      const s = spinner();
      s.start(`Installing ${pkgs.join(', ')} via ${pm}...`);
      try {
        execFileSync(cmd, installArgs, { cwd, stdio: 'pipe' });
        s.stop(`Installed ${pkgs.join(', ')}`);
      } catch (err) {
        s.stop('Package installation failed.');
        log.warn(
          `Run manually: ${cmd} ${installArgs.join(' ')} (${err instanceof Error ? err.message : String(err)})`,
        );
      }
    }

    const res = injectAdminModuleIntoAppModule(cwd, orm);
    if (res.alreadyConfigured) {
      log.info('AdminModule is already configured in src/app.module.ts (no changes made).');
    } else {
      log.success('Injected AdminModule.forRoot(...) into src/app.module.ts');
      log.success('Created src/admin/admin.registry.ts');
    }

    outro('Done! Start your NestJS server and open /admin.');
  },
});
