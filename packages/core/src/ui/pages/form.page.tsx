import type { FieldSchema } from '../../interfaces/adapter.interface';
import type { ResolvedResource } from '../../interfaces/resource.interface';
import { escapeHtml } from '../safe-html';

export interface ResourceFormProps {
  basePath: string;
  resource: ResolvedResource;
  mode: 'create' | 'edit';
  record?: Record<string, unknown>;
  errors?: Record<string, string[]>;
  csrfToken: string;
}

function formatInputValue(field: FieldSchema, raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (field.type === 'json' && typeof raw === 'object') {
    return JSON.stringify(raw, null, 2);
  }
  if (raw instanceof Date) {
    if (field.type === 'date') return raw.toISOString().slice(0, 10);
    return raw.toISOString().slice(0, 16);
  }
  return String(raw);
}

function renderFieldControl(
  field: FieldSchema,
  value: unknown,
  readonly: boolean,
  basePath: string,
): string {
  const inputBaseClass =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60';
  const name = escapeHtml(field.name);
  const strVal = formatInputValue(field, value);

  if (field.type === 'boolean') {
    const checked =
      value === true || value === 'true' || value === 'on' || value === 1;
    return (
      <label class="inline-flex items-center gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          name={name}
          value="true"
          checked={checked}
          disabled={readonly}
          class="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
        />
        <span class="text-slate-600 dark:text-slate-300">Enabled</span>
      </label>
    ) as string;
  }

  if (field.type === 'enum' && field.enumValues) {
    return (
      <select
        name={name}
        disabled={readonly}
        required={!field.isNullable}
        class={inputBaseClass}
      >
        {field.isNullable ? <option value="">— None —</option> : null}
        {field.enumValues.map((opt) => (
          <option value={escapeHtml(opt)} selected={strVal === opt}>
            {escapeHtml(opt)}
          </option>
        ))}
      </select>
    ) as string;
  }

  if (field.type === 'text' || field.type === 'json') {
    return (
      <textarea
        name={name}
        rows={field.type === 'json' ? '5' : '4'}
        disabled={readonly}
        required={!field.isNullable}
        class={`${inputBaseClass} ${field.type === 'json' ? 'font-mono text-xs' : ''}`}
      >
        {escapeHtml(strVal)}
      </textarea>
    ) as string;
  }

  if (field.type === 'relation' && field.relation) {
    const relEndpoint = `${basePath}/_relations/${encodeURIComponent(field.relation.targetSlug)}`;
    return (
      <div
        x-data={`{ open: false, selectedId: '${escapeHtml(strVal)}' }`}
        class="relative space-y-1.5"
      >
        <input
          type="text"
          name={name}
          x-model="selectedId"
          value={escapeHtml(strVal)}
          disabled={readonly}
          required={!field.isNullable}
          placeholder={`ID or search ${escapeHtml(field.relation.targetSlug)}...`}
          class={inputBaseClass}
        />
        {!readonly ? (
          <div>
            <input
              type="search"
              name="q"
              placeholder={`Search ${escapeHtml(field.relation.targetSlug)}...`}
              hx-get={relEndpoint}
              hx-trigger="focus, input changed delay:250ms"
              hx-target={`#na-rel-results-${name}`}
              x-on:focus="open = true"
              class="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <div
              id={`na-rel-results-${name}`}
              x-show="open"
              {...{ 'x-on:click.outside': 'open = false' }}
              class="mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm empty:hidden"
            ></div>
          </div>
        ) : null}
      </div>
    ) as string;
  }

  const htmlType =
    field.type === 'number'
      ? 'number'
      : field.type === 'date'
        ? 'date'
        : field.type === 'datetime'
          ? 'datetime-local'
          : 'text';

  return (
    <input
      type={htmlType}
      name={name}
      step={field.type === 'number' ? 'any' : undefined}
      value={escapeHtml(strVal)}
      disabled={readonly}
      required={!field.isNullable && !readonly}
      class={inputBaseClass}
    />
  ) as string;
}

export function ResourceFormFragment(props: ResourceFormProps): string {
  const { resource, mode, record, errors, basePath, csrfToken } = props;
  const pkVal = record ? String(record[resource.primaryKey] ?? '') : '';
  const actionUrl =
    mode === 'create'
      ? `${basePath}/${encodeURIComponent(resource.slug)}`
      : `${basePath}/${encodeURIComponent(resource.slug)}/${encodeURIComponent(pkVal)}`;
  const readonlySet = new Set(resource.readonlyFields);

  const visibleFields =
    mode === 'create'
      ? resource.editableFields
      : resource.fields;

  return (
    <form
      id="na-resource-form"
      method="post"
      action={actionUrl}
      hx-post={actionUrl}
      hx-target="#na-resource-form"
      hx-swap="outerHTML"
      class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5 max-w-2xl"
    >
      <input type="hidden" name="_csrf" value={csrfToken} />

      {errors?._form?.length ? (
        <div class="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {errors._form.map((msg) => (
            <div>{escapeHtml(msg)}</div>
          ))}
        </div>
      ) : null}

      {visibleFields.map((field) => {
        const isReadonly = readonlySet.has(field.name) || !field.isEditable;
        const fieldErrors = errors?.[field.name];
        const value = record ? record[field.name] : undefined;

        return (
          <div class="space-y-1.5">
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {escapeHtml(field.label)}
              {!field.isNullable && !isReadonly ? (
                <span class="text-rose-500 ml-0.5">*</span>
              ) : null}
            </label>

            {renderFieldControl(field, value, isReadonly, basePath)}

            {fieldErrors?.length ? (
              <p class="text-xs text-rose-600 dark:text-rose-400">
                {escapeHtml(fieldErrors.join(' '))}
              </p>
            ) : null}
          </div>
        );
      })}

      <div class="pt-2 flex items-center gap-3">
        <button
          type="submit"
          class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
        >
          {mode === 'create' ? 'Create' : 'Save Changes'}
        </button>
        <a
          href={`${basePath}/${encodeURIComponent(resource.slug)}`}
          class="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Cancel
        </a>
      </div>
    </form>
  ) as string;
}

export function ResourceFormPageContent(props: ResourceFormProps): string {
  const { resource, mode, record } = props;
  const pkVal = record ? String(record[resource.primaryKey] ?? '') : '';

  return (
    <div class="space-y-5">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">
          {mode === 'create'
            ? `New ${escapeHtml(resource.label)}`
            : `Edit ${escapeHtml(resource.label)} #${escapeHtml(pkVal)}`}
        </h1>
      </div>

      {ResourceFormFragment(props)}
    </div>
  ) as string;
}

export function RelationOptionsFragment(
  options: { id: string | number; label: string }[],
): string {
  if (options.length === 0) {
    return '<div class="px-3 py-2 text-xs text-slate-400">No matches</div>';
  }
  return options
    .map(
      (opt) =>
        `<button type="button" x-on:click="selectedId = '${escapeHtml(opt.id)}'; open = false" class="w-full text-left px-3 py-1.5 text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950 flex justify-between cursor-pointer"><span>${escapeHtml(opt.label)}</span><span class="text-slate-400">#${escapeHtml(opt.id)}</span></button>`,
    )
    .join('');
}
