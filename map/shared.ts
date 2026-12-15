import "./icons.css";
import DOMPurify from "dompurify";
import L, { DivIcon, Icon } from "leaflet";
import markerContent from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import plugConfig from "virtual:config";
import type { MarkerData } from "./schemas.ts";

export const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION =
  `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | v${plugConfig.version}`;
// SilverBullet pages use a "no-referrer" policy, which widget iframes inherit.
// OSM blocks tile requests without a Referer, so opt the tiles back in.
export const TILE_REFERRER_POLICY = "strict-origin-when-cross-origin";

export const DEFAULT_LINE_COLOR = "black";

const defaultIcon = L.icon({
  iconUrl: markerContent,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

export function createIcon(
  { icon, iconBackground }: Pick<MarkerData, "icon" | "iconBackground">,
): Icon | DivIcon {
  if (!icon) return defaultIcon;
  const el = document.createElement("div");
  el.className = "emoji-icon";
  el.textContent = icon;
  el.style.background = iconBackground ?? "white";
  return L.divIcon({
    html: el,
    className: "",
    iconSize: [30, 30],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
  });
}

/**
 * Descriptions are HTML from files in the space. Maps run in iframes that have
 * access to SilverBullet, so never run scripts that are part of them.
 */
export function sanitizeDescription(html: string): string {
  // Without a target, links would replace the map inside of its iframe
  return DOMPurify.sanitize(html, { ADD_ATTR: ["target"] });
}
