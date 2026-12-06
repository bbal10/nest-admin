import type { ResolvedResource } from '../../interfaces/resource.interface';
import { escapeHtml, renderCellValue } from '../safe-html';

export interface ListTableProps {
  basePath: string;
  resource: ResolvedResource;
  items: Record<string, unknown>[];
  total: number;
  page: number;
  perPage: number;
  search?: string;
  sortBy: string;
  sortOrder: 'ASC' | 'DESC';
  filters?: Record<string, string>;
  csrfToken: string;
}

function buildListUrl(
  basePath: string,
  slug: string,
  params: Record<string, string | number | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return `${basePath}/${encodeURIComponent(slug)}${str ? `?${str}` : ''}`;
}

function resolveDisplayCell(
  resource: ResolvedResource,
  row: Record<string, unknown>,
  colName: string,
): unknown {
  const customDisplay = resource.displayColumns.get(colName);
  if (customDisplay) {
    return customDisplay.render(row);
  }

  const field = resource.fields.find((f) => f.name === colName);
  if (field?.type === 'relation' && field.relation) {
    // Cek apakah TypeORM eager-join menyertakan objek relasi
    const relProp = colName.replace(/Id$/, '');
    const relObj = row[relProp];
    if (relObj && typeof relObj === 'object') {
      const displayVal = (relObj as Record<string, unknown>)[
        field.relation.displayField
      ];
      if (displayVal !== undefined && displayVal !== null) {
        return displayVal;
      }
    }
  }
  return row[colName];
}

