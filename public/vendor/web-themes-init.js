/*!
 * web-themes — Synchronous FOUC-prevention bootstrap script
 * CSP-compatible: load as an external classic script in <head> before stylesheets render.
 * Optional configuration via <meta name="web-themes" content='{"namespace":"my-app","theme":"default","mode":"system","style":"modern"}'>
 * or data attributes on this <script> tag:
 *   data-namespace="my-app" data-default-theme="paper" data-default-mode="system" data-default-style="editorial"
 */
(function () {
  var THEMES = ['default', 'graphite', 'paper', 'nordic', 'forest', 'pastel', 'high-contrast'];
  var MODES = ['light', 'dark', 'system'];
  var STYLES = ['modern', 'minimal', 'editorial', 'soft'];

  function readConfig() {
    var cfg = {
      namespace: 'web-themes',
      theme: 'default',
      mode: 'system',
      style: 'modern',
    };
    try {
      var script = document.currentScript;
      if (script) {
        if (script.dataset.namespace) cfg.namespace = script.dataset.namespace;
        if (script.dataset.defaultTheme) cfg.theme = script.dataset.defaultTheme;
        if (script.dataset.defaultMode) cfg.mode = script.dataset.defaultMode;
        if (script.dataset.defaultStyle) cfg.style = script.dataset.defaultStyle;
      } else {
        var meta = document.querySelector('meta[name="web-themes"]');
        if (meta && meta.content) {
          var parsed = JSON.parse(meta.content);
          if (parsed && typeof parsed === 'object') {
            if (parsed.namespace) cfg.namespace = String(parsed.namespace);
            if (parsed.theme) cfg.theme = String(parsed.theme);
            if (parsed.mode) cfg.mode = String(parsed.mode);
            if (parsed.style) cfg.style = String(parsed.style);
          }
        }
      }
    } catch (e) {
      // Ignore malformed config
    }
    return cfg;
  }

  var cfg = readConfig();
  var saved = null;
  try {
    var raw = window.localStorage.getItem(cfg.namespace + ':preferences');
    if (raw) saved = JSON.parse(raw);
  } catch (e) {
    saved = null;
  }

  var theme = saved && THEMES.indexOf(saved.theme) !== -1 ? saved.theme : cfg.theme;
  var mode = saved && MODES.indexOf(saved.mode) !== -1 ? saved.mode : cfg.mode;
  var style = saved && STYLES.indexOf(saved.style) !== -1 ? saved.style : cfg.style;

  if (THEMES.indexOf(theme) === -1) theme = 'default';
  if (MODES.indexOf(mode) === -1) mode = 'system';
  if (STYLES.indexOf(style) === -1) style = 'modern';

  var resolved = mode;
  if (mode === 'system') {
    try {
      resolved =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    } catch (e) {
      resolved = 'light';
    }
  }

  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-mode', mode);
  root.setAttribute('data-resolved-mode', resolved);
  root.setAttribute('data-style', style);
  root.setAttribute('data-wt-schema', '1');
  if (root.style) {
    root.style.colorScheme = resolved;
  }
})();
