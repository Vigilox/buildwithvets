import { defineConfig } from 'astro/config';

// Every page is rendered to plain HTML at build time. The Worker in worker/ only handles /api/*.
export default defineConfig({
  site: 'https://buildwithvets.org',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
