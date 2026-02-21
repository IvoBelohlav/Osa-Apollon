import type { RemoteGitHubConfig } from './remoteConfig.ts';
import type { GitHubFetch, RepoDirEntry } from './githubRepo.ts';
import { createGitHubRepoClient } from './githubRepo.ts';

export type RemoteDatabaseSnapshot = {
  infraPath: string;
  infraEntries: RepoDirEntry[];
  dockerCompose: {
    path: string;
    exists: boolean;
    services: Array<{ name: string; containerName?: string }>;
    volumes: Array<{ key: string; name?: string }>;
    networks: Array<{ key: string; name?: string }>;
  };
  envExample: {
    path: string;
    exists: boolean;
    variables: Record<string, string>;
    redactedKeys: string[];
  };
  defaults: {
    host: string;
    oraclePort?: number;
    serviceName?: string;
    schemasWithConnectionStrings: string[];
  };
  initScripts: { path: string; exists: boolean; files: string[]; count: number };
  schemaMigrations: {
    path: string;
    exists: boolean;
    files: string[];
    count: number;
    truncated: boolean;
    sampleNote: string;
  };
  conventions: { schemas: string[]; initScriptPattern: string };
};

export type RemoteArchitectureSnapshot = {
  repo: { owner: string; repo: string; ref: string };
  overview: {
    layout: string;
    apiContractPath: string;
    principles: string[];
    guidanceResources: string[];
  };
  apiContract: { path: string; exists: boolean };
  database: RemoteDatabaseSnapshot;
  frontend: { features: string[] };
  backend: { modules: string[] };
  openspec: { specs: string[] };
  warnings: string[];
};

export async function collectRemoteArchitectureSnapshot(
  github: RemoteGitHubConfig,
  fetchImpl?: GitHubFetch,
): Promise<RemoteArchitectureSnapshot> {
  const client = createGitHubRepoClient(github, fetchImpl);
  const warnings: string[] = [];

  const apiContractPath = 'backend/Api/Specifications/monolith.swagger.json';
  const apiContractExists = await client.exists(apiContractPath).catch(() => false);

  const frontendFeatures = await listDirs(client, 'frontend/src/features', warnings);
  const backendModules = await listDirs(client, 'backend/Modules', warnings);
  const openspecSpecs = await listDirs(client, 'openspec/specs', warnings);
  const database = await collectDatabaseSnapshot(client, warnings);

  return {
    repo: { owner: github.owner, repo: github.repo, ref: github.ref },
    overview: {
      layout: 'Monorepo: frontend/ (React+TypeScript+Vite), backend/ (.NET 8 modular monolith), optional openspec/.',
      apiContractPath,
      principles: [
        'Frontend API client is generated: do not edit frontend/src/api/generated manually.',
        'Backend API contract output is backend/Api/Specifications/monolith.swagger.json (generated from backend build).',
        'After backend API changes: regenerate contract, then run frontend api:generate:all.',
        'Database bootstrap uses Oracle docker compose + init scripts under backend/docker/oracle/init.',
        'Keep files small (< 500 lines) and follow feature-first/module conventions.',
        'New functionality: add at least 3 tests (happy, edge, error).',
      ],
      guidanceResources: [
        'osa-apollon://docs/agents',
        'osa-apollon://docs/repo/readme',
        'osa-apollon://docs/frontend/agents',
        'osa-apollon://docs/backend/agents',
        'osa-apollon://docs/api-contract',
      ],
    },
    apiContract: { path: apiContractPath, exists: apiContractExists },
    database,
    frontend: { features: frontendFeatures },
    backend: { modules: backendModules },
    openspec: { specs: openspecSpecs },
    warnings,
  };
}

