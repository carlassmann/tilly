import { Effect, Schema } from "effect"
import { Mount } from "effect/ui"
import { Draft, Message } from "./model"
import type { UI } from "./view"

const Crop = Mount.make(
	"Crop avatar",
	{ args: { draft: Draft, file: Schema.File } },
	(dialog: HTMLDialogElement, { draft, file }) =>
		Effect.callback<Message>(resume => {
			const controller = new AbortController()
			const { signal } = controller
			const canvas = dialog.querySelector("canvas")!
			const zoom = dialog.querySelector("input")!
			const apply = dialog.querySelector<HTMLButtonElement>(".apply")!
			const image = new Image()
			const url = URL.createObjectURL(file)
			let x = 0,
				y = 0,
				size = 0
			const draw = () => {
				if (!image.naturalWidth) return
				size =
					Math.min(image.naturalWidth, image.naturalHeight) / zoom.valueAsNumber
				x = Math.max(size / 2, Math.min(x, image.naturalWidth - size / 2))
				y = Math.max(size / 2, Math.min(y, image.naturalHeight - size / 2))
				canvas.width = canvas.height = Math.min(1024, Math.round(size))
				canvas
					.getContext("2d")!
					.drawImage(
						image,
						x - size / 2,
						y - size / 2,
						size,
						size,
						0,
						0,
						canvas.width,
						canvas.height,
					)
			}
			const finish = (avatar?: File) => {
				if (signal.aborted) return
				resume(
					Effect.succeed(
						Message.Edit({
							draft: {
								...draft,
								crop: undefined,
								attachments: avatar ? [avatar] : draft.attachments,
							},
						}),
					),
				)
			}
			function fail() {
				dialog.querySelector("p")!.hidden = false
			}
			image.onload = () => {
				x = image.naturalWidth / 2
				y = image.naturalHeight / 2
				draw()
				apply.disabled = false
			}
			image.onerror = fail
			image.src = url
			zoom.addEventListener("input", draw, { signal })
			let startX = 0,
				startY = 0
			canvas.addEventListener(
				"pointerdown",
				e => {
					if (!e.isPrimary) return
					canvas.setPointerCapture(e.pointerId)
					startX = e.clientX
					startY = e.clientY
				},
				{ signal },
			)
			canvas.addEventListener(
				"pointermove",
				e => {
					if (!canvas.hasPointerCapture(e.pointerId)) return
					x -= ((e.clientX - startX) * size) / canvas.clientWidth
					y -= ((e.clientY - startY) * size) / canvas.clientHeight
					startX = e.clientX
					startY = e.clientY
					draw()
				},
				{ signal },
			)
			canvas.addEventListener(
				"keydown",
				e => {
					if (!e.key.startsWith("Arrow")) return
					e.preventDefault()
					x +=
						size *
						0.03 *
						(Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"))
					y +=
						size *
						0.03 *
						(Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"))
					draw()
				},
				{ signal },
			)
			apply.disabled = true
			apply.addEventListener(
				"click",
				() => {
					apply.disabled = true
					canvas.toBlob(
						blob =>
							blob
								? finish(new File([blob], "avatar.jpg", { type: "image/jpeg" }))
								: fail(),
						"image/jpeg",
						0.95,
					)
				},
				{ signal },
			)
			dialog.addEventListener(
				"cancel",
				e => {
					e.preventDefault()
					finish()
				},
				{ signal },
			)
			dialog
				.querySelector(".cancel")!
				.addEventListener("click", () => finish(), { signal })
			dialog.showModal()
			return Effect.sync(() => {
				controller.abort()
				image.onload = image.onerror = null
				URL.revokeObjectURL(url)
				dialog.close()
			})
		}),
)

export function avatarCrop(h: UI["h"], t: UI["t"], draft: Draft, file: File) {
	const label = t("Crop image", "Bild zuschneiden")
	return h.dialog
		.class("avatar-crop")
		.attr("aria-label", label)
		.onMount(Crop({ draft, file }))
		.children(
			h.h2.children(label),
			h.small.children(
				t(
					"Drag or use the arrow keys to position the photo.",
					"Verschiebe das Foto mit dem Finger oder den Pfeiltasten.",
				),
			),
			h.canvas.attr("tabindex", "0").attr("aria-label", label),
			h.input.attrs({
				type: "range",
				min: "1",
				max: "4",
				step: "0.01",
				value: "1",
				"aria-label": "Zoom",
			}),
			h.p
				.attr("hidden", "")
				.attr("role", "alert")
				.children(
					t(
						"Could not crop this image.",
						"Bild konnte nicht zugeschnitten werden.",
					),
				),
			h.button
				.attr("type", "button")
				.class("cancel")
				.children(t("Cancel", "Abbrechen")),
			h.button
				.attr("type", "button")
				.class("apply primary")
				.children(t("Apply", "Übernehmen")),
		)
}
