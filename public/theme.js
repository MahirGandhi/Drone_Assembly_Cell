(() => {
  const key = 'x500-color-theme';
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const validTheme = value => value === 'light' || value === 'dark' ? value : null;
  let preferredTheme = null;
  let toggle;

  try {
    preferredTheme = validTheme(localStorage.getItem(key));
  } catch {
    // A storage restriction should not disable the button for the current page.
  }

  function applyTheme() {
    const theme = preferredTheme ?? (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(theme === 'dark'));
      toggle.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    }
  }

  applyTheme();
  system.addEventListener('change', applyTheme);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preferredTheme = validTheme(event.newValue);
    applyTheme();
  });
  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.getElementById('theme-toggle');
    applyTheme();
    toggle.addEventListener('click', () => {
      preferredTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      try {
        localStorage.setItem(key, preferredTheme);
      } catch {
        // Keep the in-memory preference until this page closes.
      }
    });
  });
})();
