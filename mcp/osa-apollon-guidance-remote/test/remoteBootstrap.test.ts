import test from 'node:test';
import assert from 'node:assert/strict';

import { buildBootstrapBundle } from '../src/remoteBootstrap.ts';

function emptyDatabaseSnapshot() {
  return {
    infraPath: 'backend/docker/oracle',
    infraEntries: [],
    dockerCompose: {
      path: 'backend/docker-compose.yml',
      exists: false,
      services: [],
      volumes: [],
      networks: [],
    },
    envExample: { path: '.env.example', exists: false, variables: {}, redactedKeys: [] },
    defaults: { host: 'localhost', schemasWithConnectionStrings: [] },
    initScripts: { path: 'backend/docker/oracle/init', exists: false, files: [], count: 0 },
    schemaMigrations: {
      path: 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema',
      exists: false,
      files: [],
      count: 0,
      truncated: false,
      sampleNote: '',
    },
    conventions: { schemas: ['OSA_CODELIST', 'OSA_PARTY'], initScriptPattern: 'NN_*_schemas.sql' },
  };
}

test('buildBootstrapBundle: returns effective instructions + architecture (expected)', async () => {
  const treeEntries = [
    { path: 'AGENTS.md', type: 'file' as const },
    { path: 'frontend/AGENTS.md', type: 'file' as const },
    { path: 'frontend/src/features/AGENTS.md', type: 'file' as const },
    { path: 'frontend/src/features/subjects/components/X.tsx', type: 'file' as const },
  ];

  const repo = {
    listTree: async () => ({ engine: 'github' as const, ref: 'main', truncated: false, entries: treeEntries }),
    readFile: async (repoPath: string) => ({
      path: repoPath,
      text: '- rule\n',
      truncated: false,
      totalBytes: 7,
      readBytes: 7,
    }),
  };

  const arch = {
    repo: { owner: 'o', repo: 'r', ref: 'main' },
    overview: {
      layout: 'x',
      apiContractPath: 'backend/Api/Specifications/monolith.swagger.json',
      principles: [],
      guidanceResources: [],
    },
    apiContract: { path: 'backend/Api/Specifications/monolith.swagger.json', exists: true },
    database: emptyDatabaseSnapshot(),
    frontend: { features: ['subjects'] },
    backend: { modules: ['Party'] },
    openspec: { specs: [] },
    warnings: [],
  };

  const bundle = await buildBootstrapBundle(
    {
      repo,
      collectArchitecture: async () => arch,
    },
    { github: { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' } },
    { path: 'frontend/src/features/subjects/components/X.tsx' },
  );

  assert.equal(bundle.input.mode, 'both');
  assert.equal(bundle.effectiveInstructions.target.kind, 'file');
  assert.deepEqual(bundle.architecture, arch);
  assert.equal(bundle.apiContractPlaybook.contractPath, 'backend/Api/Specifications/monolith.swagger.json');
  assert.ok(bundle.repoPointers.frontendPatternResources.length >= 3);
  assert.ok(bundle.repoPointers.apiContractResources.length >= 1);
  assert.ok(bundle.suggestedNextCalls.length >= 3);
});

test('buildBootstrapBundle: unknown path still returns a bundle with a note (edge)', async () => {
  const treeEntries = [{ path: 'AGENTS.md', type: 'file' as const }];

  const bundle = await buildBootstrapBundle(
    {
      repo: {
        listTree: async () => ({ engine: 'github' as const, ref: 'main', truncated: false, entries: treeEntries }),
        readFile: async (repoPath: string) => ({
          path: repoPath,
          text: '- root\n',
          truncated: false,
          totalBytes: 7,
          readBytes: 7,
        }),
      },
      collectArchitecture: async () => ({
        repo: { owner: 'o', repo: 'r', ref: 'main' },
        overview: {
          layout: 'x',
          apiContractPath: 'backend/Api/Specifications/monolith.swagger.json',
          principles: [],
          guidanceResources: [],
        },
        apiContract: { path: 'backend/Api/Specifications/monolith.swagger.json', exists: false },
        database: emptyDatabaseSnapshot(),
        frontend: { features: [] },
        backend: { modules: [] },
        openspec: { specs: [] },
        warnings: [],
      }),
    },
    { github: { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' } },
    { path: 'frontend/src/does-not-exist.tsx' },
  );

  assert.equal(bundle.effectiveInstructions.target.kind, 'unknown');
  assert.ok((bundle.effectiveInstructions.note ?? '').includes('does not exist'));
});

test('buildBootstrapBundle: instruction read failure does not hard-fail (error)', async () => {
  const treeEntries = [
    { path: 'AGENTS.md', type: 'file' as const },
    { path: 'frontend/AGENTS.md', type: 'file' as const },
    { path: 'frontend/src/app.tsx', type: 'file' as const },
  ];

  const bundle = await buildBootstrapBundle(
    {
      repo: {
        listTree: async () => ({ engine: 'github' as const, ref: 'main', truncated: false, entries: treeEntries }),
        readFile: async (repoPath: string) => {
          if (repoPath === 'frontend/AGENTS.md') throw new Error('boom');
          return { path: repoPath, text: '- ok\n', truncated: false, totalBytes: 5, readBytes: 5 };
        },
      },
      collectArchitecture: async () => ({
        repo: { owner: 'o', repo: 'r', ref: 'main' },
        overview: {
          layout: 'x',
          apiContractPath: 'backend/Api/Specifications/monolith.swagger.json',
          principles: [],
          guidanceResources: [],
        },
        apiContract: { path: 'backend/Api/Specifications/monolith.swagger.json', exists: true },
        database: emptyDatabaseSnapshot(),
        frontend: { features: [] },
        backend: { modules: [] },
        openspec: { specs: [] },
        warnings: [],
      }),
    },
    { github: { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' } },
    { path: 'frontend/src/app.tsx', mode: 'full' },
  );

  assert.equal(bundle.effectiveInstructions.truncated, true);
  assert.ok(bundle.effectiveInstructions.mergedMarkdown?.includes('Unable to read frontend/AGENTS.md'));
});
