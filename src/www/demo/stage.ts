import { parsePhoneMessage, stageMessage } from "./demo-phone-protocol"
import "./stage.css"

export function play(phone: HTMLIFrameElement) {
	const scenes = Array.from(
		document.querySelectorAll<HTMLElement>("[data-demo-scene]"),
	)
	const locale = document.documentElement.lang === "de" ? "de" : "en"
	if (!scenes.length) return
	const preview = document.createElement("div")
	preview.className = "demo-preview"
	preview.setAttribute("role", "status")
	preview.textContent =
		locale === "de" ? "Demo wird geladen…" : "Loading the demo…"
	preview.style.setProperty(
		"--light",
		`url(/images/demo/first-frame-${locale}-light.webp)`,
	)
	preview.style.setProperty(
		"--dark",
		`url(/images/demo/first-frame-${locale}-dark.webp)`,
	)
	phone.before(preview)
	const size = new ResizeObserver(() => {
		preview.style.width = `${phone.offsetWidth}px`
		preview.style.height = `${phone.offsetHeight}px`
	})
	size.observe(phone)
	const reduced = matchMedia("(prefers-reduced-motion: reduce)")
	let scheduled = false
	let active = -1
	function display(resume = false) {
		scheduled = false
		const middle = innerHeight / 2
		const sceneIndex = Math.max(
			0,
			scenes.findLastIndex(el => el.getBoundingClientRect().top <= middle),
		)
		if (active !== sceneIndex) {
			active = sceneIndex
			scenes.forEach((s, i) => s.toggleAttribute("data-active", i === active))
			phone.classList.remove("interactive")
		}
		const bounds = scenes[sceneIndex].getBoundingClientRect()
		const length =
			bounds.height +
			parseFloat(getComputedStyle(scenes[sceneIndex]).marginBottom)
		const progress = reduced.matches
			? 1
			: Math.max(0, Math.min(1, (middle - bounds.top) / Math.max(1, length)))
		phone.contentWindow?.postMessage(
			stageMessage({ locale, sceneIndex, progress, resume }),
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
			size.disconnect()
			if (reduced.matches) preview.remove()
			else if (preview.isConnected && !preview.getAnimations().length) {
				const fade = preview.animate({ opacity: [1, 0] }, 400)
				fade.onfinish = () => preview.remove()
			}
		}
		if (msg?.type === "scroll") window.scrollBy(0, msg.deltaY)
	})
	window.addEventListener("scroll", schedule, { passive: true })
	window.addEventListener("resize", schedule)
	reduced.addEventListener("change", schedule)
	const toggle = document.querySelector<HTMLButtonElement>("[data-try]")
	toggle?.addEventListener("click", () => {
		if (!phone.classList.toggle("interactive")) display(true)
	})
	// A tap anywhere on the inactive phone starts touch interaction. Swipes
	// still scroll the page because the iframe ignores pointer events.
	phone.parentElement?.addEventListener("click", event => {
		if (event.target !== phone.parentElement || !(event instanceof MouseEvent))
			return
		const box = phone.getBoundingClientRect()
		if (
			event.clientX >= box.left &&
			event.clientX <= box.right &&
			event.clientY >= box.top &&
			event.clientY <= box.bottom
		)
			phone.classList.add("interactive")
	})
	display()
}
