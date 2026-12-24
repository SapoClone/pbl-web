const vietnamDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
})

/** `YYYY-MM-DD` of the store's day. The API groups sales by Vietnam day; `toISOString()` gives the day before until 07:00. */
export const storeDay = (date: Date = new Date()) => vietnamDay.format(date)
