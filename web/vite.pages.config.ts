import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "pages",
  base: "/voice-of-terra-for-arknights/",
  plugins: [
    react(),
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
