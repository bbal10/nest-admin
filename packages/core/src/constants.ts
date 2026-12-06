export const ADMIN_MODULE_OPTIONS = Symbol('NESTADMIN_MODULE_OPTIONS');
export const ADMIN_ADAPTER = Symbol('NESTADMIN_ADAPTER');
export const ADMIN_BASE_PATH = Symbol('NESTADMIN_BASE_PATH');

export const ADMIN_MODEL_METADATA = 'nestadmin:model';
export const ADMIN_DISPLAY_METADATA = 'nestadmin:display';
export const ADMIN_ACTION_METADATA = 'nestadmin:action';

export const DEFAULT_ADMIN_PATH = '/admin';
export const DEFAULT_PER_PAGE = 25;

export const RESERVED_ADMIN_SLUGS = new Set([
  'login',
  'logout',
  '_assets',
  '_relations',
]);

export const SENSITIVE_FIELD_PATTERN =
  /password|pass|hash|secret|token|salt|apikey|api_key/i;

export const SEARCHABLE_FIELD_PATTERN =
  /name|email|title|slug|username|code/i;
