import { describe, expect, test } from 'bun:test';
import { explain, policy, parse } from '../src/engine/spdx';
import { scan } from '../src/engine/scan';
import { render } from '../src/engine/export';
import { sample } from '../src/web/sample';

const strict = policy(),
  saas = policy('saas-no-agpl'),
  narrow = policy('permissive-only');
describe('SPDX decisions', () => {
  test('precedence, nesting and choices', () => {
    for (const expression of [
      'MIT OR AGPL-3.0-only',
      'GPL-2.0-only OR (ISC AND Apache-2.0)',
      'MIT OR BSD-2-Clause AND SSPL-1.0',
      '(MIT OR SSPL-1.0) AND (BSD-3-Clause OR GPL-2.0-only)',
    ])
      expect(explain(expression, strict).allowed).toBe(true);
    for (const expression of [
      '(MIT OR ISC) AND SSPL-1.0',
      'MIT AND (AGPL-3.0-only OR BSL-1.1)',
      'GPL-3.0-or-later',
    ])
      expect(explain(expression, strict).allowed).toBe(false);
    expect(explain('GPL-3.0-or-later', saas).allowed).toBe(true);
    for (const id of ['MPL-2.0', 'LGPL-2.1', 'LGPL-3.0', 'CC-BY-4.0']) {
      expect(explain(id, strict).allowed).toBe(true);
      expect(explain(id, narrow).allowed).toBe(false);
    }
    for (const id of ['Unlicense', 'CC0-1.0', 'mit', 'BSD-3-Clause'])
      expect(explain(id, narrow).allowed).toBe(true);
  });
  test('WITH is specific, explicit deny wins and a permissible alternative still counts', () => {
    const clause = 'GPL-2.0-only WITH Classpath-exception-2.0';
    const p = policy({ preset: 'commercial-strict', allow: [clause, 'MIT'], deny: ['MIT'] });
    expect(explain(clause, strict).allowed).toBe(false);
    expect(explain(clause, p).allowed).toBe(true);
    expect(explain('MIT OR GPL-2.0-only', p).allowed).toBe(false);
    expect(explain(`MIT OR ${clause}`, p).allowed).toBe(true);
    expect(explain('GPL-2.0+ WITH Classpath-exception-2.0', saas).allowed).toBe(true);
    expect(explain('LicenseRef-Private', strict).allowed).toBe(false);
  });
  test('invalid expressions cannot smuggle a permissive choice', () => {
    for (const bad of [
      '',
      'MIT OR',
      '(MIT',
      'MIT license',
      'MIT WITH Bogus',
      '(MIT OR ISC) WITH LLVM-exception',
      'MIT OR Proprietary',
      'MIT AND AND MIT',
      'MIT)',
    ])
      expect(() => parse(bad)).toThrow();
    expect(() => policy('unknown')).toThrow();
  });
  test('time-limited approvals require exact name, version and declaration', () => {
    const a = {
      name: 'pdf-render-worker',
      version: '3.1.2',
      license: 'AGPL-3.0-only',
      expires: '2030-01-01',
    };
    const check = (approval: typeof a, now = 0) =>
      scan(
        'package-lock.json',
        sample,
        { preset: 'commercial-strict', exceptions: [approval] },
        undefined,
        now,
      ).violations;
    expect(check(a)).toHaveLength(1);
    expect(check({ ...a, version: '4' })).toHaveLength(2);
    expect(check(a, Date.parse(a.expires))).toHaveLength(2);
  });
});

