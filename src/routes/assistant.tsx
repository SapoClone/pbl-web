import { FileRoute } from "@tanstack/react-router"
import { AssistantPage } from "@/features/assistant/AssistantPage"

export const Route = new FileRoute('/assistant').createRoute({
  component: AssistantPage
})
