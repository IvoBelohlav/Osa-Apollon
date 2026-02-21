# OSA Apollon Guidance MCP Server

Read-only MCP server that exposes OSA Apollon project guardrails, key docs/specs, and safe repo browsing tools (list/read/search).

## Usage

### Run locally (dev)

```bash
cd mcp/osa-apollon-guidance
npm install
npm run build
node dist/src/cli.js --repoRoot /absolute/path/to/osa-apollon/osaApollon
```

### Run via npx (published package)

```bash
npx -y osa-apollon-guidance-mcp@latest --repoRoot /absolute/path/to/osa-apollon/osaApollon
```

## Codex Configuration

Add this to `~/.codex/config.toml`:

```toml
[mcp_servers.osa-apollon-guidance]
type = "stdio"
command = "npx"
args = ["-y", "osa-apollon-guidance-mcp@latest", "--repoRoot", "/absolute/path/to/osa-apollon/osaApollon"]
startup_timeout_sec = 30
```

Or add it via Codex CLI:

```bash
codex mcp add osa-apollon-guidance -- npx -y osa-apollon-guidance-mcp@latest --repoRoot /absolute/path/to/osa-apollon/osaApollon
```

## Tools

- `osa_apollon_list_dir` - list directory contents under repo root
- `osa_apollon_read_file` - read a file under repo root (with size limits)
- `osa_apollon_search` - search within the repo (uses `rg` when available)
- `osa_apollon_guardrails_check` - advisory guardrail warnings based on touched file paths
- `osa_apollon_describe_architecture` - JSON snapshot of frontend features, backend modules, API contract path, and OpenSpec specs (if present)

## Resources

The server exposes fixed guidance resources such as:

- `osa-apollon://docs/agents` -> `AGENTS.md`
- `osa-apollon://docs/repo/readme` -> `README.md`
- `osa-apollon://docs/frontend/agents` -> `frontend/AGENTS.md`
- `osa-apollon://docs/backend/agents` -> `backend/AGENTS.md`
- `osa-apollon://docs/api-contract` -> `backend/Api/Specifications/monolith.swagger.json`
