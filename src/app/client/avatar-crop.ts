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
			const stage = canvas.parentElement!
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
				const scale = canvas.clientWidth / size
				stage.style.backgroundSize = `${image.naturalWidth * scale}px auto`
				stage.style.backgroundPosition = `${stage.clientWidth / 2 - x * scale}px ${stage.clientHeight / 2 - y * scale}px`
				canvas.width = canvas.height = Math.max(
					1,
					Math.min(1024, Math.round(size)),
				)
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
				stage.style.backgroundImage = `url("${url}")`
				draw()
				apply.disabled = false
			}
			image.onerror = fail
			image.src = url
			zoom.addEventListener("input", draw, { signal })
			const resize = new ResizeObserver(draw)
			resize.observe(stage)
			canvas.addEventListener(
				"wheel",
				event => {
					event.preventDefault()
					zoom.valueAsNumber *= Math.exp(-Math.sign(event.deltaY) * 0.1)
					draw()
				},
				{ signal, passive: false },
			)
			const pointers = new Map<number, PointerEvent>()
			const distance = () => {
				const [a, b] = pointers.values()
				return a && b
					? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
					: 0
			}
			canvas.addEventListener(
				"lostpointercapture",
				e => pointers.delete(e.pointerId),
				{ signal },
			)
			canvas.addEventListener(
				"pointerdown",
				e => {
					canvas.setPointerCapture(e.pointerId)
					pointers.set(e.pointerId, e)
				},
				{ signal },
			)
			canvas.addEventListener(
				"pointermove",
				e => {
					const previous = pointers.get(e.pointerId)
					if (!previous) return
					const before = distance()
					pointers.set(e.pointerId, e)
					if (before) zoom.valueAsNumber *= distance() / before
					else {
						x -= ((e.clientX - previous.clientX) * size) / canvas.clientWidth
						y -= ((e.clientY - previous.clientY) * size) / canvas.clientHeight
					}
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
			for (const cancel of dialog.querySelectorAll(".cancel"))
				cancel.addEventListener("click", () => finish(), { signal })
			dialog.showModal()
			return Effect.sync(() => {
				controller.abort()
				resize.disconnect()
				image.onload = image.onerror = null
				URL.revokeObjectURL(url)
				dialog.close()
				dialog
					.closest("form")
					?.querySelector<HTMLInputElement>("input[type=file]")
					?.focus()
			})
		}),
)

export function avatarCrop(h: UI["h"], t: UI["t"], draft: Draft, file: File) {
	const label = t("Crop Avatar", "Avatar zuschneiden")
	return h.dialog
		.class("avatar-crop")
		.attr("aria-label", label)
		.onMount(Crop({ draft, file }))
		.children(
			h.h2.children(label),
			h.button
				.attr("type", "button")
				.class("cancel crop-close")
				.attr("aria-label", t("Close", "Schließen"))
				.children("×"),
			h.small.children(
				t(
					"Drag to select the square area of the photo you want to keep.",
					"Ziehe den Rahmen, um den quadratischen Bildausschnitt festzulegen.",
				),
			),
			h.div
				.class("crop-stage")
				.children(h.canvas.attr("tabindex", "0").attr("aria-label", label)),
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
			h.div
				.class("crop-actions")
				.children(
					h.button
						.attr("type", "button")
						.class("cancel")
						.children(t("Cancel", "Abbrechen")),
					h.button
						.attr("type", "button")
						.class("apply primary")
						.children(t("Crop", "Zuschneiden")),
				),
		)
}
