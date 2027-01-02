import { parsePhoneMessage, stageMessage } from "./demo-phone-protocol"
import "./stage.css"

export function play(phone: HTMLIFrameElement) {
	const scenes = Array.from(
		document.querySelectorAll<HTMLElement>("[data-demo-scene]"),
	)
	const locale = document.documentElement.lang === "de" ? "de" : "en"
	const stage = phone.parentElement
	const toggle = stage?.querySelector<HTMLButtonElement>("[data-try]")
	const end = scenes.at(-1)?.nextElementSibling
	if (!scenes.length || !stage || !toggle || !end) return
	stage.classList.add("demo-stage")
	for (const [i, scene] of scenes.entries()) {
		const number = scene.querySelector("small")
		if (i && number) number.textContent = String(i).padStart(2, "0")
	}
	end.setAttribute("data-demo-end", "")
	const slot = document.createElement("div")
	slot.className = "demo-slot"
	slot.setAttribute("aria-hidden", "true")
	const device = document.createElement("div")
	device.className = "demo-device"
	device.textContent = "9:41"
	const signal = document.createElement("span")
	signal.className = "demo-signal"
	device.append(signal)
	slot.append(device)
	const hint = document.createElement("div")
	hint.className = "demo-hint"
	hint.textContent =
		locale === "de"
			? "Das ist die echte App. Klick dich durch."
			: "This is the real app. Click around."
	const caption = document.createElement("div")
	caption.className = "demo-caption"
	caption.setAttribute("aria-hidden", "true")
	toggle.firstElementChild!.textContent =
		locale === "de" ? "Zum Ausprobieren tippen" : "Tap to try it"
	stage.append(hint, caption)
	const preview = document.createElement("div")
	preview.className = "demo-preview"
	preview.setAttribute("role", "status")
	const badge = document.createElement("span")
	badge.textContent =
		locale === "de" ? "Demo wird geladen…" : "Loading the demo…"
	preview.append(badge)
	preview.style.setProperty(
		"--light",
		`url(/images/demo/first-frame-${locale}-light.webp)`,
	)
	preview.style.setProperty(
		"--dark",
		`url(/images/demo/first-frame-${locale}-dark.webp)`,
	)
	phone.before(slot, preview)
	// Keep the app at its mobile viewport size, even on a short stage.
	const fit = () => {
		stage.style.setProperty("--intro-height", `${scenes[0].offsetHeight}px`)
		stage.style.setProperty(
			"--scale",
			String(Math.min(slot.clientWidth / 414, slot.clientHeight / 868)),
		)
	}
	fit()
	const observer = new ResizeObserver(fit)
	observer.observe(slot)
	observer.observe(scenes[0])
	const reduced = matchMedia("(prefers-reduced-motion: reduce)")
	let scheduled = false
	let active = -1
	let atEnd = false
	const display = () => {
		scheduled = false
		const middle = innerHeight / 2
		const sceneIndex = Math.max(
			0,
			scenes.findLastIndex(el => el.getBoundingClientRect().top <= middle),
		)
		const finished = end.getBoundingClientRect().top <= middle
		if (active !== sceneIndex || atEnd !== finished) {
			if (active !== sceneIndex) phone.classList.remove("interactive")
			active = sceneIndex
			atEnd = finished
			stage.toggleAttribute("data-end", atEnd)
			scenes.forEach((s, i) => s.toggleAttribute("data-active", i === active))
			const scene = finished ? end : scenes[active]
			caption.replaceChildren()
			if (active) {
				const heading = document.createElement("strong")
				heading.textContent = scene.querySelector("h2")?.textContent ?? ""
				const body = document.createElement("span")
				body.textContent = scene.querySelector("p")?.textContent ?? ""
				if (finished) {
					body.textContent =
						locale === "de"
							? "Tipp aufs Handy, um die echte App auszuprobieren, oder starte mit deinen eigenen Freunden."
							: "Tap the phone to try the real app, or start with your own friends."
					caption.removeAttribute("aria-hidden")
					caption.append(
						heading,
						" ",
						body,
						...Array.from(scene.querySelectorAll("a,button"), el =>
							el.cloneNode(true),
						),
					)
				} else {
					caption.setAttribute("aria-hidden", "true")
					heading.dataset.number = String(active).padStart(2, "0")
					caption.append(heading, body)
				}
				if (!reduced.matches) caption.animate({ opacity: [0, 1] }, 500)
			}
		}
		const bounds = scenes[sceneIndex].getBoundingClientRect()
		const length =
			bounds.height +
			parseFloat(getComputedStyle(scenes[sceneIndex]).marginBottom)
		const progress = reduced.matches
			? 1
			: Math.max(0, Math.min(1, (middle - bounds.top) / Math.max(1, length)))
		phone.contentWindow?.postMessage(
			stageMessage({ locale, sceneIndex, progress }),
			location.origin,
		)
	}
	function schedule() {
		if (!scheduled) requestAnimationFrame(() => display())
		scheduled = true
	}
	window.addEventListener("message", e => {
		if (e.source !== phone.contentWindow || e.origin !== location.origin) return
		const msg = parsePhoneMessage(e.data)
		if (msg?.type === "ready") {
			display()
			stage.setAttribute("data-ready", "")
			if (reduced.matches) preview.remove()
			else if (preview.isConnected && !preview.getAnimations().length) {
				const fade = preview.animate({ opacity: [1, 0] }, 400)
				fade.onfinish = () => preview.remove()
			}
		}
		if (msg?.type === "visitor") stage.setAttribute("data-tried", "")
		if (msg?.type === "scroll") window.scrollBy(0, msg.deltaY)
	})
	window.addEventListener("scroll", schedule, { passive: true })
	window.addEventListener("resize", schedule)
	reduced.addEventListener("change", schedule)
	toggle.addEventListener("click", () => {
		// Returning gives swipes back to the page. Keep the visitor's
		// edits visible until the next scene takes over.
		phone.classList.toggle("interactive")
	})
	display()
}
