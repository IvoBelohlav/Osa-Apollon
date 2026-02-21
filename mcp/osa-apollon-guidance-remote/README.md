# OSA Apollon Guidance MCP (Remote, Vercel)

Remote MCP server endpoint for OSA Apollon guardrails + repo browsing, deployable to Vercel using Streamable HTTP.

## Endpoint

Once deployed, clients connect to:

`https://<deployment>/api/mcp`

## Authentication (Required)

This server requires a Bearer token.

Set `MCP_AUTH_TOKEN` in Vercel project Environment Variables.

## GitHub Source Configuration

The server browses a GitHub repository (committed code), not the Vercel filesystem.

You can use a private GitHub repo. In that case you must set `GITHUB_TOKEN` in Vercel.

Environment variables:

- `GITHUB_OWNER` (required)
- `GITHUB_REPO` (required)
- `GITHUB_REF` (optional, default: `main`) used for list/read (GitHub code search targets default branch)
- `GITHUB_TOKEN` (recommended; required for private repos and higher rate limits)

## Deploy To Vercel (Monorepo)

1. Create a new Vercel Project and import this GitHub repository.
2. In Vercel project settings, set Root Directory to `mcp/osa-apollon-guidance-remote`.
3. Set Environment Variables:
   - `MCP_AUTH_TOKEN` (required): a long random string
   - `GITHUB_OWNER` (required): GitHub org/user
   - `GITHUB_REPO` (required): repo name (example: `osa-apollon`)
   - `GITHUB_REF` (optional): branch or ref to read/list (example: `main`)
   - `GITHUB_TOKEN` (required for private repos): a GitHub token with read access to the repo
4. Deploy. The MCP URL will be `https://<deployment>/api/mcp`.

## Local Development

```bash
cd mcp/osa-apollon-guidance-remote
npm install
export MCP_AUTH_TOKEN="change-me"
export GITHUB_OWNER="your-org"
export GITHUB_REPO="osa-apollon"
export GITHUB_REF="main"
export GITHUB_TOKEN="ghp_..." # optional for public repos
npm run dev
```

## Codex Setup (Remote URL)

```bash
export OSA_APOLLON_MCP_TOKEN="change-me"
codex mcp add osa-apollon-guidance-remote --bearer-token-env-var OSA_APOLLON_MCP_TOKEN --url https://<deployment>/api/mcp
```

## Notes

- Streamable HTTP is the recommended transport for remote MCP servers.
- The server is read-only and limited to GitHub content.

## High-Value Navigation Tools

These tools are designed to keep the assistant aligned with OSA Apollon conventions by resolving which instruction files apply to a given path:

- `osa_apollon_list_instruction_files` (optional `includeReadme`) lists instruction files across the repo.
- `osa_apollon_get_instruction_tree` returns parent/child relationships between instruction-bearing directories.
- `osa_apollon_get_effective_instructions` returns the ordered instruction files (root -> deepest) and a merged view (and/or summary) for a given repo path.
- `osa_apollon_bootstrap` returns a one-call context bundle (effective instructions + architecture + playbooks + suggested next calls).
