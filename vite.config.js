import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // 相对路径，兼容 GitHub Pages 子路径部署
  build: {
    target: "esnext", // 支持 top-level await（角色异步加载）
  },
  esbuild: {
    target: "esnext",
  },
});
