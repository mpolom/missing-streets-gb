import { join } from 'node:path';

const dataFolder = join(import.meta.dirname, '../data');
export const rawFile = join(dataFolder, 'gb-roads-raw.zip');
export const gbFile = join(dataFolder, 'gb-roads.geo.jsonl');
export const outFolder = join(import.meta.dirname, '../out');
