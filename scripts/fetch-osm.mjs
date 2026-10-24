#!/usr/bin/env node
/**
 * Refreshes scripts/data/osm-india-stays.tsv from OpenStreetMap via the Overpass API.
 * Then run `python scripts/build_catalog.py` to rebuild public/data/hotels-india.json.
 *
 *   npm run data:fetch      (takes 3–6 minutes; Overpass is sometimes busy — the script retries)
 *
 * Data © OpenStreetMap contributors, available under the Open Database Licence (ODbL).
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'data', 'osm-india-stays.tsv');

const fields = ['::type', '::id', '::lat', '::lon', 'name', '"name:en"', 'tourism', 'leisure', 'stars', '"addr:city"', '"addr:district"',
  '"addr:state"', '"addr:postcode"', '"addr:street"', 'brand', 'wikidata', 'image', 'wikimedia_commons'];

const query = `[out:csv(${fields.join(',')};true;"\\t")][timeout:300][maxsize:536870912];
area["ISO3166-1"="IN"][admin_level=2]->.in;
(
  nwr["tourism"~"^(hotel|motel|hostel|guest_house|apartment|chalet|alpine_hut)$"]["name"](area.in);
  nwr["leisure"="resort"]["name"](area.in);
);
out center;`;

const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

async function main() {
  for (let attempt = 1; attempt <= 8; attempt++) {
    const url = endpoints[(attempt - 1) % endpoints.length];
    const t0 = Date.now();
    process.stdout.write(`Attempt ${attempt}: ${url} … `);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Stay-Smart catalogue builder' },
        body: 'data=' + encodeURIComponent(query),
      });
      const text = await res.text();
      if (res.ok && !text.startsWith('<?xml')) {
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, text, 'utf8');
        const rows = text.split('\n').filter(Boolean).length - 1;
        console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s — ${rows.toLocaleString('en-IN')} named stays saved to ${out}`);
        return;
      }
      console.log(`busy (HTTP ${res.status}), retrying`);
    } catch (err) {
      console.log(`failed (${err.message}), retrying`);
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
  console.error('Overpass did not answer. Try again in a few minutes.');
  process.exit(1);
}

main();
