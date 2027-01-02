<img src="./public/app/icons/icon-96x96.png" alt="Tilly" width="96" height="96" align="center">

# Tilly

Tilly is an open-source relationship journal. Keep notes, set reminders and share a person's timeline with someone you trust. Jazz saves changes locally and syncs them across devices when you sign in.

**Try it live:** [tilly.social](https://tilly.social)

<div align="center">
  <table>
    <tr>
      <td width="50%">
        <img src="./public/images/screenshots/en-chat.webp" alt="Tilly Chat demo showing conversation turning into organized memories" style="max-height: 400px; width: 100%; object-fit: contain;">
        <p><em>Tilly Chat: Turn conversations into organized memories and reminders</em></p>
      </td>
      <td width="50%">
        <img src="./public/images/screenshots/en-people.webp" alt="People list view" style="max-height: 400px; width: 100%; object-fit: contain;">
        <p><em>Your people, organized and accessible</em></p>
      </td>
    </tr>
  </table>
</div>

## What Problem Does This Solve?

Your friend mentions their job interview. You care deeply. But weeks pass, and you realize you never asked how it went. Tilly gives relationships their own space - not buried in contacts, todos, or notes - so you remember what matters and reach out at the right time.

There are other apps already. Tilly is my take on simplicity and joy of use. And the AI assistant makes it easy to keep going.

## Quick Start

Use Bun 1.5.0 (pinned in `mise.toml` and CI).

```bash
git clone https://github.com/ccssmnn/tilly.git
cd tilly
bun install
bunx jazz-run sync              # start local sync server (keep running)
bun scripts/setup.ts            # interactive setup (in another terminal)
bun dev
```

## Setup

The setup script (`bun scripts/setup.ts`) auto-generates most credentials and prompts for external services:

**Auto-generated:**

- VAPID keys (push notifications)
- CRON_SECRET
- Jazz worker account (against local sync server)

**You need to provide:**

- **Clerk keys** - Authentication (create free account at clerk.com)
- **Cloudflare account ID and API token** - For Tilly Chat, with the "Workers AI: Read" permission (dash.cloudflare.com)

## Architecture

The app runs at `/app`. The phone demo on the website mounts the same views with an in-memory Jazz account.

- **App**: Effect UI. `src/app/client/main.ts` mounts the component. `model.ts` defines its messages and state transitions. `runtime.ts` connects commands and subscriptions to Jazz, Clerk and the browser.
- **API**: The Worker and local Vite server share the Effect HTTP handler in `src/server/main.ts`.
- **Website**: Effect UI renders the English and German pages at build time. `src/www/site.ts` reads the blog and legal pages with Effect's Markdown parser.
- **Database**: [Jazz](https://jazz.tools) - Client-side encrypted, distributed, offline-first, collaborative (keys managed via Clerk for multi-device use)
- **Auth**: Clerk
- **AI**: Effect AI with Cloudflare Workers AI
- **Deployment**: Cloudflare Workers

See [Dependencies](docs/dependencies.md) for the reasons behind each package. `bun check` flags undocumented additions.

## Data & Privacy

**Encryption**: Data is encrypted in the browser before syncing to Jazz. Encryption keys are generated at signup and stored with Clerk so you can sign in from new devices. The Tilly server uses those keys only to deliver push notifications and power Tilly Assistant. Jazz never sees plaintext data and Clerk only stores the keys alongside your account metadata.

**Offline-First**: All data syncs through Jazz and works offline. AI assistant is the only feature requiring an active internet connection and shares the conversation you send with the AI provider.

**Backups**: Settings exports contacts, photos, notes and reminders to a `.tilly.json` file. Import adds copies to your existing contacts. Importing the same file twice creates duplicates.

## Development

```bash
bunx jazz-run sync   # Start local sync server (keep running)
bun dev              # Start dev server (in another terminal)
bun run build        # Build for production (Cloudflare)
bun run check        # Types, formatting, lint and dependencies
bun test             # Unit and integration tests
```

## Self-Hosting

Deploy to Cloudflare Workers with your own:

- Clerk account (authentication)
- Jazz sync server (database)
- Cloudflare account (hosting and assistant)
- VAPID keys (push notifications)

1. In `cloudflare.config.ts`, replace `accountId`, `name` and `domains` with your
   own. `src/server/cloudflare.ts` redirects `tilly.social` to `www`; adapt or
   remove that redirect.
2. Set the `PUBLIC_*` variables from `src/shared/public-env.ts` in the build environment. Set `PUBLIC_SITE_URL` to your public origin for canonical and social links. `PUBLIC_PLAUSIBLE_DOMAIN` is optional.
3. Add every `bindings.secret()` from `cloudflare.config.ts` as a Worker secret.
4. Run `bun run build`, then `bunx cf deploy --prebuilt`.

Local Vite development uses `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_API_TOKEN`
for the assistant. The deployed Worker uses the AI binding.

## Contributing

Feel free to file Issues to suggest features or report bugs. PR's are welcome!

## Security

Report suspected vulnerabilities privately by emailing [assmann@hey.com](mailto:assmann@hey.com) or DM to @ccssmnn on X; please avoid filing public issues until I respond.

## Cloudflare hosting

`bun run build` uses Cloudflare's Vite plugin. `bun run preview` serves the
result locally. `cloudflare.config.ts` holds the Worker's name, domains,
bindings and hourly cron trigger. `bun run deploy:cloudflare` builds and deploys
it to production.

The Worker preserves app deep links and the Plausible proxy. Jazz workers belong
to one request and stay open until streaming chat ends or is cancelled. Server
credentials stay in Worker secrets; public build settings come from the existing
production environment. Do not commit environment files.

The hourly trigger runs the same delivery effect as the bearer-protected notification endpoint.
The apex redirects to `www` with HTTP 307, preserving paths and queries. Keep the
wildcard and Clerk DNS records unchanged.

GitHub `main` builds automatically in Cloudflare with the build command
`bun run build:cloudflare` and the deploy command `bunx cf deploy --prebuilt`.

written with gpt-6.1-sol in Codex (T3 Code)

Effect rewrite written with GPT-6.3 Astra in OpenCode.

## License

MIT License - See LICENSE file for details.

## Status

Actively maintained and used daily by the creator. Available as a hosted service at [tilly.social](https://tilly.social) (30 day free trial + $6/month for Plus features) to make development sustainable and cover token costs.
