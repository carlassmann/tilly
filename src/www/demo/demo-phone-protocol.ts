export {
	stageMessage,
	parseStageMessage,
	phoneMessage,
	parsePhoneMessage,
	forwardWheel,
}
export type { StageMessage, PhoneMessage }

const source = "tilly-demo-phone"

// Where the landing page's scroll is; the phone works out the rest itself.
type StageMessage = {
	locale: "en" | "de"
	sceneIndex: number
	progress: number
	resume?: boolean
}

function fromDemo(data: unknown): data is Record<string, unknown> {
	return (
		!!data &&
		typeof data === "object" &&
		"source" in data &&
		data.source === source
	)
}

function stageMessage(message: StageMessage) {
	return { source, ...message }
}

function parseStageMessage(data: unknown): StageMessage | null {
	if (!fromDemo(data)) return null
	const { locale, sceneIndex, progress } = data
	if (
		(locale !== "en" && locale !== "de") ||
		typeof sceneIndex !== "number" ||
		!Number.isInteger(sceneIndex) ||
		typeof progress !== "number" ||
		!Number.isFinite(progress)
	)
		return null
	return { locale, sceneIndex, progress, resume: data.resume === true }
}

// What the phone tells the page: it has started, the visitor took over, or
// the wheel turned over it and should scroll the page.
type PhoneMessage =
	{ type: "ready" } | { type: "visitor" } | { type: "scroll"; deltaY: number }

function phoneMessage(message: PhoneMessage) {
	return { source, ...message }
}

function parsePhoneMessage(data: unknown): PhoneMessage | null {
	if (!fromDemo(data)) return null
	const { type, deltaY } = data
	if (type === "ready" || type === "visitor") return { type }
	if (
		type === "scroll" &&
		typeof deltaY === "number" &&
		Number.isFinite(deltaY)
	)
		return { type, deltaY }
	return null
}

// The page's scroll drives the story, so the wheel over the phone scrolls the
// page rather than the app.
function forwardWheel(target: EventTarget, scroll: (deltaY: number) => void) {
	function handleWheel(event: Event) {
		if (!(event instanceof WheelEvent)) return
		if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
		event.preventDefault()
		scroll(
			event.deltaMode === WheelEvent.DOM_DELTA_LINE
				? event.deltaY * 16
				: event.deltaY,
		)
	}
	target.addEventListener("wheel", handleWheel, { passive: false })
	return () => target.removeEventListener("wheel", handleWheel)
}
