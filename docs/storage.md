# Storage

Jazz owns account data and its IndexedDB cache. `src/app/client/jazz.ts` turns a live account into a snapshot for Effect UI. Commands write through the shared tools, and the subscription publishes the next snapshot. Drafts stay in memory while Jazz syncs.

The browser stores `tilly:started` in local storage and reads the old `tilly-tour-store` IndexedDB entry for returning users. The demo uses an in-memory test account and never opens this store.

Written with GPT-6.3 Astra in OpenCode.