async function listDirs(
  client: ReturnType<typeof createGitHubRepoClient>,
  repoPath: string,
  warnings: string[],
): Promise<string[]> {
  const { entries } = await client.listDir(repoPath).catch(() => {
    warnings.push(`Unable to list directory: ${repoPath}`);
    return { entries: [], truncated: false };
  });

  return entries
    .filter((e) => e.type === 'dir' && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
}

async function collectDatabaseSnapshot(
  client: ReturnType<typeof createGitHubRepoClient>,
  warnings: string[],
): Promise<RemoteDatabaseSnapshot> {
  const infraPath = 'backend/docker/oracle';
  const dockerComposePath = 'backend/docker-compose.yml';
  const envExamplePath = '.env.example';
  const initScriptsPath = `${infraPath}/init`;
  const schemaMigrationsPath = 'backend/Infrastructure/OSA.Backend.Infrastructure/Schema';

  const infraEntries = await safeListDirEntries(client, infraPath, warnings, { allowMissing: true });

  const envExampleRes = await safeReadFileText(client, envExamplePath, warnings, { allowMissing: true });
  const parsedEnv = envExampleRes.exists ? parseDotEnvKeyValues(envExampleRes.text) : {};
  const redaction = redactEnvValues(parsedEnv);

  const dockerComposeRes = await safeReadFileText(client, dockerComposePath, warnings, { allowMissing: true });
  const composeInfo = dockerComposeRes.exists ? parseDockerComposeSummary(dockerComposeRes.text) : emptyComposeSummary();

  const initEntries = await safeListDirEntries(client, initScriptsPath, warnings, { allowMissing: true });
  const initFiles = initEntries
    .filter((e) => e.type === 'file')
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  const schemaEntries = await safeListDirEntries(client, schemaMigrationsPath, warnings, { allowMissing: true });
  const schemaFiles = schemaEntries
    .filter((e) => e.type === 'file')
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
  const schemaSample = sampleHeadTail(schemaFiles, { head: 8, tail: 8 });

  const initSchemas = await parseSchemasFromInitScripts(client, initScriptsPath, initFiles, warnings);
  const envSchemas = schemaNamesFromConnectionVars(Object.keys(parsedEnv));
  const conventionsSchemas = Array.from(new Set([...initSchemas, ...envSchemas])).sort((a, b) => a.localeCompare(b));

  const defaults = parseOracleDefaultsFromEnv(redaction.variables);

  return {
    infraPath,
    infraEntries,
    dockerCompose: {
      path: dockerComposePath,
      exists: dockerComposeRes.exists,
      services: composeInfo.services,
      volumes: composeInfo.volumes,
      networks: composeInfo.networks,
    },
    envExample: {
      path: envExamplePath,
      exists: envExampleRes.exists,
      variables: redaction.variables,
      redactedKeys: redaction.redactedKeys,
    },
    defaults,
    initScripts: {
      path: initScriptsPath,
      exists: initFiles.length > 0,
      files: initFiles,
      count: initFiles.length,
    },
    schemaMigrations: {
      path: schemaMigrationsPath,
      exists: schemaFiles.length > 0,
      files: schemaSample.sample,
      count: schemaFiles.length,
      truncated: schemaSample.truncated,
      sampleNote: 'If truncated: first 8 and last 8 files in lexical order.',
    },
    conventions: {
      schemas: conventionsSchemas,
      initScriptPattern: 'NN_*_schemas.sql (or similar ordered SQL scripts under backend/docker/oracle/init)',
    },
  };
}

async function parseSchemasFromInitScripts(
  client: ReturnType<typeof createGitHubRepoClient>,
  initScriptsPath: string,
  initFiles: string[],
  warnings: string[],
): Promise<string[]> {
  const sqlFiles = initFiles.filter((f) => f.toLowerCase().endsWith('.sql'));
  if (sqlFiles.length === 0) return [];

  const out = new Set<string>();
  for (const fileName of sqlFiles.slice(0, 3)) {
    const repoPath = `${initScriptsPath}/${fileName}`;
    const file = await safeReadFileText(client, repoPath, warnings, { allowMissing: true });
    if (!file.exists) continue;
    for (const schema of parseOracleSchemasFromSql(file.text)) out.add(schema);
  }

  return Array.from(out).sort((a, b) => a.localeCompare(b));
}

async function safeListDirEntries(
  client: ReturnType<typeof createGitHubRepoClient>,
  repoPath: string,
  warnings: string[],
  opts?: { allowMissing?: boolean },
): Promise<RepoDirEntry[]> {
  const allowMissing = Boolean(opts?.allowMissing);
  const res = await client
    .listDir(repoPath)
    .then(({ entries }) => entries)
    .catch((err) => {
      if (allowMissing && isNotFoundError(err)) return null;
      warnings.push(`Unable to list directory: ${repoPath}`);
      void err;
      return null;
    });

  return res ?? [];
}

async function safeReadFileText(
  client: ReturnType<typeof createGitHubRepoClient>,
  repoPath: string,
  warnings: string[],
  opts?: { allowMissing?: boolean },
): Promise<{ exists: boolean; text: string }> {
  const allowMissing = Boolean(opts?.allowMissing);
  const res = await client
    .readFile(repoPath, { maxBytes: 250_000 })
    .then((file) => ({ exists: true, text: file.text }))
    .catch((err) => {
      if (allowMissing && isNotFoundError(err)) return { exists: false, text: '' };
      warnings.push(`Unable to read file: ${repoPath}`);
      void err;
      return { exists: false, text: '' };
    });

  return res;
}

function isNotFoundError(err: unknown): boolean {
  const msg = toErrorMessage(err);
  return msg.includes('GitHub API error 404');
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function parseDotEnvKeyValues(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = text.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const rawValue = trimmed.slice(idx + 1).trim();
    if (!key) continue;
    out[key] = stripQuotes(rawValue);
  }
  return out;
}

function redactEnvValues(vars: Record<string, string>): { variables: Record<string, string>; redactedKeys: string[] } {
  const out: Record<string, string> = { ...vars };
  const redactedKeys: string[] = [];

  for (const [key, value] of Object.entries(out)) {
    const upperKey = key.toUpperCase();
    if (upperKey.includes('PASSWORD') || upperKey.includes('TOKEN') || upperKey.includes('SECRET')) {
      out[key] = '<redacted>';
      redactedKeys.push(key);
      continue;
    }

    if (value.includes('Password=')) {
      out[key] = value.replace(/Password=[^;]+/gi, 'Password=<redacted>');
      redactedKeys.push(key);
    }
  }

  return { variables: out, redactedKeys: redactedKeys.sort((a, b) => a.localeCompare(b)) };
}

function parseOracleDefaultsFromEnv(vars: Record<string, string>): {
  host: string;
  oraclePort?: number;
  serviceName?: string;
  schemasWithConnectionStrings: string[];
} {
  const schemaKeys = Object.keys(vars)
    .filter((k) => k.startsWith('DB_CONNECTION_'))
    .sort((a, b) => a.localeCompare(b));

  const schemasWithConnectionStrings = schemaKeys
    .map((k) => k.replace(/^DB_CONNECTION_/, 'OSA_'))
    .filter((v) => v.length > 4);

  const firstConnection = schemaKeys.map((k) => vars[k]).find((v) => typeof v === 'string' && v.includes('Data Source='));
  const parsed = parseOracleConnectionDataSource(firstConnection ?? '');

  return {
    host: parsed.host ?? 'localhost',
    oraclePort: parsed.port,
    serviceName: parsed.serviceName,
    schemasWithConnectionStrings,
  };
}

function parseOracleConnectionDataSource(connectionString: string): {
  host?: string;
  port?: number;
  serviceName?: string;
} {
  const match = connectionString.match(/Data\s+Source=([^:;]+):(\d+)\/([^;]+)/i);
  if (!match) return {};

  const port = Number.parseInt(match[2] ?? '', 10);
  return {
    host: match[1]?.trim(),
    port: Number.isFinite(port) ? port : undefined,
    serviceName: match[3]?.trim(),
  };
}

function parseOracleSchemasFromSql(sql: string): string[] {
  const out = new Set<string>();
  const regex = /CREATE\s+USER\s+([A-Z0-9_]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sql)) != null) {
    const schema = match[1]?.toUpperCase();
    if (schema) out.add(schema);
  }
  return Array.from(out).sort((a, b) => a.localeCompare(b));
}

