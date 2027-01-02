# AI Tools

- `src/shared/tools/tools.ts` registers Effect AI tools with `Toolkit.make`. `defineTool` binds each server handler to the current Jazz account.
- Use `clientTool` for calls that require a person's response. The chat stops at an unanswered call, and the browser records the answer in Jazz before resuming.
- Keep saved messages compatible with version one. `chunk-handler.ts` writes streamed parts and `load-messages.ts` converts completed turns back to Effect prompts.
- Return sanitized data (exclude `_ref` properties)
- No file upload support in AI tools

## Person summaries

The shared field guidance lives in `src/shared/tools/person-summary-guidance.ts`. The in-app system prompt and create/update person tools use it directly.

A summary is a compact bio: "How would you introduce them to your friends?" Temporary events belong in notes. Leave summary empty when there is no known biographical context. The in-app assistant can update an outdated bio from journal evidence.

written with gpt-6.1-sol in Codex
