import { Layer } from "effect"
import { HttpRouter } from "effect/http"
import { chatRoutes } from "./features/chat"
import { pushRoutes } from "./features/push"

export const api = HttpRouter.toWebHandler(Layer.merge(chatRoutes, pushRoutes))
