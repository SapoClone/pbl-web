import { axiosClient } from "@/api/axios"

export const getMyAccount = async () => {
  const { data } = await axiosClient.get<{ name: string | null; email: string }>("/accounts/me")
  return data
}
