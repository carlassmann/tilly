import { Data } from "effect"

export class WorkerTimeout extends Data.TaggedError("WorkerTimeout")<{
	message: string
}> {}

export class UsageLimitExceeded extends Data.TaggedError("UsageLimitExceeded")<{
	message: string
}> {}

export class InputTooLarge extends Data.TaggedError("InputTooLarge")<{
	message: string
	overflow: number
}> {}

export class EmptyMessages extends Data.TaggedError("EmptyMessages")<{
	message: string
}> {}

export class NotFound extends Data.TaggedError("NotFound")<{
	message: string
}> {}

export class SendFailed extends Data.TaggedError("SendFailed")<{
	message: string
	shouldRemove: boolean
}> {}

export class SyncFailed extends Data.TaggedError("SyncFailed")<{
	message: string
}> {}

export class ServerError extends Data.TaggedError("ServerError")<{
	message: string
}> {}

type DomainError =
	| WorkerTimeout
	| UsageLimitExceeded
	| InputTooLarge
	| EmptyMessages
	| NotFound
	| SendFailed
	| SyncFailed
	| ServerError

type StatusCode = 400 | 413 | 429 | 500 | 504

export function errorToStatus(error: DomainError): StatusCode {
	switch (error._tag) {
		case "WorkerTimeout":
			return 504
		case "UsageLimitExceeded":
			return 429
		case "InputTooLarge":
			return 413
		case "EmptyMessages":
			return 400
		case "NotFound":
			return 400
		case "SendFailed":
			return 500
		case "SyncFailed":
			return 500
		case "ServerError":
			return 500
	}
}
