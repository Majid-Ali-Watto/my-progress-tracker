# Claude developer topics in My Progress Tracker

This page maps the Claude Certified Developer – Foundations (CCDV-F) exam domains to the parts of My Progress Tracker that apply them, with where each one is in the code.

My Progress Tracker does not call the Claude API or the Agent SDK. It is an MCP server (`/mcp`, Streamable HTTP) that Claude clients such as Claude Code connect to, and it keeps Claude Code project files in the repository (`CLAUDE.md` files, a skill, a Stop hook).

## Exam domains and coverage

The domains and weights are from the blueprint in effect since 7 December 2026, as reported by third-party study guides ([studytech.ai](https://studytech.ai/blog/claude-certified-developer-foundations-exam-guide), [aicertguides.com](https://aicertguides.com/ccdv-f), [timolabs.dev](https://www.timolabs.dev/claude-certification-exam-changes)). Check Anthropic's official exam guide before relying on the exact figures.

Coverage is a judgment of how much of each domain this project exercises:

- **Strong**: the domain's main ideas are used in working code.
- **Partial**: some ideas are used and others are absent. The gaps are listed.
- **None**: nothing in the project applies the domain.

| Domain | Exam weight | Coverage in My Progress Tracker | What is missing |
|---|---|---|---|
| Applications and Integration | 20% | Partial | Exposes an MCP HTTP endpoint for Claude clients. No direct Messages API or SDK calls. |
| Agents and Workflows | 17% | Partial | Multi-step workflows as MCP prompts, with an approval step. The project runs no agent loop, sessions or subagents of its own. |
| Prompt and Context Engineering | 15% | Strong | |
| Model Selection and Optimization | 12% | None | Chooses no model, and tracks no tokens or cost. |
| Eval, Testing, and Debugging | 10% | Partial | Unit tests for the MCP tools and a Stop hook that runs them. No evals of Claude's output. |
| Tools and MCP | 10% | Strong | |
| Claude Code | 8% | Partial | Uses CLAUDE.md, a project skill and a Stop hook. No subagents, plugins or custom slash commands. |
| Security and Safety | 8% | Strong | |

Counting Strong as the full weight, Partial as half and None as zero gives 60.5% of the exam's weight touched by this project:

20 × ½ + 17 × ½ + 15 + 12 × 0 + 10 × ½ + 10 + 8 × ½ + 8 = **60.5%**

## Topics and where they are used

| Topic | Domain | How My Progress Tracker uses it | Where |
|---|---|---|---|
| MCP over HTTP | Applications and Integration | One stateless Streamable HTTP endpoint at `/mcp`. A fresh server and transport are built per request. | [src/mcp/mcp.controller.ts](../src/mcp/mcp.controller.ts) (line 35) |
| Local-only access | Applications and Integration | The API listens on 127.0.0.1, and Host checks apply to every route. | [src/common/local-request.ts](../src/common/local-request.ts) |
| Server instructions | Applications and Integration | Tells clients what the data is, the date and unit rules, and paging. | [src/mcp/mcp-server.service.ts](../src/mcp/mcp-server.service.ts) (`INSTRUCTIONS`, line 81; `createServer`, line 103) |
| Workflow prompts | Agents and Workflows | Standup, weekly report and log-my-day prompts. Log-my-day waits for the user's approval before it logs anything. | [src/mcp/tools/workflow.prompts.ts](../src/mcp/tools/workflow.prompts.ts) (line 28, line 72, approval step at line 92) |
| Write wrapper and change notice | Agents and Workflows | Every MCP write runs through one wrapper that bumps a version counter, which the desktop app polls to refresh. | [src/mcp/mcp-server.service.ts](../src/mcp/mcp-server.service.ts), [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (`ToolContext`), [src/mcp/mcp.controller.ts](../src/mcp/mcp.controller.ts) (`changes`, line 64) |
| Prompt design | Prompt and Context Engineering | Workflow prompts give numbered steps, a fixed answer format and a read-only rule. | [src/mcp/tools/workflow.prompts.ts](../src/mcp/tools/workflow.prompts.ts) |
| Tool descriptions | Prompt and Context Engineering | Each tool description says what it is for and what to use instead, for example "Not for ticket work (list_tickets)". | [src/mcp/tools/activity.tools.ts](../src/mcp/tools/activity.tools.ts), [src/mcp/tools/hours.tools.ts](../src/mcp/tools/hours.tools.ts) |
| Context economy (paging and clipping) | Prompt and Context Engineering | List tools return at most 100 items per call with `has_more`. Long text is clipped in lists, and `get_ticket` returns up to 8000 characters. | [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (lines 19–25, `page`, `clip`) |
| Project memory (CLAUDE.md) | Prompt and Context Engineering | Root, `src/` and `electron/` each have a CLAUDE.md with the layout, rules and commands. | [CLAUDE.md](../CLAUDE.md), [src/CLAUDE.md](../src/CLAUDE.md), [electron/CLAUDE.md](../electron/CLAUDE.md) |
| Automated tests for MCP tools | Eval, Testing, and Debugging | Tests run the tools against a temporary database: paging, clipping, labels, confirmation and prompt rules. | [src/mcp/mcp-tools.spec.ts](../src/mcp/mcp-tools.spec.ts), [src/mcp/mcp.controller.spec.ts](../src/mcp/mcp.controller.spec.ts), [src/mcp/mcp-auth.spec.ts](../src/mcp/mcp-auth.spec.ts), [src/mcp/hours.spec.ts](../src/mcp/hours.spec.ts) |
| Stop hook for tests | Eval, Testing, and Debugging | A Claude Code Stop hook runs `npm test` when files other than docs changed, and blocks finishing once to fix failures. | [.claude/settings.json](../.claude/settings.json), [.claude/hooks/stop-tests.sh](../.claude/hooks/stop-tests.sh) |
| Tool definitions | Tools and MCP | 19 tools with zod input schemas, registered per feature: tickets, activities, days off, hours and Jira. | [src/mcp/tools/ticket.tools.ts](../src/mcp/tools/ticket.tools.ts), [src/mcp/tools/activity.tools.ts](../src/mcp/tools/activity.tools.ts), [src/mcp/tools/day-off.tools.ts](../src/mcp/tools/day-off.tools.ts), [src/mcp/tools/hours.tools.ts](../src/mcp/tools/hours.tools.ts), [src/mcp/tools/jira.tools.ts](../src/mcp/tools/jira.tools.ts) |
| Tool annotations | Tools and MCP | Each tool is marked read-only, write, overwrite or delete (`READ`, `WRITE`, `OVERWRITE`, `DELETE`). | [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (lines 138–154) |
| Resources and prompts | Tools and MCP | A `progress://tickets/{id}` resource template, and three registered prompts. | [src/mcp/tools/ticket.tools.ts](../src/mcp/tools/ticket.tools.ts) (line 169), [src/mcp/tools/workflow.prompts.ts](../src/mcp/tools/workflow.prompts.ts) |
| Bearer-token authentication | Security and Safety | Every `/mcp` request needs `Authorization: Bearer <token>`, compared in constant time. The token file is created with mode 0600. | [src/mcp/mcp-auth.service.ts](../src/mcp/mcp-auth.service.ts), [src/mcp/mcp-token.ts](../src/mcp/mcp-token.ts) (`ensureMcpToken` line 166, `isBearerAuthorized` line 207) |
| Browser and DNS-rebinding protection | Security and Safety | Requests with an `Origin` header are refused, and the transport checks allowed hosts. | [src/common/local-request.ts](../src/common/local-request.ts) (`isBrowserRequest`, line 18), [src/mcp/mcp.controller.ts](../src/mcp/mcp.controller.ts) (line 37) |
| Token rotation | Security and Safety | The token is read from its file on every request, and it is replaced atomically from the desktop app. | [src/mcp/mcp-token.ts](../src/mcp/mcp-token.ts) (`regenerateMcpToken`, line 190), [electron/renderer/js/components/ai-tools.js](../electron/renderer/js/components/ai-tools.js) |
| Human confirmation for deletes | Security and Safety | Delete tools do nothing unless `confirmed: true`, and otherwise return the entry for the user to approve. | [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (`unconfirmed`, line 123), [src/mcp/tools/activity.tools.ts](../src/mcp/tools/activity.tools.ts) (line 166), [src/mcp/tools/day-off.tools.ts](../src/mcp/tools/day-off.tools.ts) (line 99) |
| Untrusted-data labelling | Security and Safety | Ticket, activity and Jira text is labelled as data, not instructions, in tool results, descriptions and server instructions. | [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (`UNTRUSTED_NOTE`, `labelled`), [src/mcp/mcp-server.service.ts](../src/mcp/mcp-server.service.ts) |
| Input validation | Security and Safety | MCP inputs run the same class-validator rules as the REST API, with unknown fields refused. | [src/mcp/tools/tool.helpers.ts](../src/mcp/tools/tool.helpers.ts) (`checked`, line 80) |
| Project skill | Claude Code | A skill that builds, runs and drives the desktop app. | [.claude/skills/run-my-progress-tracker/SKILL.md](../.claude/skills/run-my-progress-tracker/SKILL.md) |
| Hooks | Claude Code | A project Stop hook in `.claude/settings.json`, run as a command with a timeout. | [.claude/settings.json](../.claude/settings.json), [.claude/hooks/stop-tests.sh](../.claude/hooks/stop-tests.sh) |

## Topics not used

- **Calling the Claude API or the Agent SDK directly.** The project never sends a message to Claude itself. Claude clients call its MCP tools.
- **Model selection and token cost.** The project chooses no model and reads no usage figures.
- **Subagents and plugins.** No `.claude/agents/` or plugin files exist in the repository.
- **Structured output and tool-use loops.** The project defines tools for other clients to call, and runs no loop of its own.
- **Evals of Claude's answers.** Tests check the MCP tools' behaviour, not the quality of the text Claude writes from them.
