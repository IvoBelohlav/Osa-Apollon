import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ServerContext } from './server.js';
import { resolvePathInsideRepo, realpathInsideRepo } from './repoPaths.js';
import { readTextFile } from './textFile.js';

type StaticResource = {
  id: string;
  uri: string;
  repoPath: string;
  mimeType: string;
  maxBytes?: number;
};

const resources: StaticResource[] = [
  { id: 'agents', uri: 'osa-apollon://docs/agents', repoPath: 'AGENTS.md', mimeType: 'text/markdown' },
  { id: 'repo-readme', uri: 'osa-apollon://docs/repo/readme', repoPath: 'README.md', mimeType: 'text/markdown' },
  {
    id: 'frontend-agents',
    uri: 'osa-apollon://docs/frontend/agents',
    repoPath: 'frontend/AGENTS.md',
    mimeType: 'text/markdown',
  },
  {
    id: 'backend-agents',
    uri: 'osa-apollon://docs/backend/agents',
    repoPath: 'backend/AGENTS.md',
    mimeType: 'text/markdown',
  },
  {
    id: 'backend-api-agents',
    uri: 'osa-apollon://docs/backend/api/agents',
    repoPath: 'backend/Api/AGENTS.md',
    mimeType: 'text/markdown',
  },
  {
    id: 'backend-host-agents',
    uri: 'osa-apollon://docs/backend/host/agents',
    repoPath: 'backend/Host/AGENTS.md',
    mimeType: 'text/markdown',
  },
  {
    id: 'api-contract',
    uri: 'osa-apollon://docs/api-contract',
    repoPath: 'backend/Api/Specifications/monolith.swagger.json',
    mimeType: 'application/json',
    maxBytes: 900_000,
  },
  {
    id: 'backend-compose',
    uri: 'osa-apollon://docs/backend/docker-compose',
    repoPath: 'backend/docker-compose.yml',
    mimeType: 'text/plain',
  },
  {
    id: 'backend-oracle-init',
    uri: 'osa-apollon://docs/backend/oracle/init-script',
    repoPath: 'backend/docker/oracle/init/01_create_schemas.sql',
    mimeType: 'text/plain',
  },
  {
    id: 'env-example',
    uri: 'osa-apollon://docs/repo/env-example',
    repoPath: '.env.example',
    mimeType: 'text/plain',
  },
];

export function registerResources(server: McpServer, ctx: ServerContext): void {
  for (const r of resources) {
    server.resource(r.id, r.uri, async (uri) => {
      const resolved = resolvePathInsideRepo(ctx.repoRoot, r.repoPath);
      const fileReal = await realpathInsideRepo(ctx.repoRoot, resolved.absolutePath);

      const { text, truncated, totalBytes, readBytes } = await readTextFile(fileReal, {
        maxBytes: r.maxBytes,
      });

      const suffix =
        truncated
          ? `\n\n[Truncated: ${readBytes}/${totalBytes} bytes. Use osa_apollon_read_file for a larger maxBytes.]\n`
          : '';

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: r.mimeType,
            text: `${text}${suffix}`,
          },
        ],
      };
    });
  }

  ctx.logger.info(`Registered ${resources.length} resources`);
}
