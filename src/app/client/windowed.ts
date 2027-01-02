import { Effect, Queue, Schema, Stream } from "effect"
import { Mount } from "effect/ui"
import { type Entry, Message } from "./model"
import { row, type UI } from "./view"

const estimate = 100
const overscan = 6
const measurements = new Map<string, Map<string, number>>()
const maxLists = 8
const maxRows = 20_000

function remember<T>(
	cache: Map<string, T>,
	key: string,
	value: T,
	limit: number,
) {
	cache.delete(key)
	cache.set(key, value)
	if (cache.size > limit) {
		let oldest = cache.keys().next()
		if (!oldest.done) cache.delete(oldest.value)
	}
}

function measurementsFor(key: string) {
	let sizes = measurements.get(key) ?? new Map<string, number>()
	remember(measurements, key, sizes, maxLists)
	return sizes
}

function indexAt(offsets: readonly number[], y: number) {
	let low = 0
	let high = offsets.length - 1
	while (low + 1 < high) {
		let mid = Math.floor((low + high) / 2)
		if (offsets[mid] <= y) low = mid
		else high = mid
	}
	return low
}

function layout(offsets: readonly number[], top: number, pins: number[]) {
	let count = offsets.length - 1
	let start = Math.max(0, indexAt(offsets, top) - overscan)
	let end = Math.min(
		count,
		indexAt(offsets, top + window.innerHeight) + 1 + overscan,
	)
	let spans = [{ start, end }]
	for (let index of pins) {
		if (index >= 0 && index < count)
			spans.push({ start: index, end: index + 1 })
	}
	let ranges: { start: number; end: number; before: number }[] = []
	let cursor = 0
	for (let span of spans.sort((a, b) => a.start - b.start)) {
		let last = ranges.at(-1)
		if (last && span.start <= cursor) last.end = Math.max(cursor, span.end)
		else ranges.push({ ...span, before: offsets[span.start] - offsets[cursor] })
		cursor = Math.max(cursor, span.end)
	}
	return { ranges, after: offsets[count] - offsets[cursor] }
}

const Viewport = Mount.makeStream(
	"List viewport",
	{
		args: {
			list: Schema.String,
			ids: Schema.Array(Schema.String),
			expanded: Schema.String,
		},
	},
	(node: HTMLElement, initial, changes) =>
		Stream.callback<Message>(queue =>
			Effect.gen(function* () {
				let args = initial
				let cacheKey = `${args.list}:${node.clientWidth}`
				let sizes = measurementsFor(cacheKey)
				let expandedHeight: number | undefined
				let offsets: number[] = []
				let expanded = -1
				let frame = 0
				let previous = ""
				let controller = new AbortController()
				let { signal } = controller

				function schedule() {
					if (!frame) frame = requestAnimationFrame(measure)
				}

				function size(id: string) {
					if (id === args.expanded && expandedHeight) return expandedHeight
					return sizes.get(id) ?? estimate
				}

				function measure() {
					frame = 0
					if (!node.isConnected) return
					let nextKey = `${args.list}:${node.clientWidth}`
					if (nextKey !== cacheKey) {
						cacheKey = nextKey
						sizes = measurementsFor(cacheKey)
						expandedHeight = undefined
						offsets = []
					}
					let top = -node.getBoundingClientRect().top
					let focused = -1
					let dirty = !offsets.length
					let correction = 0
					for (let child of node.querySelectorAll<HTMLElement>(
						":scope > article",
					)) {
						let index = Number(child.dataset.index)
						let id = args.ids[index]
						if (!id || id !== child.dataset.row) continue
						if (child.contains(document.activeElement)) focused = index
						let height = child.getBoundingClientRect().height
						let old = size(id)
						if (!height || old === height) continue
						// Keep the first visible row steady when scrolling into unmeasured rows above it.
						if (offsets[index + 1] <= top) correction += height - old
						if (id === args.expanded) expandedHeight = height
						else remember(sizes, id, height, maxRows)
						dirty = true
					}
					if (dirty) {
						offsets = [0]
						for (let id of args.ids)
							offsets.push(offsets[offsets.length - 1] + size(id))
					}
					if (correction) {
						window.scrollBy(0, correction)
						top = -node.getBoundingClientRect().top
					}
					let listWindow = layout(offsets, top, [expanded, focused])
					let key = JSON.stringify(listWindow)
					if (key === previous) return
					previous = key
					Queue.offerUnsafe(queue, Message.ListWindow({ listWindow }))
				}

				let resize = new ResizeObserver(schedule)
				function observe() {
					resize.disconnect()
					resize.observe(node)
					for (let child of node.children) resize.observe(child)
					schedule()
				}
				let children = new MutationObserver(observe)
				children.observe(node, { childList: true })
				observe()
				window.addEventListener("scroll", schedule, { passive: true, signal })
				window.addEventListener("resize", schedule, { signal })
				node.addEventListener("focusin", schedule, { signal })
				node.addEventListener("focusout", schedule, { signal })
				yield* Effect.addFinalizer(() =>
					Effect.sync(() => {
						controller.abort()
						children.disconnect()
						resize.disconnect()
						cancelAnimationFrame(frame)
					}),
				)
				yield* Stream.runForEach(changes, next =>
					Effect.sync(() => {
						args = next
						expandedHeight = undefined
						expanded = args.ids.indexOf(args.expanded)
						offsets = []
						schedule()
					}),
				)
			}),
		),
)

export function windowed(ui: UI, rows: readonly Entry[]) {
	let { h, m } = ui
	if (rows.length <= 50) return h.div.children(rows.map(e => row(ui, e)))

	let list = JSON.stringify([
		ui.data.account,
		ui.data.locale,
		m.route.page,
		m.route.id,
		rows[0].kind,
		m.filter,
	])
	let { ranges, after } = m.listWindow ?? {
		ranges: [{ start: 0, end: 24, before: 0 }],
		after: (rows.length - 24) * estimate,
	}
	function spacer(key: string, height: number) {
		return h.div
			.key(key)
			.attr("aria-hidden", "true")
			.style({ height: `${height}px` })
	}
	let children = []
	for (let { start, end, before } of ranges) {
		if (before) children.push(spacer(`gap:${start}`, before))
		for (let i = start; i < Math.min(end, rows.length); i++) {
			children.push(
				row(ui, rows[i])
					.attr("data-index", String(i))
					.attr("data-row", rows[i].id),
			)
		}
	}
	if (after) children.push(spacer("tail", after))
	return h.div
		.style({ overflowAnchor: "none" })
		.onMount(Viewport({ list, ids: rows.map(e => e.id), expanded: m.expanded }))
		.children(children)
}
