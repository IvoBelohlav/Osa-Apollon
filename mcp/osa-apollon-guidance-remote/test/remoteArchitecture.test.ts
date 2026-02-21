import test from 'node:test';
import assert from 'node:assert/strict';

import { collectRemoteArchitectureSnapshot } from '../src/remoteArchitecture.ts';

function makeContentsUrlMatcher(url: URL): string | null {
  const m = url.pathname.match(/\/repos\/[^/]+\/[^/]+\/contents\/(.*)$/);
  if (!m) return null;
  const suffix = m[1] ?? '';
  return decodeURIComponent(suffix);
}

function dir(items: Array<{ name: string; type: 'dir' | 'file'; path: string }>): Response {
  return new Response(JSON.stringify(items), { status: 200, headers: { 'content-type': 'application/json' } });
}

function file(repoPath: string, text: string): Response {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return new Response(
    JSON.stringify({
      type: 'file',
      path: repoPath,
      size: Buffer.byteLength(text, 'utf8'),
      encoding: 'base64',
      content: b64,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

test('collectRemoteArchitectureSnapshot: includes Oracle conventions and parsed compose/env (expected)', async () => {
  const fetchImpl = async (input: string) => {
    const url = new URL(input);
    const repoPath = makeContentsUrlMatcher(url);
    if (repoPath == null) return new Response('not found', { status: 404 });

    if (repoPath === 'backend/Api/Specifications/monolith.swagger.json') return file(repoPath, '{"openapi":"3.0.0"}\n');

    if (repoPath === 'frontend/src/features') {
      return dir([{ name: 'subjects', type: 'dir', path: 'frontend/src/features/subjects' }]);
    }
    if (repoPath === 'backend/Modules') {
      return dir([{ name: 'Party', type: 'dir', path: 'backend/Modules/Party' }]);
    }
    if (repoPath === 'openspec/specs') return dir([]);

    if (repoPath === 'backend/docker/oracle') {
      return dir([{ name: 'init', type: 'dir', path: 'backend/docker/oracle/init' }]);
    }

    if (repoPath === '.env.example') {
      return file(
        repoPath,
        [
          'DB_CONNECTION_CODELIST=User Id=OSA_CODELIST;Password=CHANGE_ME;Data Source=oracle.example.com:1521/ORCL',
          'DB_CONNECTION_PARTY=User Id=OSA_PARTY;Password=CHANGE_ME;Data Source=oracle.example.com:1521/ORCL',
          '',
        ].join('\n'),
      );
    }

    if (repoPath === 'backend/docker-compose.yml') {
      return file(
        repoPath,
        [
          "version: '3.8'",
          '',
          'services:',
          '  oracle:',
          '    image: gvenzl/oracle-free:23-slim',
          '    container_name: osa-oracle',
          '  backend:',
          '    image: osa-backend',
          '    container_name: osa-backend',
          '',
          'volumes:',
          '  oracle-data:',
          '    name: osa-oracle-data',
          '',
          'networks:',
          '  osa-network:',
          '    name: osa-network',
          '',
        ].join('\n'),
      );
    }

    if (repoPath === 'backend/docker/oracle/init') {
      return dir([{ name: '01_create_schemas.sql', type: 'file', path: 'backend/docker/oracle/init/01_create_schemas.sql' }]);
    }

    if (repoPath === 'backend/docker/oracle/init/01_create_schemas.sql') {
      return file(
        repoPath,
        [
          'CREATE USER OSA_CODELIST IDENTIFIED BY "Passw0rd";',
          'CREATE USER OSA_PARTY IDENTIFIED BY "Passw0rd";',
          '',
        ].join('\n'),
      );
    }

    if (repoPath === 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema') {
      return dir([
        {
          name: 'SchemaMigrationRunner.cs',
          type: 'file',
          path: 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema/SchemaMigrationRunner.cs',
        },
        {
          name: 'SchemaVersionService.cs',
          type: 'file',
          path: 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema/SchemaVersionService.cs',
        },
      ]);
    }

    return new Response('not found', { status: 404 });
  };

  const snapshot = await collectRemoteArchitectureSnapshot(
    { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' },
    fetchImpl,
  );

  assert.equal(snapshot.database.infraPath, 'backend/docker/oracle');
  assert.equal(snapshot.database.defaults.oraclePort, 1521);
  assert.equal(snapshot.database.defaults.serviceName, 'ORCL');

  assert.equal(snapshot.database.envExample.variables.DB_CONNECTION_CODELIST?.includes('Password=<redacted>'), true);
  assert.ok(snapshot.database.envExample.redactedKeys.includes('DB_CONNECTION_CODELIST'));

  assert.deepEqual(snapshot.database.dockerCompose.services, [
    { name: 'backend', containerName: 'osa-backend' },
    { name: 'oracle', containerName: 'osa-oracle' },
  ]);

  assert.equal(snapshot.database.schemaMigrations.count, 2);
  assert.deepEqual(snapshot.database.schemaMigrations.files, ['SchemaMigrationRunner.cs', 'SchemaVersionService.cs']);
  assert.deepEqual(snapshot.database.conventions.schemas, ['OSA_CODELIST', 'OSA_PARTY']);
});

test('collectRemoteArchitectureSnapshot: tolerates missing optional directories (edge)', async () => {
  const fetchImpl = async (input: string) => {
    const url = new URL(input);
    const repoPath = makeContentsUrlMatcher(url);
    if (repoPath == null) return new Response('not found', { status: 404 });

    if (repoPath === 'backend/Api/Specifications/monolith.swagger.json') return new Response('not found', { status: 404 });
    if (repoPath === 'frontend/src/features') return dir([]);
    if (repoPath === 'backend/Modules') return dir([]);
    if (repoPath === 'openspec/specs') return dir([]);

    if (repoPath === 'backend/docker/oracle') return new Response('not found', { status: 404 });
    if (repoPath === '.env.example') return new Response('not found', { status: 404 });
    if (repoPath === 'backend/docker-compose.yml') return file(repoPath, 'services:\n  oracle:\n    image: gvenzl/oracle-free:23-slim\n');
    if (repoPath === 'backend/docker/oracle/init') return new Response('not found', { status: 404 });
    if (repoPath === 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema') return new Response('not found', { status: 404 });

    return new Response('not found', { status: 404 });
  };

  const snapshot = await collectRemoteArchitectureSnapshot(
    { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' },
    fetchImpl,
  );

  assert.equal(snapshot.database.envExample.exists, false);
  assert.deepEqual(snapshot.database.dockerCompose.services, [{ name: 'oracle' }]);
  assert.equal(snapshot.database.initScripts.exists, false);
  assert.equal(snapshot.database.schemaMigrations.exists, false);
});

test('collectRemoteArchitectureSnapshot: survives GitHub API failures (error)', async () => {
  const fetchImpl = async () => new Response('boom', { status: 500 });

  const snapshot = await collectRemoteArchitectureSnapshot(
    { apiBaseUrl: 'https://api.github.test', owner: 'o', repo: 'r', ref: 'main' },
    fetchImpl,
  );

  assert.equal(snapshot.database.dockerCompose.exists, false);
  assert.ok(snapshot.warnings.some((w) => w.includes('Unable to list directory: backend/docker/oracle')));
  assert.ok(snapshot.warnings.some((w) => w.includes('Unable to read file: backend/docker-compose.yml')));
});
