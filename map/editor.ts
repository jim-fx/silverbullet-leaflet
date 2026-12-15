import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "./icons.css";
import "./editor.css";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import DOMPurify from "dompurify";
import type { YAMLMap } from "yaml";
import { MapDocument, type Point } from "./document.ts";
import {
  createIcon,
  DEFAULT_LINE_COLOR,
  TILE_ATTRIBUTION,
  TILE_REFERRER_POLICY,
  TILE_URL,
} from "./shared.ts";

type Field = {
  key: string;
  label: string;
  multiline?: boolean;
  required?: boolean;
  color?: boolean;
};

type Feature = {
  key: "markers" | "polylines";
  layer: L.Marker | L.Polyline;
  /** Missing for items that can be shown, but not edited */
  node?: YAMLMap;
  values: Record<string, string | undefined>;
};

const FIELDS: Record<Feature["key"], Field[]> = {
  markers: [
    { key: "title", label: "Title" },
    { key: "description", label: "Description (HTML)", multiline: true },
    { key: "icon", label: "Icon (emoji)" },
    { key: "iconBackground", label: "Icon background", color: true },
  ],
  polylines: [
    { key: "name", label: "Name", required: true },
    { key: "color", label: "Color", color: true },
  ],
};

const sb = window.silverbullet;
const mapEl = document.getElementById("map")!;
const errorEl = document.getElementById("error")!;

let current: MapDocument | null = null;
let currentPath: string | null = null;
let fileReadOnly = false;
// Editing stays off until SilverBullet confirmed the space is writable
let spaceWritable = false;

const map = L.map(mapEl, { center: [0, 0], zoom: 2 });
L.tileLayer(TILE_URL, {
  attribution: TILE_ATTRIBUTION,
  referrerPolicy: TILE_REFERRER_POLICY,
}).addTo(map);
const features = L.featureGroup().addTo(map);

map.pm.setGlobalOptions({
  layerGroup: features,
  continueDrawing: false,
  markerStyle: { icon: createIcon({}) },
  pathOptions: { color: DEFAULT_LINE_COLOR },
});

const canEdit = () => current !== null && spaceWritable && !fileReadOnly;

function changed() {
  sb.sendMessage("file-changed");
}

// --- Features ---------------------------------------------------------------

function applyStyle({ layer, values }: Feature) {
  if (layer instanceof L.Marker) {
    layer.setIcon(createIcon(values));
  } else {
    layer.setStyle({ color: values.color ?? DEFAULT_LINE_COLOR });
  }
}

function track(feature: Feature) {
  const { layer, key, node } = feature;
  layer.on("click", (e: L.LeafletMouseEvent) => {
    if (map.pm.globalDrawModeEnabled() || map.pm.globalRemovalModeEnabled()) {
      return;
    }
    openPopup(feature, e.latlng);
  });
  if (!node) return;

  const onEdit = () => {
    if (!current) return;
    if (layer instanceof L.Marker) {
      const { lat, lng } = layer.getLatLng().wrap();
      current.setPosition(node, lat, lng);
    } else {
      const points = (layer.getLatLngs() as L.LatLng[]).map(
        (p): Point => [p.lat, p.lng],
      );
      // Geoman removes the layer when too few points are left
      if (points.length < 2) return;
      current.setPoints(node, points);
    }
    map.closePopup();
    changed();
  };
  layer.on("pm:edit", onEdit);
  layer.on("pm:dragend", onEdit);
  layer.on("pm:remove", () => {
    if (!current) return;
    current.remove(key, node);
    map.closePopup();
    changed();
  });
}

function render() {
  map.closePopup();
  features.clearLayers();
  if (!current) return;
  const doc = current;

  doc.data.markers?.forEach(({ lat, lng, ...values }, i) => {
    const node = doc.node("markers", i);
    const layer = L.marker([lat, lng], {
      icon: createIcon(values),
      pmIgnore: !node,
    });
    track({ key: "markers", layer, node, values });
    layer.addTo(features);
  });
  doc.data.polylines?.forEach(({ points, ...values }, i) => {
    const node = doc.node("polylines", i);
    const layer = L.polyline(points, {
      color: values.color ?? DEFAULT_LINE_COLOR,
      pmIgnore: !node,
    });
    track({ key: "polylines", layer, node, values });
    layer.addTo(features);
  });
}

map.on("pm:create", ({ layer }) => {
  if (!current) return;
  let feature: Feature;
  if (layer instanceof L.Marker) {
    const node = current.add("markers", {});
    const { lat, lng } = layer.getLatLng().wrap();
    current.setPosition(node, lat, lng);
    feature = { key: "markers", layer, node, values: {} };
  } else if (layer instanceof L.Polyline) {
    const name = "New line";
    const node = current.add("polylines", { name });
    current.setPoints(
      node,
      (layer.getLatLngs() as L.LatLng[]).map((p): Point => [p.lat, p.lng]),
    );
    feature = { key: "polylines", layer, node, values: { name } };
  } else {
    return;
  }
  applyStyle(feature);
  track(feature);
  changed();
  openPopup(feature, undefined, true);
});

// --- Popups -----------------------------------------------------------------

function openPopup(feature: Feature, at?: L.LatLng, startInForm = false) {
  const { layer } = feature;
  const popup = L.popup();
  if (layer instanceof L.Marker) {
    popup.options.offset = layer.getIcon().options.popupAnchor;
    popup.setLatLng(layer.getLatLng());
  } else {
    popup.setLatLng(at ?? layer.getCenter());
  }
  const showForm = () => popup.setContent(createForm(feature));
  if (startInForm) showForm();
  else popup.setContent(createView(feature, showForm));
  popup.openOn(map);
}

