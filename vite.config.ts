import { defineConfig, type Plugin } from "vite";
import { fresh } from "@fresh/plugin-vite";

/**
 * Keeps npm packages out of the server bundle; Deno loads them from
 * node_modules at runtime. The Fresh plugin forces `noExternal: true`, but it
 * honours modules another plugin marks external. Needed for the MongoDB
 * driver: it is CommonJS, and bundling it breaks its module init order.
 */
function serverExternals(packages: string[]): Plugin {
  return {
    name: "server-externals",
    // Must run before Fresh's own pre-resolver and Vite's resolver.
    enforce: "pre",
    applyToEnvironment: (env) => env.name === "ssr",
    resolveId(id) {
      if (packages.some((pkg) => id === pkg || id.startsWith(`${pkg}/`))) {
        return { id, external: true };
      }
    },
  };
}

export default defineConfig({
  plugins: [serverExternals(["mongodb"]), fresh()],
  environments: {
    ssr: {
      // Dev server: explicitly listed packages stay external even though
      // the Fresh plugin sets `noExternal: true`.
      resolve: { external: ["mongodb"] },
      build: {
        rollupOptions: {
          // Fresh's generated _fresh/server.js imports server-entry.mjs, but
          // `"type": "module"` in package.json makes Vite emit `.js`.
          output: { entryFileNames: "[name].mjs" },
        },
      },
    },
  },
});
