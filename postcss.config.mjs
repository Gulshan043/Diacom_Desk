const config = {
  plugins: {
    '@tailwindcss/postcss': {},
    // Keeps third-party stylesheets (the report editor's theme) from loading fonts from other origins.
    './scripts/postcss-drop-remote-imports.cjs': {},
  },
};

export default config;
