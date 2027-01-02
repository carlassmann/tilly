import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { loadImageBySize } from "jazz-tools/media"

export const Photo = Mount.make(
	"Photo",
	{ args: { id: Schema.String, size: Schema.Number } },
	(element: HTMLImageElement, { id, size }) =>
		Effect.gen(function* () {
			const result = yield* Effect.tryPromise(() =>
				loadImageBySize(id, size, size),
			)
			const blob = result?.image.toBlob()
			if (!blob) return yield* Effect.never
			return yield* Effect.callback<never>(() => {
				const url = URL.createObjectURL(blob)
				element.src = url
				return Effect.sync(() => URL.revokeObjectURL(url))
			})
		}).pipe(Effect.catch(() => Effect.never)),
)
