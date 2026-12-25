import { defineConfig } from 'astro/config';
const host = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'https://cocimage.vercel.app');
export default defineConfig({ output: 'static', site: host, trailingSlash: 'always', build: { format: 'directory' } });
