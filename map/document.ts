import {
  type Document,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
  type YAMLMap,
  YAMLSeq,
} from "yaml";
import { type MapData, MapDataSchema } from "./schemas.ts";

const EMPTY_MAP = "lat: 20\nlng: 0\nzoom: 2\n";

export type Point = [number, number];
type ListKey = "markers" | "polylines";

/** 6 decimals is ~10cm, anything beyond that is just noise in the file */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * A map file. Edits are applied to the YAML nodes instead of re-serializing
 * the data, so comments, unknown keys and formatting survive.
 */
export class MapDocument {
  private constructor(private doc: Document, readonly data: MapData) {}

  /** Throws an error with a readable message if the file isn't a valid map */
  static parse(text: string): MapDocument {
    const doc = parseDocument(text.trim() === "" ? EMPTY_MAP : text);
    if (doc.errors.length > 0) {
      throw new Error(doc.errors.map((e) => e.message).join("\n\n"));
    }
    const res = MapDataSchema.safeParse(doc.toJS());
    if (!res.success) {
      throw new Error(
        res.error.issues
          .map((i) => `${i.path.map(String).join(".") || "file"}: ${i.message}`)
          .join("\n"),
      );
    }
    return new MapDocument(doc, res.data);
  }

  toString(): string {
    return this.doc.toString({ flowCollectionPadding: false, lineWidth: 0 });
  }

  /** The node of an existing item, undefined if it can't be edited (aliases) */
  node(key: ListKey, index: number): YAMLMap | undefined {
    const list = this.doc.get(key);
    const item = isSeq(list) ? list.items[index] : undefined;
    return isMap(item) ? item : undefined;
  }

  setView(lat: number, lng: number, zoom: number) {
    this.doc.set("lat", round(lat));
    this.doc.set("lng", round(lng));
    this.doc.set("zoom", zoom);
  }

  add(key: ListKey, value: Record<string, unknown>): YAMLMap {
    let list = this.doc.get(key);
    if (!isSeq(list)) {
      list = new YAMLSeq();
      this.doc.set(key, list);
    }
    const seq = list as YAMLSeq;
    if (seq.items.length === 0) seq.flow = false;
    const node = this.doc.createNode(value) as YAMLMap;
    seq.items.push(node);
    return node;
  }

  remove(key: ListKey, node: YAMLMap) {
    const list = this.doc.get(key);
    if (!isSeq(list)) return;
    const index = list.items.indexOf(node);
    if (index === -1) return;
    list.items.splice(index, 1);
    if (list.items.length === 0) this.doc.delete(key);
  }

  setPosition(node: YAMLMap, lat: number, lng: number) {
    node.set("lat", round(lat));
    node.set("lng", round(lng));
  }

  /** Sets a text field, an empty value removes it */
  setText(node: YAMLMap, key: string, value: string) {
    if (value) node.set(key, value);
    else node.delete(key);
  }

  setPoints(node: YAMLMap, points: Point[]) {
    const existing = node.get("points");
    const old = isSeq(existing) ? [...existing.items] : [];
    const unused = new Map<string, unknown[]>();
    for (const item of old) {
      const key = pointKey(item);
      if (!key) continue;
      unused.set(key, [...(unused.get(key) ?? []), item]);
    }
    const items = points.map(([lat, lng]) => {
      const point = [round(lat), round(lng)];
      // Reuse nodes of unchanged points to keep their comments and precision
      const reused = unused.get(point.join())?.shift();
      if (reused) return reused;
      const created = this.doc.createNode(point) as YAMLSeq;
      created.flow = true;
      return created;
    });
    if (isSeq(existing)) {
      existing.items = items;
    } else {
      const seq = new YAMLSeq();
      seq.items = items;
      node.set("points", seq);
    }
  }
}

function pointKey(item: unknown): string | undefined {
  if (!isSeq(item)) return;
  const values = item.items.map((v) => (isScalar(v) ? v.value : undefined));
  if (values.every((v) => typeof v === "number")) {
    return values.map(round).join();
  }
}
