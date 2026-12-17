export const sample = JSON.stringify(
  {
    name: 'atlas-saas',
    lockfileVersion: 3,
    packages: {
      '': {
        name: 'atlas-saas',
        dependencies: {
          express: '4.21.2',
          '@atlas/reports': '2.8.0',
          '@atlas/search': '1.9.0',
          react: '18.3.1',
        },
      },
      'node_modules/express': { version: '4.21.2', license: 'MIT', dependencies: { accepts: '1.3.8' } },
      'node_modules/accepts': { version: '1.3.8', license: 'MIT' },
      'node_modules/@atlas/reports': {
        version: '2.8.0',
        license: 'Apache-2.0',
        dependencies: { 'pdf-render-worker': '3.1.2' },
      },
      'node_modules/pdf-render-worker': { version: '3.1.2', license: 'AGPL-3.0-only' },
      'node_modules/@atlas/search': {
        version: '1.9.0',
        license: 'MIT',
        dependencies: { 'hosted-index-core': '7.4.0', 'query-utils': '1.0.1' },
      },
      'node_modules/hosted-index-core': { version: '7.4.0', license: 'SSPL-1.0' },
      'node_modules/query-utils': { version: '1.0.1', license: 'MIT OR GPL-3.0-only' },
      'node_modules/react': { version: '18.3.1', license: 'MIT' },
    },
  },
  null,
  2,
);
