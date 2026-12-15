---
name: Library/jim-fx/silverbullet-leaflet
tags: meta/library
author: jim-fx
website: https://github.com/jim-fx/silverbullet-leaflet
files:
- leaflet.plug.js
- leaflet.editor.js
---

Embedded [Leaflet](https://leafletjs.com) map for SilverBullet. Renders a `leaflet` fenced code block as an interactive map with markers and polylines.

````markdown
```leaflet
lat: 59.025009
lng: 12.225037
zoom: 10
markers:
  - lat: 59.025009
    lng: 12.225037
    title: Start
```
````

Open `.leaflet` files to view and edit a map in fullscreen, or create one with the `Leaflet: New Map` command.

Embed a map file in a page with `![[My map.leaflet]]`:

```space-lua
syntax.define {
  name = "LeafletEmbed",
  startMarker = "!\\[\\[(?=[^\\]|]+\\.leaflet(\\|[^\\]]*)?\\]\\])",
  endMarker = "\\]\\]",
  mode = "inline",
  renderWidget = function(body, pageName)
    return leaflet.embed(body, pageName)
  end,
  -- Plain HTML can't run the map, so link to it instead
  renderHtml = function(body)
    local path = body:match("^[^|]*")
    return dom.a { class = "wiki-link", href = "/" .. path, ["data-ref"] = path, path }
  end
}
```

See the [README](https://github.com/jim-fx/silverbullet-leaflet#readme) for all options.
