import { Effect } from "effect"
import { Mount } from "effect/ui"

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

// Keep gesture state local to the mounted DOM. Only committed actions enter update.
function gesture(
	name: string,
	setup: (node: HTMLElement, signal: AbortSignal) => void,
) {
	return Mount.make(name, {}, (node: HTMLElement) =>
		Effect.callback<never>(() => {
			const controller = new AbortController()
			setup(node, controller.signal)
			return Effect.sync(() => controller.abort())
		}),
	)
}

export const QuickSearch = gesture("Type to search", (node, signal) => {
	document.addEventListener(
		"keydown",
		event => {
			if (
				event.defaultPrevented ||
				event.isComposing ||
				event.key.length !== 1 ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey
			)
				return
			if (
				event.target instanceof HTMLElement &&
				(event.target.isContentEditable ||
					event.target.closest("input,textarea,select,dialog") ||
					(event.key === " " && event.target.closest("button,summary,a")))
			)
				return
			node.focus()
		},
		{ signal },
	)
})

export const Tap = gesture("Tab feedback", (node, signal) => {
	let animation: Animation | undefined
	const pressed = "scale(.8) rotate(-3deg)"
	node.addEventListener(
		"pointerdown",
		e => {
			if (reduced() || e.button !== 0) return
			const icon = node.querySelector("svg")
			if (!icon) return
			animation?.cancel()
			animation = icon.animate(
				[{ transform: "none" }, { transform: pressed }],
				{ duration: 120, easing: "ease-out", fill: "forwards" },
			)
		},
		{ signal },
	)
	function release() {
		if (!animation) return
		animation.cancel()
		animation = undefined
		node
			.querySelector("svg")
			?.animate(
				[
					{ transform: pressed, easing: "ease-out" },
					{ transform: "scale(1.2) rotate(3deg)", easing: "ease-in-out" },
					{ transform: "none" },
				],
				320,
			)
	}
	for (const event of ["pointerup", "pointercancel", "pointerleave"])
		node.addEventListener(event, release, { signal })
})

// Unit mass, zero initial velocity. Sample the underdamped spring for WAAPI.
function spring(stiffness: number, damping: number) {
	const a = damping / 2
	const w = Math.sqrt(stiffness - a * a)
	return Array.from({ length: 31 }, (_, i) => {
		const t = i / 60
		return i === 30
			? 0
			: Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t))
	})
}
const settle = spring(500, 35)
const rebound = spring(300, 25)

