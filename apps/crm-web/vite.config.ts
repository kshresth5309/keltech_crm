import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

declare const process: { env: Record<string, string | undefined> };

const buildSha = process.env.VITE_BUILD_SHA ?? process.env.COMMIT_REF ?? process.env.GITHUB_SHA ?? "untracked";
const buildContext = process.env.VITE_BUILD_CONTEXT ?? process.env.CONTEXT ?? "local";

export default defineConfig({
  plugins: [react()],
  define: {
    __BUILD_SHA__: JSON.stringify(buildSha),
    __BUILD_CONTEXT__: JSON.stringify(buildContext),
  },
});
