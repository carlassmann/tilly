# Operations Pattern

The app and the assistant share the CRUD functions in `src/shared/tools`. The Effect UI command handler calls them through `src/app/client/jazz.ts`. Jazz publishes the updated records through the account subscription.

Server operations in `src/server/features/*/operations` return effects. Define expected failures in `src/server/lib/errors.ts` and map them to HTTP responses at the route boundary. The Cloudflare cron trigger and the HTTP delivery route both call the same push delivery effect.

## Shared tools

- Return `{ current, previous, _ref }` for undo support
- Pair with `undo*Operation()` functions
- Use `tryCatch` wrapper for error handling

```ts
async function updateReminder(updates, options): Promise<ReminderUpdated> {
	let result = await tryCatch(Person.load(options.personId))
	if (!result.ok) throw errors.PERSON_NOT_FOUND

	return { operation: "update", current, previous, _ref }
}

function undoUpdateReminder(result: ReminderUpdated) {
	// Restore previous state using _ref
}
```
