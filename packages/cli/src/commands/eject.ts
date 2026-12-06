import { intro, isCancel, log, multiselect, outro } from '@clack/prompts';
import { defineCommand } from 'citty';
import { ejectResource } from '../generators/eject.generator';
import { scanTypeOrmEntities } from '../scanners/typeorm.scanner';

export const ejectCommand = defineCommand({
  meta: {
    name: 'eject',
    description: 'Generate customizable *.admin.ts file(s) for ORM entities',
  },
  args: {
    model: {
      type: 'positional',
      description: 'Entity/Model class name or slug to eject (optional)',
      required: false,
    },
    force: {
      type: 'boolean',
      description: 'Overwrite existing *.admin.ts file(s)',
      default: false,
    },
  },
  async run({ args }) {
    const cwd = process.cwd();
    intro('nestadmin eject');

    const entities = scanTypeOrmEntities(cwd);
    if (entities.length === 0) {
      log.warn('No @Entity() classes found under src/**/*.ts.');
      outro('Nothing to eject.');
      return;
    }

    let targets = entities;
    if (args.model) {
      const needle = String(args.model).toLowerCase();
      targets = entities.filter(
        (e) =>
          e.className.toLowerCase() === needle ||
          e.slug.toLowerCase() === needle,
      );
      if (targets.length === 0) {
        log.error(`Entity "${args.model}" not found.`);
        process.exitCode = 1;
        return;
      }
    } else {
      const selected = await multiselect({
        message: 'Select entities to eject into src/admin/resources:',
        options: entities.map((e) => ({
          value: e.className,
          label: e.className,
          hint: `${e.columns.length} columns`,
        })),
      });

      if (isCancel(selected)) {
        outro('Cancelled.');
        return;
      }

      const selectedSet = new Set(selected as string[]);
      targets = entities.filter((e) => selectedSet.has(e.className));
    }

    for (const entity of targets) {
      const res = ejectResource(cwd, entity, { force: Boolean(args.force) });
      if (res.skipped) {
        log.warn(res.reason ?? `Skipped ${entity.className}`);
      } else {
        log.success(`Generated ${res.filePath}`);
      }
    }

    log.info('Updated src/admin/admin.registry.ts');
    outro('Eject complete.');
  },
});
