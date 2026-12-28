export const RULES = {
  "loan-length": { value: 14, unit: "days" },
  "reservation-hold": { value: 3, unit: "days" },
  "free-late-days": { value: 2, unit: "days" },
  "late-fee": { value: 25, unit: "cents" },
};

export const CLOSED_WEEKDAYS = [0];
export const CLOSED_DATES = ["2026-12-25", "2027-01-01"];

export function ruleValue(id) {
  const rule = RULES[id];
  if (!rule) throw new Error(`unknown rule: ${id}`);
  return rule.value;
}

export function isOpen(date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return !CLOSED_WEEKDAYS.includes(day) && !CLOSED_DATES.includes(date);
}

export function addDays(date, days) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function dueDate(startDate) {
  return addDays(startDate, ruleValue("loan-length"));
}

export function holdExpired(readyDate, today) {
  return today > addDays(readyDate, ruleValue("reservation-hold"));
}
