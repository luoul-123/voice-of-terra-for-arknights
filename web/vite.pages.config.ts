import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import {collectPagesResources} from "./scripts/pages-resources.mjs";

const {stories,missing,unindexed}=collectPagesResources("pages");
export default defineConfig({
  root: "pages",
  base: "/voice-of-terra-for-arknights/",
  define: {__PAGES_STORIES__:JSON.stringify(stories)},
  plugins: [
    react(),
    {
      name: "pages-story-resources",
      buildStart() {
        for(const [name,file] of missing)this.warn(`无法解析立绘 ${name}（${file}）`);
        if(unindexed.size)this.info(`${unindexed.size} 个立绘名称未收录，沿用 AVG 路径规则`);
      }
    },
    {
      name: "mobile-reader-stage",
      enforce: "pre",
      transform(css,id) {
        if (!id.endsWith(".css?reader-stage")) return;
        // On a rotated phone, breakpoints and lengths follow the reading stage.
        return css.replace(/@media\(\s*(?=(?:min|max)-width:)/g,"@container reader-viewport (")
          .replace(/(\d)(?:dvh|vh)\b/g,"$1cqh").replace(/(\d)vw\b/g,"$1cqw");
      }
    }
  ],
  build: {outDir: "../dist-pages", emptyOutDir: true},
});
