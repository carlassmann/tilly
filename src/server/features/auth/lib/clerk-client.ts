import { createClerkClient } from "@clerk/backend"
import { CLERK_SECRET_KEY } from "#server/env"
import { PUBLIC_CLERK_PUBLISHABLE_KEY } from "#shared/public-env"

export { clerkClient }

let clerkClient = createClerkClient({
	secretKey: CLERK_SECRET_KEY,
	publishableKey: PUBLIC_CLERK_PUBLISHABLE_KEY,
})
