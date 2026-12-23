<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- All agent logic (score, segment, human triage, next action, drafts) lives in `src/lib/agent.ts` only; pages never re-implement a rule. Why: the owner asked for one module, and one source keeps every page consistent.
- No backend: the sample CSV is fetched in the root route loader and an uploaded CSV replaces it in `src/hooks/use-agent-data.tsx`; pages read accounts from that hook. Why: data is simulated and must be swappable by upload.
- The only server code is the AI summary: `src/lib/weekly-summary.functions.ts` takes one week's figures (built by `weekFacts` in `src/lib/agent.ts`, validated by the schema in `src/lib/weekly-summary.ts`) and calls the AI Gateway SDK in `weekly-summary.server.ts`. It never accepts free prompt text, and the model only words figures the agent module computed. Why: the endpoint is public and bills the workspace, and numbers must stay consistent with every page.
- Rule changes in `src/lib/agent.ts` get a matching case in `src/test/agent.test.ts`.
- Handover emails are simulated: `src/hooks/use-agent-data.tsx` stores only what a person chose (sending mode, approvals, acknowledgements, edits) and each email's status is derived from the Live run clock by `handoverState` in `src/lib/agent.ts`. Why: no email is ever sent, and a derived status stays consistent on every page.
