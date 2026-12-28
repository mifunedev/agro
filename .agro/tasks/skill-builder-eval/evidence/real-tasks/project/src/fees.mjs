import { addDays, isOpen, ruleValue } from "./rules.mjs";

export function lateDays(due, returned) {
  let days = 0;
  for (let day = addDays(due, 1); day <= returned; day = addDays(day, 1)) {
    if (isOpen(day)) days += 1;
  }
  return days;
}

export function lateFee({ due, returned, priceCents }) {
  const charged = Math.max(0, lateDays(due, returned) - ruleValue("free-late-days"));
  return Math.min(charged * ruleValue("late-fee"), priceCents);
}
