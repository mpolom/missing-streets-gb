import Unzip from 'adm-zip';
import type { Feature, LineString, MultiLineString, Position } from 'geojson';
import { combine, parseDbf, parseShp } from 'shpjs';
import {
  DisjointSet,
  getNameCode,
  writeJsonL,
} from '@osm-conflation-engine/cli';
import { gbFile, rawFile } from './const.js';

interface RawLink {
  fictitious: 'true' | 'false';
  identifier: string;
  class: string;
  roadNumber: string;
  name1: string;
  name1_lang: string;
  name2: string;
  name2_lang: string;
  formOfWay: string;
  length: number;
  primary: 'true' | 'false';
  trunkRoad: 'true' | 'false';
  loop: 'true' | 'false';
  startNode: string;
  endNode: string;
  structure: string;
  nameTOID: string;
  numberTOID: string;
  function: string;
}
type RawLinkFeature = Feature<LineString | MultiLineString, RawLink>;

export interface RoadProperties {
  road_id: string;
  name: string;
  /** e.g. the Welsh name, if `name` is in English */
  name2?: string;
}

type Road = Feature<MultiLineString, RoadProperties>;

const round = ([lng, lat]: Position) => [+lng!.toFixed(5), +lat!.toFixed(5)];

/** reads the zip file tile-by-tile */
function* readRoadLinks(): Generator<RawLinkFeature[], void, void> {
  const zip = new Unzip(rawFile);
  for (const entry of zip.getEntries()) {
    if (!entry.entryName.endsWith('_RoadLink.shp')) continue;

    const basename = entry.entryName.slice(0, -4);

    const shp = zip.readFile(`${basename}.shp`)!;
    const prj = zip.readFile(`${basename}.prj`)!.toString();
    const dbf = zip.readFile(`${basename}.dbf`)!;
    const cpg = Buffer.from('windows-1252');

    const merged = combine([parseShp(shp, prj), parseDbf(dbf, cpg)]);
    yield <RawLinkFeature[]>merged.features;
  }
}

/** to save memory, we only keep the fields that we need */
interface ParsedLink {
  id: string;
  name1: string;
  name2: string;
  lines: Position[][];
}

// the dataset splits roads at every junction, so we need to
// rejoin adjoining links with the same name.
const links = new DisjointSet<ParsedLink>();

for (const tile of readRoadLinks()) {
  for (const link of tile) {
    const { fictitious, name1, name2, startNode, endNode } = link.properties;
    if (fictitious === 'true') continue;

    const name = name1 || name2;
    if (!name) continue;

    const nameCode = getNameCode(name);
    links.add(
      {
        id: link.properties.identifier,
        name1,
        name2,
        lines: (link.geometry.type === 'LineString'
          ? [link.geometry.coordinates]
          : link.geometry.coordinates
        ).map((line) => line.map(round)),
      },
      [`${nameCode}␞${startNode}`, `${nameCode}␞${endNode}`],
    );
  }
}

const roads = links.dump().map((street): Road => {
  const { id, name1, name2 } = street[0]!;
  return {
    type: 'Feature',
    id,
    geometry: {
      type: 'MultiLineString',
      coordinates: street.flatMap((link) => link.lines),
    },
    properties: {
      road_id: id,
      name: name1 || name2,
      ...(name1 && name2 && { name2 }),
    },
  };
});

console.info(
  `Saving ${roads.length.toLocaleString()} roads (from ${links.size.toLocaleString()} links)...`,
);
await writeJsonL(gbFile, roads);
