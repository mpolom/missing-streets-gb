import { promises as fs } from 'node:fs';
import { dirname } from 'node:path';
import { curl } from '@osm-conflation-engine/cli';
import { rawFile } from './const.js';

await fs.mkdir(dirname(rawFile), { recursive: true });
await curl(
  'https://api.os.uk/downloads/v1/products/OpenRoads/downloads?area=GB&format=ESRI%C2%AE+Shapefile&redirect',
  rawFile,
  { 'User-Agent': 'https://github.com/k-yle/missing-streets-gb' },
);
