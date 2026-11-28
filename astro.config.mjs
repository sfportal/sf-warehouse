// Astro tạo web tĩnh vào dist/; API nằm ở functions/ (Cloudflare Pages Functions).
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  outDir: './dist',
  build: { format: 'directory' },
  trailingSlash: 'ignore',
});
