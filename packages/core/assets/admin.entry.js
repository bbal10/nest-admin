import htmx from 'htmx.org';
import Alpine from 'alpinejs';

window.htmx = htmx;
window.Alpine = Alpine;

// Dark mode initializer
(function initTheme() {
  const stored = localStorage.getItem('na-theme');
  const defaultTheme = document.documentElement.dataset.defaultTheme || 'system';
  const theme = stored || defaultTheme;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (theme === 'dark' || (theme === 'system' && prefersDark)) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
})();

window.naToggleTheme = function () {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('na-theme', isDark ? 'dark' : 'light');
};

// Toast notification listener for HX-Trigger: {"naToast": {"message": "...", "variant": "success"}}
document.addEventListener('naToast', (evt) => {
  const detail = evt.detail || {};
  const container = document.getElementById('na-toast-container');
  if (!container || !detail.message) return;

  const variant = detail.variant || 'success';
  const colors = {
    success: 'bg-emerald-600 text-white',
    warning: 'bg-amber-600 text-white',
    danger: 'bg-rose-600 text-white',
  };

  const el = document.createElement('div');
  el.className = `px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium transition-opacity duration-300 ${colors[variant] || colors.success}`;
  el.textContent = String(detail.message);
  container.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3500);
});

Alpine.start();
