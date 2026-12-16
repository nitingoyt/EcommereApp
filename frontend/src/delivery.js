const calendarLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function deliveryDateLabel({ estimatedFrom, estimatedTo }) {
  if (!estimatedFrom || !estimatedTo) return "";
  const from = calendarLabel.format(new Date(estimatedFrom));
  return estimatedFrom === estimatedTo ? from : from + "–" + calendarLabel.format(new Date(estimatedTo));
}
