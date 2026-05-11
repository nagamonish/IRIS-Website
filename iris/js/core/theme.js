// Theme preference, persistence, and toggle behavior shared by slideshow and platform.
window.IRIS = window.IRIS || {};

const THEME_STORAGE_KEY = 'sightline-theme';
const themeToggleButton = document.getElementById('themeToggle');

function getPreferredTheme() {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === 'light' || storedTheme === 'dark') return storedTheme;
  } catch (error) {
    // Ignore storage issues and fall back to system preference.
  }

  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(theme) {
  document.body.setAttribute('data-theme', theme);

  if (!themeToggleButton) return;

  const nextThemeLabel = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  themeToggleButton.setAttribute('aria-label', nextThemeLabel);
  themeToggleButton.setAttribute('title', nextThemeLabel);
  themeToggleButton.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
}

function bindThemeToggle() {
  if (!themeToggleButton) return;
  themeToggleButton.addEventListener('click', () => {
    const nextTheme = document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(nextTheme);

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch (error) {
      // Ignore storage issues; the switch still works for the current session.
    }
  });
}

window.IRIS.theme = { applyTheme, getPreferredTheme, bindThemeToggle };

bindThemeToggle();
applyTheme(getPreferredTheme());
