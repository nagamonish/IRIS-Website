// Shared formatting and cloning helpers.
window.IRIS = window.IRIS || {};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function shorten(value, max) {
  const text = String(value || '');
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

window.IRIS.utils = { clone, shorten, escapeHtml };
