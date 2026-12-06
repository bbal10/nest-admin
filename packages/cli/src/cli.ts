import { defineCommand, runMain } from 'citty';
import { createSuperUserCommand } from './commands/createsuperuser';
import { doctorCommand } from './commands/doctor';
import { ejectCommand } from './commands/eject';
import { initCommand } from './commands/init';
import { syncCommand } from './commands/sync';

const main = defineCommand({
  meta: {
    name: 'nestadmin',
    version: '0.1.2',
    description: 'CLI for @nestadmin (Zero-Config + Progressive Eject NestJS Admin)',
  },
  subCommands: {
    init: initCommand,
    eject: ejectCommand,
    sync: syncCommand,
    doctor: doctorCommand,
    createsuperuser: createSuperUserCommand,
  },
});

runMain(main);