test('npm hidden violations, nested versions, cycles and report formats', () => {
  const r = scan('package-lock.json', sample);
  expect(r.violations.map((i) => r.packages[i].license)).toEqual(['AGPL-3.0-only', 'SSPL-1.0']);
  expect(r.packages[r.violations[0]].path).toEqual([
    'atlas-saas',
    '@atlas/reports@2.8.0',
    'pdf-render-worker@3.1.2',
  ]);
  expect(JSON.parse(render(r, 'sarif')).runs[0].results).toHaveLength(2);
  expect(render(r, 'markdown')).toContain('2 violations');
  expect(render(r, 'annotations').split('\n')).toHaveLength(2);
  const nested = scan(
    'package-lock.json',
    JSON.stringify({
      lockfileVersion: 2,
      packages: {
        '': { dependencies: { a: '1' } },
        'node_modules/a': { version: '1', license: 'MIT', dependencies: { b: '2' } },
        'node_modules/b': { version: '1', license: 'ISC' },
        'node_modules/a/node_modules/b': {
          version: '2',
          license: 'AGPL-3.0-only',
          dependencies: { a: '1' },
        },
      },
    }),
  );
  expect(nested.packages[2].path).toEqual(['project', 'a@1', 'b@2']);
  expect(nested.packages[2].dependencies).toEqual([0]);
});
test('Bun JSONC keeps quoted comments and scoped names; metadata fills only missing declarations', () => {
  const r = scan(
    'bun.lock',
    `{ // generated
 "workspaces":{"":{"dependencies":{"@org/app":"^2"}}},
 "packages":{"@org/app":["@org/app@2.0.0","https://npm.example/",{"dependencies":{"inner":"1"},"license":"MIT"},],
 /* nested */ "@org/app/inner":["inner@1","",{}],},}`,
    undefined,
    { 'inner@1': 'SSPL-1.0', '@org/app@2.0.0': 'ISC' },
  );
  expect(r.packages[1].path).toEqual(['project', '@org/app@2.0.0', 'inner@1']);
  expect(r.packages[0].license).toBe('MIT');
  expect(r.violations).toEqual([1]);
});
test('pnpm v9 importers, peer suffixes, snapshots and licenses in packages', () => {
  const r = scan(
    'pnpm-lock.yaml',
    `lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      '@org/a':
        specifier: ^1
        version: 1.2.0(b@1)
packages:
  '@org/a@1.2.0':
    license: MIT
  b@1:
    license: GPL-2.0-only
snapshots:
  '@org/a@1.2.0(b@1)':
    dependencies:
      b: 1
  b@1: {}`,
  );
  expect(r.packages[1].path).toEqual(['project', '@org/a@1.2.0', 'b@1']);
  expect(r.violations).toEqual([1]);
});
test('pnpm v6 and Yarn classic and Berry', () => {
  for (const [filename, content] of [
    [
      'pnpm-lock.yaml',
      `packages:
  /a@1:
    license: MIT
    dependencies:
      b: 2
  /b@2: {license: SSPL-1.0}`,
    ],
    [
      'yarn.lock',
      `a@^1, a@~1:
  version "1"
  license "MIT"
  dependencies:
    b "^2"
b@^2:
  version "2"
  license "SSPL-1.0"`,
    ],
    [
      'yarn.lock',
      `__metadata:
  version: 8
"a@npm:1":
  version: 1
  license: MIT
  dependencies:
    b: "npm:2"
"b@npm:2":
  version: 2
  license: SSPL-1.0`,
    ],
  ]) {
    const r = scan(filename, content);
    expect(r.packages[1].path).toEqual(['project', 'a@1', 'b@2']);
    expect(r.violations).toEqual([1]);
  }
});
test('manifests, Cargo and Python do not fabricate licenses', () => {
  const r = scan(
    'package.json',
    '{"dependencies":{"react":"^18"},"devDependencies":{"test":"1"}}',
    undefined,
    { 'test@1': 'MIT' },
  );
  expect(r.breakdown).toMatchObject({ NOASSERTION: 1, MIT: 1 });
  expect(r.violations).toEqual([0]);
  const cargo = scan(
    'Cargo.lock',
    `[[package]]
name = "app"
version = "1"
license = "Apache-2.0"
dependencies = ["lib 2"]
[[package]]
name = "lib"
version = "2"`,
    undefined,
    { 'lib@2': 'MIT' },
  );
  expect(cargo.packages[1].path).toEqual(['project', 'app@1', 'lib@2']);
  expect(cargo.violations).toEqual([]);
  expect(scan('requirements.txt', 'Py_YAML==6.0 # license: MIT\nrequests>=2').breakdown).toMatchObject({
    MIT: 1,
    NOASSERTION: 1,
  });
  for (const bad of ['{}', '{', 'not json']) expect(() => scan('package-lock.json', bad)).toThrow();
});