function haptic() {
	if (navigator.vibrate) return navigator.vibrate(10)
	// Safari supplies native tactile feedback for switch controls.
	const toggle = document.createElement("input")
	if (!("switch" in toggle)) return
	toggle.type = "checkbox"
	toggle.setAttribute("switch", "")
	toggle.hidden = true
	document.body.append(toggle)
	toggle.click()
	toggle.remove()
}
export const Sheet = gesture("Sheet", (node, signal) => {
	if (!(node instanceof HTMLDialogElement)) return
	const trigger = document.activeElement
	node.showModal()
	// Browsers can force-close on repeated Escape. Only the model dismisses
	// this editor: a failed save must leave its draft and alert visible.
	node.addEventListener(
		"close",
		() => {
			if (node.isConnected && !node.open) node.showModal()
		},
		{ signal },
	)
	const close = node.querySelector<HTMLButtonElement>(".close")!
	if (node.getAttribute("role") === "alertdialog") {
		node.querySelector<HTMLButtonElement>(".panel button")?.focus()
	} else if (matchMedia("(pointer:fine)").matches) {
		node
			.querySelector<HTMLElement>(
				"form input:not([type=file],[type=hidden],[type=checkbox],[disabled]), form textarea, form select",
			)
			?.focus()
	}
	node.addEventListener(
		"keydown",
		event => {
			if (
				event.defaultPrevented ||
				event.isComposing ||
				(event.target instanceof Element &&
					event.target.closest("dialog") !== node) ||
				event.repeat ||
				event.shiftKey ||
				event.altKey ||
				event.key !== "Enter" ||
				!(event.ctrlKey || event.metaKey) ||
				close.disabled
			)
				return
			const form = node.querySelector("form")
			if (!form || form.querySelector('[type="submit"]:disabled')) return
			event.preventDefault()
			form.requestSubmit()
		},
		{ signal },
	)
	let closing = false
	let dispatched = false
	function dismiss() {
		if (closing || close.disabled) return
		closing = true
		node.classList.add("leaving")
		void Promise.allSettled(node.getAnimations().map(a => a.finished)).then(
			() => {
				dispatched = true
				if (!signal.aborted) close.click()
				dispatched = false
				closing = false
				node.classList.remove("leaving")
			},
		)
	}
	close.addEventListener(
		"click",
		event => {
			if (dispatched) return
			event.stopImmediatePropagation()
			dismiss()
		},
		{ capture: true, signal },
	)
	node.addEventListener(
		"cancel",
		e => {
			e.preventDefault()
			dismiss()
		},
		{ signal },
	)
	node.addEventListener(
		"click",
		e => {
			if (e.target !== node) return
			const box = node.getBoundingClientRect()
			if (
				e.clientY < box.top ||
				e.clientY > box.bottom ||
				e.clientX < box.left ||
				e.clientX > box.right
			)
				dismiss()
		},
		{ signal },
	)
	const handle = node.querySelector<HTMLElement>(".handle")!
	let start = 0,
		offset = 0
	node.addEventListener(
		"pointerdown",
		e => {
			if (
				!e.isPrimary ||
				node.getAttribute("role") === "alertdialog" ||
				!(
					e.target instanceof Element &&
					e.target.closest(".handle,#editor-title")
				)
			)
				return
			handle.setPointerCapture(e.pointerId)
			start = e.clientY
			offset = 0
		},
		{ signal },
	)
	handle.addEventListener(
		"pointermove",
		e => {
			if (!handle.hasPointerCapture(e.pointerId)) return
			const distance = Math.max(0, e.clientY - start)
			if (distance > 100 !== offset > 100) haptic()
			offset = distance
			node.style.translate = `0 ${offset}px`
		},
		{ signal },
	)
	handle.addEventListener(
		"lostpointercapture",
		() => {
			if (offset > 100 && !close.disabled) dismiss()
			else {
				node.style.translate = ""
				if (!reduced())
					node.animate(
						rebound.map(v => ({ translate: `0 ${offset * v}px` })),
						500,
					)
			}
		},
		{ signal },
	)
	handle.addEventListener(
		"pointercancel",
		() => {
			offset = 0
		},
		{ signal },
	)
	signal.addEventListener("abort", () => {
		node.close()
		if (trigger instanceof HTMLElement && trigger.isConnected)
			trigger.focus({ preventScroll: true })
	})
})

