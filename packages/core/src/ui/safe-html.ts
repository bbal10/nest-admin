import Html from '@kitajs/html';

const SAFE_HTML_BRAND = Symbol('NESTADMIN_SAFE_HTML');

export interface SafeHtml {
  readonly [SAFE_HTML_BRAND]: true;
  readonly html: string;
}

export function isSafeHtml(value: unknown): value is SafeHtml {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as SafeHtml)[SAFE_HTML_BRAND] === true
  );
}

/**
 * Explicit HTML escaping sesuai ADR-002 (karena @kitajs/html tidak auto-escape default).
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return Html.escapeHtml(String(value));
}

export function unsafeTrustedHtml(html: string): SafeHtml {
  return { [SAFE_HTML_BRAND]: true, html };
}

export function renderCellValue(value: unknown): string {
  if (isSafeHtml(value)) {
    return value.html;
  }
  if (value === null || value === undefined) {
    return '<span class="text-slate-400 dark:text-slate-500">—</span>';
  }
  if (typeof value === 'boolean') {
    return ui.booleanIcon(value).html;
  }
  if (value instanceof Date) {
    return escapeHtml(value.toISOString().replace('T', ' ').slice(0, 19));
  }
  if (typeof value === 'object') {
    return `<code class="text-xs font-mono text-slate-600 dark:text-slate-300">${escapeHtml(JSON.stringify(value))}</code>`;
  }
  return escapeHtml(value);
}

export type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info';

const BADGE_STYLES: Record<BadgeVariant, string> = {
  default: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  danger: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  info: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
};

export const ui = {
  badge(text: string, variant: BadgeVariant = 'default'): SafeHtml {
    const cls = BADGE_STYLES[variant] ?? BADGE_STYLES.default;
    return unsafeTrustedHtml(
      `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cls}">${escapeHtml(text)}</span>`,
    );
  },

  booleanIcon(value: boolean): SafeHtml {
    return value
      ? ui.badge('Yes', 'success')
      : ui.badge('No', 'default');
  },

  code(text: string): SafeHtml {
    return unsafeTrustedHtml(
      `<code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono">${escapeHtml(text)}</code>`,
    );
  },

  link(text: string, href: string): SafeHtml {
    const safeHref = /^https?:\/\/|^\//i.test(href) ? href : '#';
    return unsafeTrustedHtml(
      `<a href="${escapeHtml(safeHref)}" class="text-indigo-600 dark:text-indigo-400 hover:underline">${escapeHtml(text)}</a>`,
    );
  },
};
