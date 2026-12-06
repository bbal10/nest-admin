import type { DashboardResourceStat } from '../../engine/admin-core.service';
import { escapeHtml } from '../safe-html';

export interface DashboardContentProps {
  basePath: string;
  stats: DashboardResourceStat[];
}

export function DashboardContent(props: DashboardContentProps): string {
  return (
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Overview of auto-discovered resources.
        </p>
      </div>

      {props.stats.length === 0 ? (
        <div class="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
          No resources discovered. Check your ORM adapter configuration.
        </div>
      ) : (
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {props.stats.map(({ resource, total }) => (
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <div class="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {escapeHtml(resource.group)}
                </div>
                <div class="mt-1 flex items-baseline justify-between">
                  <h2 class="text-lg font-semibold">{escapeHtml(resource.label)}</h2>
                  <span class="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                    {total}
                  </span>
                </div>
              </div>

              <div class="flex items-center gap-3 text-sm">
                <a
                  href={`${props.basePath}/${encodeURIComponent(resource.slug)}`}
                  class="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  Browse
                </a>
                <span class="text-slate-300 dark:text-slate-700">•</span>
                <a
                  href={`${props.basePath}/${encodeURIComponent(resource.slug)}/new`}
                  class="text-slate-600 dark:text-slate-300 hover:underline"
                >
                  + New
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  ) as string;
}
