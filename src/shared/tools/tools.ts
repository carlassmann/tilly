import { createListPeopleTool, createGetPersonDetailsTool } from "./person-read"
import { createListRemindersTool } from "./reminder-read"
import { createPersonTool } from "./person-create"
import { createUpdatePersonTool, createDeletePersonTool } from "./person-update"
import { createListNotesTool } from "./note-read"
import { createAddNoteTool } from "./note-create"
import { createEditNoteTool, createDeleteNoteTool } from "./note-update"
import { createAddReminderTool } from "./reminder-create"
import {
	createUpdateReminderTool,
	createRemoveReminderTool,
} from "./reminder-update"
import { userQuestionTool } from "./user-question"
import { Effect } from "effect"
import { Toolkit, type Tool } from "effect/ai"
import type { Worker } from "./define-tool"

const toolkit = Toolkit.make(
	createPersonTool,
	userQuestionTool,
	createListPeopleTool.tool,
	createGetPersonDetailsTool.tool,
	createUpdatePersonTool.tool,
	createDeletePersonTool.tool,
	createListNotesTool.tool,
	createAddNoteTool.tool,
	createEditNoteTool.tool,
	createDeleteNoteTool.tool,
	createListRemindersTool.tool,
	createAddReminderTool.tool,
	createUpdateReminderTool.tool,
	createRemoveReminderTool.tool,
)

export function createServerTools(worker: Worker) {
	return toolkit.pipe(
		Effect.provide(
			toolkit.toLayer({
				listPeople: createListPeopleTool.execute(worker),
				getPersonDetails: createGetPersonDetailsTool.execute(worker),
				updatePerson: createUpdatePersonTool.execute(worker),
				deletePerson: createDeletePersonTool.execute(worker),
				listNotes: createListNotesTool.execute(worker),
				addNote: createAddNoteTool.execute(worker),
				editNote: createEditNoteTool.execute(worker),
				deleteNote: createDeleteNoteTool.execute(worker),
				listReminders: createListRemindersTool.execute(worker),
				addReminder: createAddReminderTool.execute(worker),
				updateReminder: createUpdateReminderTool.execute(worker),
				removeReminder: createRemoveReminderTool.execute(worker),
			}),
		),
	)
}

export type MessageMetadata = {
	timezone: string
	locale: string
	userName: string
	timestamp: number
}
export type ToolSet = typeof toolkit.tools
// Keep the version-one Jazz wire format independent of the model provider.
type ToolPart = {
	[K in keyof ToolSet]: {
		type: `tool-${K}`
		toolName?: K
		toolCallId: string
		input: Tool.Parameters<ToolSet[K]>
		state: "input-available" | "output-available"
		output?: unknown
	}
}[keyof ToolSet]
export type TillyUIMessage = {
	id: string
	role: "assistant" | "user"
	metadata?: MessageMetadata
	parts: Array<{ type: "text"; text: string } | ToolPart>
}
