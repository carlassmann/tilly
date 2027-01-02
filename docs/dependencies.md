# Dependencies

Tilly uses Cloudflare, Effect, Vite and Jazz. Prefer the platform APIs and these four projects. `bun check` compares this list with the direct dependencies in `package.json`. Add the reason for an exception in the same change as the package.

## Core

- `effect`: UI, HTML rendering, Markdown, schemas, dates and HTTP routing.
- `jazz-tools`, `cojson-transport-ws`: Jazz stores and syncs records. The Worker uses Jazz's WebSocket transport directly so it can close each request's connection.
- `vite`: development server and client and service worker builds.
- `@cloudflare/vite-plugin`, `cf`: bundle the Worker and its WebAssembly module, preview the build in workerd and deploy the prebuilt output.
- `@effect/ai-openai-compat`: Effect AI's chat completions adapter handles streaming, tool calls and structured output. Both the Worker binding and local REST client use Cloudflare Workers AI. The adapter implements the protocol and does not send requests to OpenAI.

## Runtime exceptions

- `@clerk/clerk-js`, `@clerk/backend`: existing users sign in with Clerk. Jazz recovers their account credentials through Clerk, and the Worker checks identities and Plus subscriptions there. Removing Clerk requires an account and billing migration.
- `web-push`: sends standards-compliant encrypted Web Push messages to browser endpoints and handles VAPID signing. Workers has no built-in sender for these subscriptions.

## Development exceptions

- `typescript`, `@types/node`, `@types/web-push`: check application types, Vite's Node APIs and the push library's JavaScript interface.
- `bun-types`: types for Bun's test runner and local development scripts. The app loads only the test declarations so Bun's globals don't override browser and Worker APIs.
- `@playwright/test`: runs browser tests and renders social preview images in headless Chromium.
- `knip`: detects unused files, exports and dependencies.
- `@effect/platform-bun`: supplies the terminal, subprocess and filesystem services for the Effect CLI setup wizard.

Jazz supplies its own Zod version for storage schemas. Tilly uses Effect Schema for tools, backup files and structured translations. Jazz and Clerk bring in React peers in the lockfile. Tilly uses Clerk's `no-rhc` entry point and redirects to hosted sign-in so the browser bundle can omit React.

The website can load the existing Syntwin help widget and Plausible analytics script. Set `PUBLIC_SYNTWIN_ENABLED=false` and omit `PUBLIC_PLAUSIBLE_DOMAIN` to disable both. These integrations are independent of page rendering.

Written with GPT-6.3 Astra in OpenCode.