let active: (() => void) | undefined
export const TouchSurface = gesture("Touch surface", (_, signal) => {
	// Safari needs a capturing listener to continue delivering repeated swipes.
	document.addEventListener("touchstart", () => {}, {
		capture: true,
		passive: true,
		signal,
	})
	document.addEventListener(
		"pointerdown",
		event => {
			if (!(event.target instanceof Element && event.target.closest("article")))
				active?.()
		},
		{ signal },
	)
})
export const Swipe = gesture("Swipe row", (node, signal) => {
	const front = node.querySelector<HTMLElement>(".front")!
	let x = 0,
		start = 0,
		y = 0,
		origin = 0,
		armed = false,
		moved = false,
		rejected = false,
		ignoreUntil = 0
	let action: HTMLButtonElement | null = null
	let sound: AudioContext | undefined
	function feedback() {
		haptic()
		if (!window.AudioContext) return
		const ctx = (sound ??= new AudioContext())
		if (ctx.state === "suspended") void ctx.resume().catch(() => {})
		const tone = ctx.createOscillator(),
			gain = ctx.createGain(),
			now = ctx.currentTime
		tone.type = "triangle"
		tone.frequency.setValueAtTime(armed ? 420 : 340, now)
		tone.frequency.exponentialRampToValueAtTime(armed ? 260 : 220, now + 0.045)
		gain.gain.setValueAtTime(0.0001, now)
		gain.gain.exponentialRampToValueAtTime(0.13, now + 0.003)
		gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
		tone.connect(gain).connect(ctx.destination)
		tone.start()
		tone.stop(now + 0.045)
	}
	function snap(target = 0, committed = false) {
		const from = x
		x = target
		front.style.transform = `translateX(${x}px)`
		if (!reduced()) {
			const timing = {
				duration: 500,
				delay: committed ? 150 : 0,
				fill: "backwards" as const,
			}
			front.animate(
				settle.map(v => ({ transform: `translateX(${x + (from - x) * v}px)` })),
				timing,
			)
			if (action)
				action.animate(
					settle.map(v => {
						const amount = Math.abs(x + (from - x) * v)
						return {
							width: `${Math.max(64, amount)}px`,
							opacity: Math.min(1, Math.max(0, (amount - 21.6) / 36.4)),
						}
					}),
					timing,
				)
			if (committed)
				node.animate(
					[
						{ transform: "none", easing: "ease-out" },
						{ transform: "scale(.98,1.02)", offset: 0.2 },
						...settle.slice(1).map((v, i) => ({
							transform: `scale(${1 - 0.02 * v},${1 + 0.02 * v})`,
							offset: 0.2 + (0.8 * (i + 1)) / 30,
						})),
					],
					500,
				)
		}
		if (action) {
			action.inert = !x
			action.style.width = ""
			action.style.scale = ""
			action.style.opacity = ""
			action.classList.remove("armed")
		}
		if (!x && active === snap) active = undefined
		armed = false
	}
	front.addEventListener(
		"pointerdown",
		e => {
			if (e.pointerType !== "touch" || !e.isPrimary) return
			if (active !== snap) active?.()
			start = e.clientX
			y = e.clientY
			origin = x
			if (front.getAnimations().length) {
				const transform = getComputedStyle(front).transform
				if (transform !== "none") origin = new DOMMatrixReadOnly(transform).m41
			}
			moved = false
			rejected = false
		},
		{ signal },
	)
	front.addEventListener(
		"pointermove",
		e => {
			if (e.pointerType !== "touch" || !e.isPrimary || rejected) return
			const dx = e.clientX - start
			if (!moved) {
				const dy = Math.abs(e.clientY - y)
				if (Math.abs(dx) < 15 && dy < 15) return
				if (Math.abs(dx) < dy * 2) {
					rejected = true
					return
				}
				front.setPointerCapture(e.pointerId)
				// A new swipe away from a closing action starts on the other side.
				if (x === 0 && origin * dx < 0) origin = 0
				front.getAnimations().forEach(a => a.cancel())
				action?.getAnimations().forEach(a => a.cancel())
				moved = true
				active = snap
			}
			const delta = origin + dx
			const next = node.querySelector<HTMLButtonElement>(
				delta > 0 ? ".right-swipe" : ".left-swipe",
			)
			if (action !== next && action) {
				action.inert = true
				action.style.width = ""
				action.style.scale = ""
				action.style.opacity = ""
				action.classList.remove("armed")
			}
			action = next
			const threshold = node.clientWidth * 0.5
			const distance = action ? Math.abs(delta) : 0
			if (armed !== distance > threshold) {
				armed = !armed
				feedback()
			}
			x = action
				? Math.sign(delta) *
					(armed ? threshold + (distance - threshold) * 0.3 : distance)
				: 0
			front.style.transform = `translateX(${x}px)`
			if (action) {
				action.classList.toggle("armed", armed)
				const progress = Math.min(1, Math.max(0, (distance - 21.6) / 36.4))
				action.style.width = `${Math.max(64, Math.abs(x))}px`
				action.style.scale = String(0.3 + 0.7 * progress)
				action.style.opacity = String(progress)
			}
		},
		{ signal },
	)
	front.addEventListener(
		"pointerup",
		() => {
			if (!moved) return
			moved = false
			ignoreUntil = performance.now() + 100
			if (armed && action) {
				const button = action
				snap(0, true)
				button.click()
			} else snap(Math.abs(x) > node.clientWidth * 0.15 ? Math.sign(x) * 70 : 0)
		},
		{ signal },
	)
	front.addEventListener(
		"pointercancel",
		() => {
			if (moved) snap()
			moved = false
		},
		{ signal },
	)
	front.addEventListener(
		"click",
		e => {
			if (x || performance.now() < ignoreUntil) {
				e.stopPropagation()
				e.preventDefault()
				if (x && performance.now() >= ignoreUntil) snap()
			}
		},
		{ capture: true, signal },
	)
	node.addEventListener(
		"click",
		() => {
			if (x) snap()
		},
		{ signal },
	)
	signal.addEventListener("abort", () => {
		if (active === snap) active = undefined
		void sound?.close()
	})
})
