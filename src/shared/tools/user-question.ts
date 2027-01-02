import { Schema as S } from "effect"
import { clientTool } from "#shared/tools/define-tool"

export { userQuestionTool, userQuestionExecute }

let userQuestionInput = S.Struct({
	question: S.String.annotate({ description: "The question to ask the user" }),
	options: S.optional(
		S.Array(
			S.Struct({
				value: S.String.annotate({
					description: "The value to return when this option is selected",
				}),
				label: S.String.annotate({
					description: "The human-readable label for this option",
				}),
			}),
		),
	).annotate({
		description:
			"Multiple choice options. If not provided, presents a yes/no question.",
	}),
})

let userQuestionOutput = S.Struct({
	question: S.String,
	answer: S.Union([S.Boolean, S.String]),
	answerLabel: S.optional(S.String),
	answeredAt: S.String,
})

let userQuestionTool = clientTool("userQuestion", {
	description:
		"Ask the user a question and wait for their response. Can be a yes/no question or multiple choice.",
	input: userQuestionInput,
	output: userQuestionOutput,
})

async function userQuestionExecute(
	input: typeof userQuestionInput.Type,
	answer: boolean | string,
	answerLabel?: string,
): Promise<typeof userQuestionOutput.Type> {
	return {
		question: input.question,
		answer,
		answerLabel,
		answeredAt: new Date().toISOString(),
	}
}
