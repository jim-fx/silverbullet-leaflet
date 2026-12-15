import {
  asset,
  editor as sbEditor,
  space,
} from "@silverbulletmd/silverbullet/syscalls";
import { syscall } from "@silverbulletmd/silverbullet/syscall";
import type { Path } from "@silverbulletmd/silverbullet/lib/ref";
import {
  BasenameIndex,
  resolvePath,
} from "@silverbulletmd/silverbullet/lib/resolve_path";
import type {
  CodeWidgetContent,
  DocumentEditorContent,
} from "@silverbulletmd/silverbullet/type/client";
import { EMPTY_MAP } from "./map/empty_map.ts";

async function buildMap(data: unknown): Promise<CodeWidgetContent> {
  const mapJs = await asset.readAsset("leaflet", "assets/map.js");
  const mapCss = await asset.readAsset("leaflet", "assets/map.css");
  // Titles may come from page content, so don't let them close the script tag
  const json = JSON.stringify(data ?? {}).replaceAll("<", "\\u003c");
  return {
    html: `
      <style>${mapCss}</style>
      <script type="application/json" id="map-content">${json}</script>
      <div id="app"></div>
    `,
    script: mapJs,
  };
}

export async function widget(bodyText: string): Promise<CodeWidgetContent> {
  return buildMap(await syscall("yaml.parse", bodyText));
}

async function buildLuaWidget(data: unknown) {
  return {
    _isWidget: true,
    sandbox: true,
    display: "block",
    ...(await buildMap(data)),
  };
}

export async function render(config: Record<string, unknown>) {
  const data = { ...config };
  // An empty Lua table (e.g. a query without results) arrives as {}, not []
  for (const key of ["markers", "polylines"]) {
    const value = data[key];
    if (value && !Array.isArray(value) && Object.keys(value).length === 0) {
      data[key] = [];
    }
  }
  return buildLuaWidget(data);
}

/**
 * Renders the body of a `![[Some map.leaflet]]` embed, see the syntax
 * definition in PLUG.md. Paths resolve the same way as in wiki links.
 */
export async function embed(body: string, pageName: string) {
  const index = new BasenameIndex();
  index.rebuild((await space.listFiles()).map(({ name }) => name));
  const { path, exists } = resolvePath(
    body.split("|")[0].trim() as Path,
    `${pageName}.md`,
    index,
  );
  if (!exists) throw new Error(`${path} does not exist`);
  const text = new TextDecoder().decode(await space.readFile(path));
  return buildLuaWidget(await syscall("yaml.parse", text));
}

const EDITOR_FILE = "leaflet.editor.js";

/**
 * The editor bundle is only read once a `.leaflet` file is opened, see
 * map/build.js for why it's not a plug asset.
 */
async function readEditorBundle(): Promise<string | undefined> {
  const file = (await space.listFiles()).find(({ name }) =>
    name.startsWith("Library/") && name.endsWith(`/${EDITOR_FILE}`)
  );
  if (!file) return;
  return new TextDecoder().decode(await space.readFile(file.name));
}

/** Document editor for `.leaflet` files, see map/editor.ts */
export async function editor(): Promise<DocumentEditorContent> {
  const js = await readEditorBundle();
  if (!js) {
    return {
      html: `<p style="padding: 2rem; font-family: system-ui; background: white">
        <code>${EDITOR_FILE}</code> is missing. Update the Leaflet library, or
        copy the file into the <code>Library</code> folder next to
        <code>leaflet.plug.js</code>.
      </p>`,
    };
  }
  return {
    html: `<!DOCTYPE html>
      <html>
        <head><meta charset="utf-8"></head>
        <body>
          <div id="app">
            <div id="map"></div>
            <div id="error" hidden>
              <h3>This map can't be displayed</h3>
              <p>The file is left untouched until this is fixed:</p>
              <pre></pre>
            </div>
          </div>
          <script>${js}</script>
        </body>
      </html>`,
  };
}

export async function newMap() {
  const input = (await sbEditor.prompt("Name of the new map:"))?.trim();
  if (!input) return;
  const path = input.endsWith(".leaflet") ? input : `${input}.leaflet`;
  if (await space.fileExists(path)) {
    await sbEditor.flashNotification(`${path} already exists`, "error");
    return;
  }
  await space.writeDocument(path, new TextEncoder().encode(EMPTY_MAP));
  await sbEditor.navigate(path);
}