export function ListTableFragment(props: ListTableProps): string {
  const { resource, items, total, page, perPage, sortBy, sortOrder, basePath } = props;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const fieldMap = new Map(resource.fields.map((f) => [f.name, f]));

  const currentQueryBase: Record<string, string | number | undefined> = {
    search: props.search,
    sortBy,
    sortOrder,
    ...(props.filters ?? {}),
  };

  return (
    <div
      id="na-table-container"
      x-data="{ selected: [], toggleAll(e) { this.selected = e.target.checked ? Array.from($el.querySelectorAll('input[data-row-cb]')).map(i => i.value) : []; }, confirmBulk: false }"
      class="space-y-3"
    >
      {/* Bulk toolbar */}
      <div
        x-show="selected.length > 0"
        style="display:none"
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-4 py-2 text-sm"
      >
        <span>
          <strong x-text="selected.length"></strong> selected
        </span>
        <div class="flex flex-wrap items-center gap-2">
          {Array.from(resource.actions.values()).map((action) => {
            const actionUrl = `${basePath}/${encodeURIComponent(resource.slug)}/actions/${encodeURIComponent(action.name)}`;
            const confirmMsg =
              typeof action.confirm === 'string'
                ? action.confirm
                : action.confirm
                  ? `Run "${action.label}" on selected records?`
                  : undefined;
            const btnCls =
              action.variant === 'danger'
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white';
            return (
              <form
                method="post"
                action={actionUrl}
                hx-post={actionUrl}
                hx-target="#na-table-container"
                hx-swap="outerHTML"
                hx-confirm={confirmMsg}
                class="inline"
              >
                <input type="hidden" name="_csrf" value={props.csrfToken} />
                <template x-for="id in selected" x-bind:key="id">
                  <input type="hidden" name="ids[]" x-bind:value="id" />
                </template>
                <button
                  type="submit"
                  class={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${btnCls}`}
                >
                  {escapeHtml(action.label)}
                </button>
              </form>
            );
          })}
          <form
            method="post"
            action={`${basePath}/${encodeURIComponent(resource.slug)}/bulk-delete`}
            hx-post={`${basePath}/${encodeURIComponent(resource.slug)}/bulk-delete`}
            hx-target="#na-table-container"
            hx-swap="outerHTML"
            hx-confirm="Delete all selected records?"
            class="inline"
          >
            <input type="hidden" name="_csrf" value={props.csrfToken} />
            <template x-for="id in selected" x-bind:key="id">
              <input type="hidden" name="ids[]" x-bind:value="id" />
            </template>
            <button
              type="submit"
              class="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
            >
              Delete Selected
            </button>
          </form>
        </div>
      </div>

      {/* Table */}
      <div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
        <table class="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
          <thead class="bg-slate-50 dark:bg-slate-900/60">
            <tr>
              <th class="w-10 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  x-on:change="toggleAll($event)"
                  class="rounded border-slate-300 dark:border-slate-700"
                />
              </th>
              {resource.listDisplay.map((col) => {
                const field = fieldMap.get(col);
                const customDisplay = resource.displayColumns.get(col);
                const label = customDisplay?.label ?? field?.label ?? col;
                if (customDisplay) {
                  return (
                    <th class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {escapeHtml(label)}
                    </th>
                  );
                }
                const nextOrder =
                  sortBy === col && sortOrder === 'ASC' ? 'DESC' : 'ASC';
                const sortUrl = buildListUrl(basePath, resource.slug, {
                  ...currentQueryBase,
                  page: 1,
                  sortBy: col,
                  sortOrder: nextOrder,
                });
                const indicator =
                  sortBy === col ? (sortOrder === 'ASC' ? ' ↑' : ' ↓') : '';
                return (
                  <th class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <a
                      href={sortUrl}
                      hx-get={sortUrl}
                      hx-target="#na-table-container"
                      hx-swap="outerHTML"
                      hx-push-url="true"
                      class="hover:text-slate-900 dark:hover:text-white"
                    >
                      {`${escapeHtml(label)}${indicator}`}
                    </a>
                  </th>
                );
              })}
              <th class="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Actions
              </th>
            </tr>
          </thead>

          <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr>
                <td
                  colspan={resource.listDisplay.length + 2}
                  class="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                >
                  No records found.
                </td>
              </tr>
            ) : (
              items.map((row) => {
                const pkVal = String(row[resource.primaryKey] ?? '');
                const editUrl = `${basePath}/${encodeURIComponent(resource.slug)}/${encodeURIComponent(pkVal)}`;
                return (
                  <tr
                    id={`na-row-${escapeHtml(pkVal)}`}
                    class="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td class="px-4 py-3">
                      <input
                        type="checkbox"
                        data-row-cb="1"
                        value={escapeHtml(pkVal)}
                        x-model="selected"
                        class="rounded border-slate-300 dark:border-slate-700"
                      />
                    </td>
                    {resource.listDisplay.map((col) => {
                      const val = resolveDisplayCell(resource, row, col);
                      return (
                        <td class="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-200">
                          {renderCellValue(val)}
                        </td>
                      );
                    })}
                    <td class="px-4 py-3 whitespace-nowrap text-right space-x-2">
                      <a
                        href={editUrl}
                        class="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      >
                        Edit
                      </a>
                      <button
                        type="button"
                        hx-delete={editUrl}
                        hx-target={`#na-row-${escapeHtml(pkVal)}`}
                        hx-swap="outerHTML"
                        hx-confirm={`Delete ${escapeHtml(resource.label)} #${escapeHtml(pkVal)}?`}
                        class="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div>
          Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> (
          <strong>{total}</strong> total)
        </div>
        <div class="flex items-center gap-2">
          {page > 1 ? (
            <a
              href={buildListUrl(basePath, resource.slug, {
                ...currentQueryBase,
                page: page - 1,
              })}
              hx-get={buildListUrl(basePath, resource.slug, {
                ...currentQueryBase,
                page: page - 1,
              })}
              hx-target="#na-table-container"
              hx-swap="outerHTML"
              hx-push-url="true"
              class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Previous
            </a>
          ) : null}
          {page < totalPages ? (
            <a
              href={buildListUrl(basePath, resource.slug, {
                ...currentQueryBase,
                page: page + 1,
              })}
              hx-get={buildListUrl(basePath, resource.slug, {
                ...currentQueryBase,
                page: page + 1,
              })}
              hx-target="#na-table-container"
              hx-swap="outerHTML"
              hx-push-url="true"
              class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Next
            </a>
          ) : null}
        </div>
      </div>
    </div>
  ) as string;
}

export function ListPageContent(props: ListTableProps): string {
  const { resource, basePath } = props;
  const listEndpoint = `${basePath}/${encodeURIComponent(resource.slug)}`;

  return (
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">
            {escapeHtml(resource.label)}
          </h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Manage {escapeHtml(resource.label)} records.
          </p>
        </div>

        <a
          href={`${listEndpoint}/new`}
          class="inline-flex items-center px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-xs transition-colors"
        >
          + New {escapeHtml(resource.label)}
        </a>
      </div>

      {/* Search & Filter bar */}
      <form
        method="get"
        action={listEndpoint}
        hx-get={listEndpoint}
        hx-target="#na-table-container"
        hx-swap="outerHTML"
        hx-push-url="true"
        hx-trigger="submit, input changed delay:300ms from:input[name='search'], change from:select"
        class="flex flex-wrap items-center gap-3"
      >
        {resource.searchFields.length > 0 ? (
          <input
            type="search"
            name="search"
            value={escapeHtml(props.search ?? '')}
            placeholder={`Search ${escapeHtml(resource.searchFields.join(', '))}...`}
            class="w-full sm:w-72 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        ) : null}

        {resource.listFilter.map((filterName) => {
          const field = resource.fields.find((f) => f.name === filterName);
          if (!field) return null;
          const currentVal = props.filters?.[filterName] ?? '';

          if (field.type === 'boolean') {
            return (
              <select
                name={`filter_${escapeHtml(filterName)}`}
                class="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">{escapeHtml(field.label)}: All</option>
                <option value="true" selected={currentVal === 'true'}>
                  {escapeHtml(field.label)}: Yes
                </option>
                <option value="false" selected={currentVal === 'false'}>
                  {escapeHtml(field.label)}: No
                </option>
              </select>
            );
          }

          if (field.type === 'enum' && field.enumValues) {
            return (
              <select
                name={`filter_${escapeHtml(filterName)}`}
                class="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">{escapeHtml(field.label)}: All</option>
                {field.enumValues.map((opt) => (
                  <option value={escapeHtml(opt)} selected={currentVal === opt}>
                    {escapeHtml(opt)}
                  </option>
                ))}
              </select>
            );
          }

          return null;
        })}
      </form>

      {ListTableFragment(props)}
    </div>
  ) as string;
}
