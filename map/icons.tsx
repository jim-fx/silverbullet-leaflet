import { Marker as LeafletMarker, Popup } from "react-leaflet";
import { MarkerData } from "./schemas.ts";
import { createIcon, sanitizeDescription } from "./shared.ts";
import React from "react";

export const Marker = (
  { lat, lng, title, description, iconBackground, icon }: MarkerData,
) => (
  <LeafletMarker
    position={[lat, lng]}
    title={title}
    icon={createIcon({ icon, iconBackground })}
  >
    {(title || description) && (
      <Popup>
        {title && <h4>{title}</h4>}
        {description && (
          <div
            dangerouslySetInnerHTML={{
              __html: sanitizeDescription(description),
            }}
          />
        )}
      </Popup>
    )}
  </LeafletMarker>
);
