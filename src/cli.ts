import { type Config, getNameCode, run } from '@osm-conflation-engine/cli';
import type { LineString, MultiLineString } from 'geojson';
import { gbFile, outFolder } from './const.js';
import type { RoadProperties } from './preprocess.js';

export const NAME_KEYS = [
  'name',
  'alt_name',
  'old_name',
  'official_name',
  'not:name',
];

const config: Config = {
  $schema:
    'https://unpkg.com/@osm-conflation-engine/cli/dist/config.schema.json',
  metadata: {
    project_id: 'GB-streets',
    name: 'Great Britain Missing Streets',
    description: 'Road Names from Ordnance Survey OpenRoads',
    region: 'GB',
    wiki_page: 'https://osdatahub.os.uk/data/downloads/open/OpenRoads',
    license_waiver_url:
      'https://osm.wiki/Contributors#Ordnance_Survey_OpenData',
    image_url:
      'https://upload.wikimedia.org/wikipedia/commons/1/1a/Batham_Gate_-_geograph.org.uk_-_214884.jpg',
  },
  source_data: {
    type: 'file',
    file: gbFile,
  },
  osm_data: {
    source: {
      type: 'pbf',
      pbf_url:
        'https://osm-internal.download.geofabrik.de/europe/great-britain/great-britain-latest-internal.osm.pbf',
      pbf_filter: [
        'highway+name',
        'highway+alt_name',
        'highway+old_name',
        'highway+not:name',
      ],
    },
    tags_to_keep: ['check_date', ...NAME_KEYS],
  },
  merge: {
    osm_key: null, // because we're not matching based on a ref:* tag
    dataset_column: 'road_id',
    // GB is very dense, so we use smaller sectors
    sector_resolution: 4,
  },
  output: {
    folder: outFolder,
  },
};

await run<LineString | MultiLineString, RoadProperties>(
  config,
  {
    getLocalKeyForOsm(osmFeature) {
      if (osmFeature.id.startsWith('n')) return []; // skip nodes

      return NAME_KEYS.flatMap(
        (key) => osmFeature.tags[key]?.split(';') || [],
      ).map(getNameCode);
    },
    getLocalKeyForSource(road) {
      // in Wales, roads can be named in both English and Welsh
      const { name, name2 } = road.properties;
      return [name, name2].filter((x) => x !== undefined).map(getNameCode);
    },
    mergeOneToOne: () => undefined,
    create({ source, osmCandidates }) {
      return {
        selection: osmCandidates[0]?.id,
        diff: {
          tags: { name: source.properties.name },
          geometry: source.geometry,
        },
      };
    },
  },
  {
    use_cache: true,
  },
);
