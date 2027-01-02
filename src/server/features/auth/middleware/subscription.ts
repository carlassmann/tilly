import { Effect } from "effect"
import { type User } from "@clerk/backend"
import { clerkClient } from "../lib/clerk-client"
import { hasPlusFlag } from "#shared/lib/plus-flag"

type BillingSubscription = Awaited<
	ReturnType<typeof clerkClient.billing.getUserBillingSubscription>
>

export function hasPlus(user: User) {
	if (hasPlusFlag(user.publicMetadata)) return Effect.succeed(true)
	return Effect.tryPromise(() =>
		clerkClient.billing.getUserBillingSubscription(user.id),
	).pipe(
		Effect.map(s => !!s && subscriptionIncludesPlus(s)),
		Effect.catch(() => Effect.succeed(false)),
	)
}
function subscriptionIncludesPlus(subscription: BillingSubscription): boolean {
	for (let item of subscription.subscriptionItems) {
		let planSlug = item.plan?.slug?.toLowerCase() ?? ""
		let planId = item.planId?.toLowerCase() ?? ""
		let planName = item.plan?.name?.toLowerCase() ?? ""

		let values = [planSlug, planId, planName]
		if (values.includes("plus")) {
			return true
		}
	}

	return false
}