function schemaNamesFromConnectionVars(keys: string[]): string[] {
  return keys
    .filter((k) => k.startsWith('DB_CONNECTION_'))
    .map((k) => k.replace(/^DB_CONNECTION_/, 'OSA_'))
    .filter((k) => k.length > 4)
    .sort((a, b) => a.localeCompare(b));
}

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    return value.slice(1, -1);
  }
  return value;
}

type ComposeSummary = {
  services: Array<{ name: string; containerName?: string }>;
  volumes: Array<{ key: string; name?: string }>;
  networks: Array<{ key: string; name?: string }>;
};

function emptyComposeSummary(): ComposeSummary {
  return { services: [], volumes: [], networks: [] };
}

function parseDockerComposeSummary(text: string): ComposeSummary {
  const services = new Map<string, { name: string; containerName?: string }>();
  const volumes = new Map<string, { key: string; name?: string }>();
  const networks = new Map<string, { key: string; name?: string }>();

  const lines = text.split('\n');
  let section: 'services' | 'volumes' | 'networks' | null = null;
  let currentKey: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const top = line.match(/^([A-Za-z0-9_-]+):\s*$/);
    if (top?.[1]) {
      const key = top[1];
      section = key === 'services' || key === 'volumes' || key === 'networks' ? key : null;
      currentKey = null;
      continue;
    }

    if (section === 'services') {
      const service = line.match(/^\s{2}([A-Za-z0-9_-]+):\s*$/);
      if (service?.[1]) {
        currentKey = service[1];
        services.set(currentKey, { name: currentKey });
        continue;
      }
      const container = line.match(/^\s{4}container_name:\s*(.+?)\s*$/);
      if (container?.[1] && currentKey) {
        const s = services.get(currentKey);
        if (s) s.containerName = stripQuotes(container[1].trim());
      }
    }

    if (section === 'volumes') {
      const volume = line.match(/^\s{2}([A-Za-z0-9_-]+):\s*$/);
      if (volume?.[1]) {
        currentKey = volume[1];
        volumes.set(currentKey, { key: currentKey });
        continue;
      }
      const name = line.match(/^\s{4}name:\s*(.+?)\s*$/);
      if (name?.[1] && currentKey) {
        const v = volumes.get(currentKey);
        if (v) v.name = stripQuotes(name[1].trim());
      }
    }

    if (section === 'networks') {
      const network = line.match(/^\s{2}([A-Za-z0-9_-]+):\s*$/);
      if (network?.[1]) {
        currentKey = network[1];
        networks.set(currentKey, { key: currentKey });
        continue;
      }
      const name = line.match(/^\s{4}name:\s*(.+?)\s*$/);
      if (name?.[1] && currentKey) {
        const n = networks.get(currentKey);
        if (n) n.name = stripQuotes(name[1].trim());
      }
    }
  }

  return {
    services: Array.from(services.values()).sort((a, b) => a.name.localeCompare(b.name)),
    volumes: Array.from(volumes.values()).sort((a, b) => a.key.localeCompare(b.key)),
    networks: Array.from(networks.values()).sort((a, b) => a.key.localeCompare(b.key)),
  };
}

function sampleHeadTail<T>(items: T[], opts: { head: number; tail: number }): { sample: T[]; truncated: boolean } {
  const head = Math.max(0, Math.trunc(opts.head));
  const tail = Math.max(0, Math.trunc(opts.tail));
  const limit = head + tail;

  if (items.length <= limit) return { sample: items, truncated: false };
  return { sample: [...items.slice(0, head), ...items.slice(-tail)], truncated: true };
}
