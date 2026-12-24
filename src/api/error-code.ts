import { isAxiosError } from "axios"

/** The business `errorCode` of a failed platform call (`R001`, `S001`, ...), or null when the answer has none */
export const apiErrorCode = (error: unknown): string | null => {
  const data = (error as { response?: { data?: { errorCode?: unknown } } })?.response?.data
  return typeof data?.errorCode === "string" ? data.errorCode : null
}

/** The call may have worked but its answer never came: a gateway timeout or a lost connection, not a refusal */
export const gotNoAnswer = (error: unknown): boolean =>
  isAxiosError(error) && (!error.response || error.response.status >= 502)
