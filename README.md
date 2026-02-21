# MCP OSA Apollon

This repository contains two MCP servers intended to help AI coding tools follow OSA Apollon project guardrails and architecture.

## Packages

- `mcp/osa-apollon-guidance/` (local, stdio): read-only repo browsing + guardrails for a local OSA Apollon checkout
- `mcp/osa-apollon-guidance-remote/` (remote, Streamable HTTP): deployable to Vercel; browses a configured GitHub repo

## What The MCP Servers Provide

Tools (both local + remote):

- `osa_apollon_list_dir`
- `osa_apollon_read_file`
- `osa_apollon_search`
- `osa_apollon_guardrails_check`
- `osa_apollon_describe_architecture`

Remote-only (navigation helpers):

- `osa_apollon_list_instruction_files`
- `osa_apollon_get_instruction_tree`
- `osa_apollon_get_effective_instructions`
- `osa_apollon_bootstrap`

Prompts:

- `osa_apollon_frontend_change`
- `osa_apollon_backend_change`
- `osa_apollon_openapi_change`

## Deploy And Test On Vercel

Deploy the Next.js app under `mcp/osa-apollon-guidance-remote/` and set these env vars in Vercel:

- `MCP_AUTH_TOKEN` (required)
- `GITHUB_OWNER` (required)
- `GITHUB_REPO` (required)
- `GITHUB_REF` (optional, default: `main`)
- `GITHUB_TOKEN` (recommended; required for private repos and higher rate limits)

The MCP endpoint will be:

`https://<deployment>/api/mcp`

### Smoke Test (After Deploy)

From your machine (requires Node 20+ and `npm install` in `mcp/osa-apollon-guidance-remote/`):

```bash
cd mcp/osa-apollon-guidance-remote
npm install

export MCP_URL="https://<deployment>/api/mcp"
export MCP_TOKEN="your MCP_AUTH_TOKEN"

node -e "import { Client } from '@modelcontextprotocol/sdk/client/index.js'; import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'; const t=new StreamableHTTPClientTransport(new URL(process.env.MCP_URL),{requestInit:{headers:{Authorization:'Bearer '+process.env.MCP_TOKEN}}}); const c=new Client({name:'mcp-osa-apollon-smoke',version:'0.0.0'}); await c.connect(t); const tools=await c.listTools(); console.log(tools.tools.map(x=>x.name)); const arch=await c.callTool({name:'osa_apollon_describe_architecture',arguments:{}}); console.log(arch.content?.[0]?.type); await c.close();"
```

### Codex Setup (Remote URL)

```bash
export OSA_APOLLON_MCP_TOKEN="your MCP_AUTH_TOKEN"
codex mcp add osa-apollon-guidance-remote --bearer-token-env-var OSA_APOLLON_MCP_TOKEN --url https://<deployment>/api/mcp
```
