import { parsePhoneMessage, stageMessage } from "./demo-phone-protocol"

export function play(phone: HTMLIFrameElement) {
	const scenes = Array.from(
		document.querySelectorAll<HTMLElement>("[data-demo-scene]"),
	)
	const locale = document.documentElement.lang === "de" ? "de" : "en"
	const reduced = matchMedia("(prefers-reduced-motion: reduce)")
	let scheduled = false
	let active = -1
	function display() {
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
		const progress = reduced.matches
			? 1
			: Math.max(0, Math.min(1, (middle - bounds.top) / bounds.height))
		phone.contentWindow?.postMessage(
			stageMessage({ locale, sceneIndex, progress }),
			location.origin,
		)
	}
	function schedule() {
		if (!scheduled) requestAnimationFrame(display)
		scheduled = true
	}
	window.addEventListener("message", e => {
		if (e.source !== phone.contentWindow || e.origin !== location.origin) return
		const msg = parsePhoneMessage(e.data)
		if (msg?.type === "ready") display()
		if (msg?.type === "scroll") window.scrollBy(0, msg.deltaY)
	})
	window.addEventListener("scroll", schedule, { passive: true })
	window.addEventListener("resize", schedule)
	reduced.addEventListener("change", schedule)
	document
		.querySelector("[data-try]")
		?.addEventListener("click", () => phone.classList.toggle("interactive"))
	display()
}
