import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import process from "node:process";

// Read and parse YAML config
const configPath = path.resolve("../leaflet.plug.yaml");
const fileContent = fs.readFileSync(configPath, "utf-8");

const configPlugin = {
  name: "inject-config",
  setup(build) {
    build.onResolve({ filter: /^virtual:config$/ }, (args) => {
      return { path: args.path, namespace: "config-ns" };
    });

    build.onLoad({ filter: /.*/, namespace: "config-ns" }, () => {
      return {
        contents: `export default ${JSON.stringify(YAML.parse(fileContent))};`,
        loader: "js",
      };
    });
  },
};

const options = {
  bundle: true,
  minify: true,
  loader: {
    ".png": "dataurl",
  },
  format: "iife",
  plugins: [configPlugin],
};

/**
 * The fullscreen editor (including Geoman) is a separate file next to the plug
 * instead of an asset, as assets are part of the plug that every client loads
 * on startup. The CSS is inlined to keep it a single file.
 */
async function buildEditor() {
  const { outputFiles } = await build({
    ...options,
    entryPoints: ["editor.ts"],
    outdir: "out",
    write: false,
  });
  const output = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
  const css = JSON.stringify(output(".css"));
  fs.writeFileSync(
    "../leaflet.editor.js",
    `{const s=document.createElement("style");s.textContent=${css};document.head.append(s)}\n${
      output(".js")
    }`,
  );
}

Promise.all([
  build({ ...options, entryPoints: ["map.tsx"], outfile: "../assets/map.js" }),
  buildEditor(),
]).then(() => {
  console.log("✅ Build complete");
}).catch((error) => {
  console.error("❌ Build failed:", error);
  process.exit(1);
});
