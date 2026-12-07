import { HugeiconsIcon } from "@hugeicons/react"
import { GiftIcon, SparklesIcon } from "@hugeicons/core-free-icons"
import { T } from "#shared/intl/setup"

export { GiftedPlusCard }

function GiftedPlusCard() {
	return (
		<div className="from-primary/15 via-primary/5 border-primary/30 relative overflow-hidden rounded-xl border bg-linear-to-br to-transparent p-4 pr-14">
			<HugeiconsIcon
				icon={SparklesIcon}
				aria-hidden
				className="text-primary/25 absolute top-3 right-3 size-9 rotate-12"
			/>
			<div className="relative flex items-start gap-3">
				<div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full shadow-sm">
					<HugeiconsIcon icon={GiftIcon} className="size-5" />
				</div>
				<div className="space-y-1">
					<p className="text-sm font-semibold">
						<T k="settings.account.giftedPlus.title" />
					</p>
					<p className="text-muted-foreground text-sm">
						<T k="settings.account.giftedPlus.description" />
					</p>
				</div>
			</div>
		</div>
	)
}
