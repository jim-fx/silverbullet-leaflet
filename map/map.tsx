import "leaflet/dist/leaflet.css";
import "./map.css";
import { MapContainer, Polyline, TileLayer } from "react-leaflet";
import ReactDOM from "react-dom/client";
import { Marker } from "./icons.tsx";
import { MapData, MapDataSchema } from "./schemas.ts";
import { ZodError } from "zod";
import {
  DEFAULT_LINE_COLOR,
  TILE_ATTRIBUTION,
  TILE_REFERRER_POLICY,
  TILE_URL,
} from "./shared.ts";
import React from "react";

const configRaw = JSON.parse(
  document.getElementById("map-content")?.textContent || "{}",
);

function ErrorContent({ error }: { error: ZodError<MapData> }) {
  return (
    <div>
      <p>Invalid config</p>
      {error.issues.map((issue, i) => {
        return <div key={i}>{issue.message} - {issue.path.map(String).join(".")}</div>;
      })}
    </div>
  );
}

function App({ configRaw }: { configRaw: unknown }) {
  const res = MapDataSchema.safeParse(configRaw);
  if (res.error) {
    console.log("Invalid Map Config", res.error);
    return <ErrorContent error={res.error} />;
  }
  const config = res.data;
  const position = [config.lat, config.lng] as [number, number];

  return (
    <MapContainer center={position} zoom={config.zoom} scrollWheelZoom={false}>
      <TileLayer
        attribution={TILE_ATTRIBUTION}
        url={TILE_URL}
        referrerPolicy={TILE_REFERRER_POLICY}
      />
      {config?.markers?.map((marker, i) => <Marker key={i} {...marker} />)}
      {config?.polylines?.map((line, i) => (
        <Polyline
          key={i}
          color={line.color ?? DEFAULT_LINE_COLOR}
          positions={line.points}
        />
      ))}
    </MapContainer>
  );
}

const root = ReactDOM.createRoot(document.getElementById("app")!);
root.render(<App configRaw={configRaw} />);
