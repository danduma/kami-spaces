import { defineConfig } from "vite";
// @kami/apps comes from Kami's shared packages. It has to use the React of this app.
export default defineConfig({
  base: "./",
  resolve: { dedupe: ["react", "react-dom"] },
});
