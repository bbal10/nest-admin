import { escapeHtml } from '../safe-html';

export interface LoginPageProps {
  brandTitle: string;
  basePath: string;
  csrfToken: string;
  defaultTheme: 'system' | 'light' | 'dark';
  error?: string;
  email?: string;
}

export function LoginPage(props: LoginPageProps): string {
  return (
    '<!doctype html>' +
    (
      <html lang="en" data-default-theme={props.defaultTheme}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{`Sign In — ${escapeHtml(props.brandTitle)}`}</title>
          <link rel="stylesheet" href={`${props.basePath}/_assets/admin.css`} />
          <script src={`${props.basePath}/_assets/admin.js`} defer></script>
        </head>
        <body class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
          <div class="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <h1 class="text-xl font-semibold mb-1">{escapeHtml(props.brandTitle)}</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400 mb-6">
              Sign in to access the admin panel.
            </p>

            {props.error ? (
              <div class="mb-4 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
                {escapeHtml(props.error)}
              </div>
            ) : null}

            <form method="post" action={`${props.basePath}/login`} class="space-y-4">
              <input type="hidden" name="_csrf" value={props.csrfToken} />

              <div>
                <label class="block text-sm font-medium mb-1" for="email">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={escapeHtml(props.email ?? '')}
                  class="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label class="block text-sm font-medium mb-1" for="password">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  class="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                class="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 text-sm transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </form>
          </div>
        </body>
      </html>
    )
  );
}