function createView({ node, values }: Feature, onEdit: () => void) {
  const el = document.createElement("div");
  el.className = "feature-view";
  const title = values.title ?? values.name;
  if (title) {
    const heading = document.createElement("h4");
    heading.textContent = title;
    el.append(heading);
  }
  if (values.description) {
    const description = document.createElement("div");
    // This iframe has access to SilverBullet syscalls, so never run scripts
    // that come from a map file
    description.innerHTML = DOMPurify.sanitize(values.description);
    el.append(description);
  }
  if (node && canEdit()) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Edit";
    button.addEventListener("click", (e) => {
      // The button is gone after this, so Leaflet can't tell that the click
      // was inside of the popup
      e.stopPropagation();
      onEdit();
    });
    el.append(button);
  }
  return el;
}

function createForm(feature: Feature) {
  const { key, node, values } = feature;
  const form = document.createElement("form");
  form.className = "feature-form";
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    map.closePopup();
  });

  const inputs: Record<string, HTMLInputElement | HTMLTextAreaElement> = {};
  // The schema only allows a background together with an icon
  const syncBackground = () => {
    if (inputs.iconBackground) inputs.iconBackground.disabled = !values.icon;
  };

  const set = (field: string, value: string) => {
    if (!current || !node) return;
    values[field] = value || undefined;
    current.setText(node, field, value);
  };

  for (const field of FIELDS[key]) {
    const label = document.createElement("label");
    const input = document.createElement(field.multiline ? "textarea" : "input");
    input.value = values[field.key] ?? "";
    input.required = field.required ?? false;
    input.addEventListener("input", () => {
      const value = input.value.trim();
      const validColor = !field.color || !value || CSS.supports("color", value);
      input.setCustomValidity(validColor ? "" : "Not a CSS color");
      if (!input.checkValidity() || (field.required && !value)) return;
      set(field.key, value);
      if (field.key === "icon" && !value) {
        set("iconBackground", "");
        inputs.iconBackground.value = "";
        inputs.iconBackground.setCustomValidity("");
      }
      syncBackground();
      applyStyle(feature);
      changed();
    });
    inputs[field.key] = input;
    label.append(field.label, input);
    form.append(label);
  }
  syncBackground();

  const done = document.createElement("button");
  done.textContent = "Done";
  form.append(done);
  return form;
}

// --- Controls ---------------------------------------------------------------

const SaveViewControl = L.Control.extend({
  onAdd() {
    const container = L.DomUtil.create("div", "leaflet-bar");
    const button = L.DomUtil.create("a", "save-view", container);
    button.href = "#";
    button.role = "button";
    button.title = "Use current view as start view";
    button.ariaLabel = button.title;
    button.textContent = "⌂";
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.on(button, "click", (e) => {
      L.DomEvent.preventDefault(e);
      if (!current) return;
      const { lat, lng } = map.getCenter().wrap();
      current.setView(lat, lng, map.getZoom());
      changed();
    });
    return container;
  },
});
const saveViewControl = new SaveViewControl({ position: "topleft" });

function updateControls() {
  map.pm.disableDraw();
  map.pm.disableGlobalEditMode();
  map.pm.disableGlobalDragMode();
  map.pm.disableGlobalRemovalMode();
  if (canEdit()) {
    map.pm.addControls({
      position: "topleft",
      drawMarker: true,
      drawPolyline: true,
      drawCircleMarker: false,
      drawRectangle: false,
      drawPolygon: false,
      drawCircle: false,
      drawText: false,
      editMode: true,
      dragMode: true,
      cutPolygon: false,
      removalMode: true,
      rotateMode: false,
    });
    saveViewControl.addTo(map);
  } else {
    map.pm.removeControls();
    saveViewControl.remove();
  }
}

// --- SilverBullet -----------------------------------------------------------

sb.addEventListener("file-open", (event) => {
  const { data, meta } = (event as CustomEvent).detail as {
    data: Uint8Array;
    meta: { name: string; perm: "ro" | "rw" };
  };
  const text = new TextDecoder().decode(data);
  const isReload = meta.name === currentPath;
  // Reloads without a change shouldn't interrupt what the user is doing
  if (isReload && current?.toString() === text) return;

  // Drop the old document first, so a failure can't leave it editable (and
  // saveable) under the path of the new one
  current = null;
  currentPath = meta.name;
  fileReadOnly = meta.perm === "ro";
  let error: unknown;
  try {
    current = MapDocument.parse(text);
  } catch (e) {
    error = e;
  }

  mapEl.hidden = !current;
  errorEl.hidden = !!current;
  updateControls();
  if (current) {
    map.invalidateSize();
    if (!isReload) {
      const { lat, lng, zoom } = current.data;
      map.setView([lat, lng], zoom, { animate: false });
    }
  } else {
    errorEl.querySelector("pre")!.textContent = error instanceof Error
      ? error.message
      : String(error);
  }
  render();
});

sb.addEventListener("request-save", () => {
  // Never write back a file that couldn't be parsed
  if (!current) return;
  // This has to stay synchronous: SilverBullet saves to whichever path is open
  // when the reply arrives, a late one would end up in the next file
  sb.sendMessage("file-saved", {
    data: new TextEncoder().encode(current.toString()),
  });
});

sb.addEventListener("focus", () => window.focus());

sb.syscall("system.getMode").then((mode) => {
  spaceWritable = mode === "rw";
  updateControls();
}).catch((e) => console.error("Couldn't determine the space mode", e));
