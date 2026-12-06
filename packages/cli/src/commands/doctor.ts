import { intro, log, outro } from '@clack/prompts';
import { defineCommand } from 'citty';
import { runDoctor } from '../generators/doctor';

export const doctorCommand = defineCommand({
  meta: {
    name: 'doctor',
    description: 'Validate @nestadmin setup, registry sync, and production security',
  },
  run() {
    const cwd = process.cwd();
    intro('nestadmin doctor');

    const checks = runDoctor(cwd);
    let hasError = false;

    for (const c of checks) {
      if (c.status === 'ok') {
        log.success(`[OK] ${c.name}: ${c.message}`);
      } else if (c.status === 'warn') {
        log.warn(`[WARN] ${c.name}: ${c.message}`);
      } else {
        hasError = true;
        log.error(`[ERR] ${c.name}: ${c.message}`);
      }
    }

    if (hasError) {
      process.exitCode = 1;
      outro('Doctor found issues that need attention.');
    } else {
      outro('All checks passed.');
    }
  },
});
