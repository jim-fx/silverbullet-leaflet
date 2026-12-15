import "leaflet/dist/leaflet.css";
import "./map.css";
import { MapContainer, Polyline, TileLayer } from "react-leaflet";
import ReactDOM from "react-dom/client";
import { Marker } from "./icons.tsx";
import { MapData, MapDataSchema } from "./schemas.ts";
import { ZodError } from "zod";
import plugConfig from "virtual:config";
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
        attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | v${plugConfig.version}`}
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        // SilverBullet pages use a "no-referrer" policy, which widget iframes inherit.
        // OSM blocks tile requests without a Referer, so opt the tiles back in.
        referrerPolicy="strict-origin-when-cross-origin"
      />
      {config?.markers?.map((marker, i) => <Marker key={i} {...marker} />)}
      {config?.polylines?.map((line, i) => (
        <Polyline
          key={i}
          color={line.color ?? "black"}
          positions={line.points}
        />
      ))}
    </MapContainer>
  );
}

const root = ReactDOM.createRoot(document.getElementById("app")!);
root.render(<App configRaw={configRaw} />);
