import fs from 'node:fs/promises';
import path from 'node:path';

import { resolvePathInsideRepo, realpathInsideRepo } from './repoPaths.js';

export type ArchitectureSnapshot = {
  repoRoot: string;
  overview: {
    layout: string;
    apiContractPath: string;
    principles: string[];
    guidanceResources: string[];
  };
  apiContract: { path: string; exists: boolean };
  frontend: { features: string[] };
  backend: { modules: string[] };
  openspec: { specs: string[] };
  warnings: string[];
};

export async function collectArchitectureSnapshot(repoRootReal: string): Promise<ArchitectureSnapshot> {
  const rootStat = await fs.stat(repoRootReal);
  if (!rootStat.isDirectory()) {
    throw new Error(`repoRoot is not a directory: ${repoRootReal}`);
  }

  const warnings: string[] = [];

  const apiContractPath = 'backend/Api/Specifications/monolith.swagger.json';
  const apiContractExists = await pathExists(path.join(repoRootReal, apiContractPath));

  const frontendFeatures = await listDirNamesIfExists(repoRootReal, 'frontend/src/features', warnings);
  const backendModules = await listDirNamesIfExists(repoRootReal, 'backend/Modules', warnings);
  const openspecSpecs = await listDirNamesIfExists(repoRootReal, 'openspec/specs', warnings);

  return {
    repoRoot: repoRootReal,
    overview: {
      layout: 'Monorepo: frontend/ (React+TypeScript+Vite), backend/ (.NET 8 modular monolith), optional openspec/.',
      apiContractPath,
      principles: [
        'Frontend API client is generated: do not edit frontend/src/api/generated manually.',
        'Backend API contract output is backend/Api/Specifications/monolith.swagger.json (generated from backend build).',
        'After backend API changes: regenerate contract, then run frontend api:generate:all.',
        'Do not hardcode user-facing strings; use i18n under frontend/src/i18n/messages/{cs,en}/.',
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
    frontend: { features: frontendFeatures },
    backend: { modules: backendModules },
    openspec: { specs: openspecSpecs },
    warnings,
  };
}

async function listDirNamesIfExists(
  repoRootReal: string,
  repoRelativeDir: string,
  warnings: string[],
): Promise<string[]> {
  const resolved = resolvePathInsideRepo(repoRootReal, repoRelativeDir);
  const dirReal = await realpathInsideRepo(repoRootReal, resolved.absolutePath).catch(() => null);
  if (!dirReal) {
    warnings.push(`Missing directory: ${repoRelativeDir}`);
    return [];
  }

  const entries = await fs.readdir(dirReal, { withFileTypes: true }).catch(() => null);
  if (!entries) {
    warnings.push(`Unable to read directory: ${repoRelativeDir}`);
    return [];
  }

  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
}

async function pathExists(absolutePath: string): Promise<boolean> {
  const stat = await fs.stat(absolutePath).catch(() => null);
  return stat != null && stat.isFile();
}
