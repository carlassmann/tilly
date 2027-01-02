# File Organization

## Module Structure (all files)

1. Imports
2. `export { ... }` and `export type { ... }`
3. Main functions/components
4. Helpers, handlers, types, constants at bottom

## Effect UI (`src/app/client`)

- Define state and messages in `model.ts`. Keep state transitions pure.
- Render the model in `view.ts`. Events send messages to the component in `main.ts`.
- Acquire browser resources in `runtime.ts`. Release them when their scope closes.
- Keep Jazz objects out of the model. `jazz.ts` reads snapshots and writes through the same tools the assistant uses.

## Website (`src/www`)

Keep the localized landing page copy in `en.json` and `de.json`. `site.ts` renders the site with Effect UI on the build machine. Browser code starts in `src/main.ts`, which loads the app, demo or website behavior for the current page.

## Tool/API Modules (.ts)

- Main operation functions first
- Helper functions in middle
- Constants, errors, type definitions at bottom
- AI tool definitions last

```ts
export { updateReminder, updateReminderTool }
export type { ReminderUpdated }

async function updateReminder(updates, options): Promise<ReminderUpdated> {
	// Main logic
}

function calculateNextDue(reminder): Date {
	// Helper
}

let errors = { PERSON_NOT_FOUND: "person not found" } as const

type ReminderUpdated = { operation: "update"; current: ReminderData }
```
