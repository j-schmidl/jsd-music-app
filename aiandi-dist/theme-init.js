// Applies the saved theme before React mounts, so the page never flashes in the
// wrong theme. Loaded as a classic, blocking script from index.html: a file
// rather than an inline script, so a strict CSP (`script-src 'self'`) allows
// it. The key matches THEME_STORAGE_KEY in src/lib/theme.ts.
(function () {
  try {
    var saved = localStorage.getItem('musik-theme');
    var theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
    document.documentElement.dataset.theme = theme;
  } catch (_) {
    document.documentElement.dataset.theme = 'dark';
  }
})();
