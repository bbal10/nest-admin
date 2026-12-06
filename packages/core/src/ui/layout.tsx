import type { Children } from '@kitajs/html';
import type { AdminUser } from '../interfaces/options.interface';
import type { ResolvedResource } from '../interfaces/resource.interface';
import { escapeHtml } from './safe-html';

export interface AdminLayoutProps {
  title: string;
  brandTitle: string;
  basePath: string;
  csrfToken: string;
  defaultTheme: 'system' | 'light' | 'dark';
  resources: ResolvedResource[];
  activeSlug?: string;
  user?: AdminUser | null;
  hasAuth?: boolean;
  children: Children;
}

export function AdminLayout(props: AdminLayoutProps): string {
  const grouped = new Map<string, ResolvedResource[]>();
  for (const r of props.resources) {
    const group = r.group || 'Resources';
    const list = grouped.get(group) ?? [];
    list.push(r);
    grouped.set(group, list);
  }

  const hxHeaders = JSON.stringify({ 'X-CSRF-Token': props.csrfToken });

  return (
    '<!doctype html>' +
    (
      <html lang="en" data-default-theme={props.defaultTheme}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{`${escapeHtml(props.title)} — ${escapeHtml(props.brandTitle)}`}</title>
          <link rel="stylesheet" href={`${props.basePath}/_assets/admin.css`} />
          <script src={`${props.basePath}/_assets/admin.js`} defer></script>
        </head>
        <body
          class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased"
          hx-headers={hxHeaders}
        >
          <div class="flex min-h-screen" x-data="{ sidebarOpen: false }">
            {/* Sidebar */}
            <aside class="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
              <div class="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <a
                  href={props.basePath}
                  class="font-semibold text-base tracking-tight text-slate-900 dark:text-white"
                >
                  {escapeHtml(props.brandTitle)}
                </a>
                <span class="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-semibold">
                  Admin
                </span>
              </div>

              <nav class="flex-1 overflow-y-auto p-3 space-y-5">
                <div>
                  <a
                    href={props.basePath}
                    class={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      !props.activeSlug
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Dashboard
                  </a>
                </div>

                {Array.from(grouped.entries()).map(([groupName, items]) => (
                  <div>
                    <div class="px-3 mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {escapeHtml(groupName)}
                    </div>
                    <div class="space-y-0.5">
                      {items.map((res) => {
                        const isActive = props.activeSlug === res.slug;
                        return (
                          <a
                            href={`${props.basePath}/${encodeURIComponent(res.slug)}`}
                            class={`flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                              isActive
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{escapeHtml(res.label)}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>

              <div class="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span class="truncate">
                  {props.user ? escapeHtml(props.user.email) : 'Zero-Config'}
                </span>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    onclick="window.naToggleTheme && window.naToggleTheme()"
                    class="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    title="Toggle theme"
                  >
                    Theme
                  </button>
                  {props.hasAuth && props.user ? (
                    <form method="post" action={`${props.basePath}/logout`}>
                      <input type="hidden" name="_csrf" value={props.csrfToken} />
                      <button
                        type="submit"
                        class="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950 text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        Logout
                      </button>
                    </form>
                  ) : null}
                </div>
              </div>
            </aside>

            {/* Main content */}
            <main id="na-main-content" class="flex-1 min-w-0 p-6 lg:p-8">
              {props.children}
            </main>
          </div>

          {/* Toast container */}
          <div
            id="na-toast-container"
            class="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
          ></div>
        </body>
      </html>
    )
  );
}
