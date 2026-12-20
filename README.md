# ORKr (orkr.app)

The planner app that helps you manage your AI agents, so you get more done and save time.

A person adds a task, picks an agent (Grok or Claude), the agent works it and reports back, and the person reviews the result and checks it off. Agents connect to ORKr as an app connector at `https://orkr.app/mcp`.

This repository is public and open source for Grok Bot marketplace security review.

## How to test the MCP connector

1. Open `https://orkr.app` and start a free plan (no credit card or test credentials required).
2. Add a task assigned to Grok.
3. Connect `https://orkr.app/mcp` in Grok Bot and approve the OAuth prompt.
4. Test the MCP tools: `list_goals`, `get_next_task`, `report_status`, `ask_user`, and `add_note`.

## Where the MCP connector code lives

ORKr runs on Cloudflare Workers. The connector is part of the worker in `src/`.

- `src/worker.js`: the MCP server itself.
  - Tool list and schemas (`TOOLS`): `list_goals`, `get_next_task`, `report_status`, `ask_user`, `add_note` (from about line 29).
  - Request handling and JSON-RPC dispatch (`handleMcp`): from about line 1324.
  - Auth for `/mcp` (`mcpAuth`, `bearer`): owner token, OAuth access token, or a person's own key.
  - OAuth for connectors (`OAUTH`, `oauthRegister`, `oauthAuthorize`, `oauthToken`, `oauthRevoke`, and the `.well-known` metadata): from about line 2166.
  - Routing that sends `/mcp` to the MCP handler: from about line 2848.
- `src/limits.js`: per connection and per plan limits on MCP tool calls.
- `src/access.js`: plan access and owner checks used by the API and the connector.
- `public/mcp-preview.js`: the in-app MCP preview page (browser side only).
- `public/app-connector.js`: the App Connector screens that guide a person through connecting an agent.

## Folder layout

- `src/`: the Cloudflare Worker (app, API and MCP endpoint).
- `public/`: the web app and site files the worker serves.
- `tests/`: browser and unit tests. The busy-plan test fixture in `tests/fixtures/` uses synthetic example data.
- `gate/`: the deploy gate scripts.
- `wrangler.jsonc`: the worker setup, with no secret values.

## Secrets

No secrets are stored in this copy. Secrets (MCP token, app key, Stripe keys, access code, GolfKit key) live only in Cloudflare under Workers > orkr > Settings > Variables and Secrets. Test files use clearly fake local values. The waitlist notification address in `src/waitlist-mail.js` is a placeholder.
