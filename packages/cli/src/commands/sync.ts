import { intro, log, outro } from '@clack/prompts';
import { defineCommand } from 'citty';
import { syncAdminRegistry } from '../generators/registry.generator';

export const syncCommand = defineCommand({
  meta: {
    name: 'sync',
    description: 'Deterministically rebuild src/admin/admin.registry.ts',
  },
  run() {
    const cwd = process.cwd();
    intro('nestadmin sync');
    const result = syncAdminRegistry(cwd);
    log.success(
      `Synced ${result.classes.length} admin class(es) into src/admin/admin.registry.ts`,
    );
    outro('Done.');
  },
});
