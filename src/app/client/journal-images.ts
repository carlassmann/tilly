import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { loadImage } from "jazz-tools/media"
import { icon, photo, type UI } from "./view"
import type { Entry } from "./model"

const Gallery = Mount.make(
	"Note images",
	{ args: { ids: Schema.Array(Schema.String) } },
	(node: HTMLElement, { ids }) =>
		Effect.callback<never>(() => {
			const controller = new AbortController()
			const { signal } = controller
			const dialog = node.querySelector("dialog")!
			const image = dialog.querySelector("img")!
			const error = dialog.querySelector("p")!
			const dots = dialog.querySelectorAll("button[data-index]")
			let current = 0
			let generation = 0
			let url: string | undefined
			function clear() {
				generation++
				image.removeAttribute("src")
				if (url) URL.revokeObjectURL(url)
				url = undefined
			}
			async function show(index: number, direction = 0) {
				clear()
				const request = generation
				current = (index + ids.length) % ids.length
				error.hidden = true
				dots.forEach((dot, i) => {
					dot.setAttribute("aria-current", String(i === current))
					if (i === current)
						dot.scrollIntoView({ block: "nearest", inline: "nearest" })
				})
				dialog.setAttribute("aria-busy", "true")
				try {
					const result = await loadImage(ids[current])
					if (request !== generation || !dialog.open) return
					const blob = result?.image.toBlob()
					if (!blob) {
						error.hidden = false
						return
					}
					url = URL.createObjectURL(blob)
					image.src = url
					await image.decode()
					if (
						request === generation &&
						!matchMedia("(prefers-reduced-motion: reduce)").matches
					)
						image.animate(
							[
								{ opacity: 0, transform: `translateX(${direction * 12}px)` },
								{ opacity: 1, transform: "none" },
							],
							{ duration: 75, easing: "ease-out" },
						)
				} catch {
					if (request === generation) error.hidden = false
				} finally {
					if (request === generation) dialog.removeAttribute("aria-busy")
				}
			}
			function step(dir: number) {
				if (ids.length > 1) void show(current + dir, dir)
			}
			node.addEventListener(
				"click",
				event => {
					if (event.target === dialog) return dialog.close()
					if (!(event.target instanceof Element)) return
					const button = event.target.closest("button")
					if (!button) return
					if (button.dataset.close !== undefined) return dialog.close()
					if (button.dataset.step) return step(Number(button.dataset.step))
					const index = Number(button.dataset.index)
					const direction = dialog.open ? Math.sign(index - current) : 0
					if (!dialog.open) dialog.showModal()
					void show(index, direction)
				},
				{ signal },
			)
			dialog.addEventListener(
				"close",
				() => {
					if (!dialog.open) clear()
				},
				{ signal },
			)
			dialog.addEventListener(
				"keydown",
				event => {
					if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
					event.preventDefault()
					step(event.key === "ArrowRight" ? 1 : -1)
				},
				{ signal },
			)
			// The containing article also interprets horizontal gestures as mutations.
			for (const type of [
				"pointerdown",
				"pointermove",
				"pointerup",
				"pointercancel",
			])
				dialog.addEventListener(type, event => event.stopPropagation(), {
					signal,
				})
			let start = 0
			image.addEventListener(
				"pointerdown",
				event => {
					if (!event.isPrimary || event.button !== 0) return
					image.setPointerCapture(event.pointerId)
					start = event.clientX
				},
				{ signal },
			)
			image.addEventListener(
				"pointerup",
				event => {
					if (!event.isPrimary || !image.hasPointerCapture(event.pointerId))
						return
					const distance = event.clientX - start
					if (Math.abs(distance) > 50) step(distance < 0 ? 1 : -1)
				},
				{ signal },
			)
			return Effect.sync(() => {
				controller.abort()
				dialog.close()
				clear()
			})
		}),
)

export function journalImages({ h, t }: UI, e: Entry) {
	const ids = e.images
	if (!ids.length) return null
	const label = (i: number) => t(`Go to image ${i + 1}`, `Zu Bild ${i + 1}`)
	const title = t("Image viewer", "Bildbetrachter")
	return h.div
		.class("journal-gallery")
		.onMount(Gallery({ ids }))
		.children(
			h.div.class("journal-images").children(
				ids.slice(0, 4).map((id, i) =>
					h.button
						.key(id)
						.attr("aria-label", label(i))
						.attr("aria-haspopup", "dialog")
						.attr("data-index", String(i))
						.prop("disabled", e.deleted)
						.children(
							photo(h, id),
							i === 3 && ids.length > 4
								? h.b.children(`+${ids.length - 4}`)
								: null,
						),
				),
			),
			h.dialog
				.class("journal-viewer")
				.attr("aria-label", title)
				.children(
					h.div
						.class("viewer-title")
						.children(
							title,
							h.button
								.attr("data-close", "")
								.attr("aria-label", t("Close", "Schließen"))
								.children(icon(h, "x-lg")),
						),
					h.div
						.class("viewer-stage")
						.children(
							h.img.attr("alt", "").attr("draggable", "false"),
							h.p
								.attr("role", "alert")
								.prop("hidden", true)
								.children(
									t("Could not load image", "Bild konnte nicht geladen werden"),
								),
						),
					ids.length > 1
						? h.div
								.class("viewer-controls")
								.children(
									h.button
										.attr("data-step", "-1")
										.children(icon(h, "arrow-left"), t("Previous", "Zurück")),
									h.div.children(
										ids.map((id, i) =>
											h.button
												.key(id)
												.attr("data-index", String(i))
												.attr("aria-label", label(i)),
										),
									),
									h.button
										.attr("data-step", "1")
										.children(t("Next", "Weiter"), icon(h, "arrow-right")),
								)
						: null,
				),
		)
}
