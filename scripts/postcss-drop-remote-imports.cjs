/**
 * PostCSS plugin: removes `@import` rules that load stylesheets from another
 * origin (http:, https: or protocol-relative URLs).
 *
 * The Syncfusion theme used by the report editor starts with
 * `@import url("https://fonts.googleapis.com/...")` to fetch the Inter font.
 * DICOM Desk loads nothing from other origins: the production Content
 * Security Policy would block the request anyway, and in development it would
 * tell Google that the app is open. The app already serves Inter itself
 * (next/font), and the editor theme is pointed at it in report-editor.css.
 *
 * CommonJS because Next.js loads PostCSS plugins with require().
 */
const REMOTE = /^\s*(?:url\(\s*)?["']?(?:https?:)?\/\//i;

const plugin = () => ({
  postcssPlugin: 'drop-remote-imports',
  OnceExit(root) {
    root.walkAtRules('import', (rule) => {
      if (REMOTE.test(rule.params)) rule.remove();
    });
  },
});
plugin.postcss = true;

module.exports = plugin;
