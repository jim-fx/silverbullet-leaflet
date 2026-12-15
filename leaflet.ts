import { asset } from "@silverbulletmd/silverbullet/syscalls";
import { syscall } from "@silverbulletmd/silverbullet/syscall";
import type { CodeWidgetContent } from "@silverbulletmd/silverbullet/type/client";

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

export async function render(config: Record<string, unknown>) {
  const data = { ...config };
  // An empty Lua table (e.g. a query without results) arrives as {}, not []
  for (const key of ["markers", "polylines"]) {
    const value = data[key];
    if (value && !Array.isArray(value) && Object.keys(value).length === 0) {
      data[key] = [];
    }
  }
  return {
    _isWidget: true,
    sandbox: true,
    display: "block",
    ...(await buildMap(data)),
  };
}
