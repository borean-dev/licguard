import { test, expect } from 'bun:test';
import Ajv from 'ajv';
import Ajv2019 from 'ajv/dist/2019';
import formats from 'ajv-formats';
import { scan } from '../src/engine/scan';
import { cyclonedx, spdx } from '../src/engine/export';
import { sample } from '../src/web/sample';
import cdx from './schemas/bom-1.5.schema.json';
import jsf from './schemas/jsf-0.82.schema.json';
import licenses from './schemas/spdx.schema.json';
import schema from './schemas/spdx-2.3.json';

const internationalFormats: (validator: Ajv) => Ajv = require('ajv-formats-draft2019');

test('official CycloneDX 1.5 draft-07 and SPDX 2.3 draft-2019 schemas, deterministic graph exports', async () => {
  const validator = formats(new Ajv({ strict: false, schemas: [jsf, licenses] }));
  const validateCDX = internationalFormats(validator).compile(cdx);
  const validateSPDX = formats(new Ajv2019({ strict: false })).compile(schema);
  for (const r of [
    scan('package-lock.json', sample),
    scan('package.json', '{"dependencies":{"foo":"1","bar":"2"}}', undefined, {
      'bar@2': 'LicenseRef-Custom',
    }),
  ]) {
    const a = cyclonedx(r),
      b = await spdx(r);
    expect(validateCDX(a), JSON.stringify(validateCDX.errors)).toBe(true);
    expect(validateSPDX(b), JSON.stringify(validateSPDX.errors)).toBe(true);
    expect(a).toEqual(cyclonedx(r));
    expect(b).toEqual(await spdx(r));
    const refs = new Set(b.packages.map((p) => p.SPDXID));
    expect(refs.size).toBe(r.packages.length + 1);
    for (const edge of b.relationships) expect(refs.has(edge.relatedSpdxElement)).toBe(true);
    for (const edge of a.dependencies)
      for (const child of edge.dependsOn) expect(refs.has(child)).toBe(true);
    expect(a.dependencies.flatMap((d) => d.dependsOn).length).toBe(b.relationships.length - 1);
  }
});
