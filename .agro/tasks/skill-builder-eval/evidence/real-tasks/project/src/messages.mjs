export const MESSAGES = {
  "loan.started": "You borrowed {item}. Please bring it back by {due}.",
  "loan.overdue": "{item} was due on {due}. Bring it to any branch, or ask the desk for more time.",
  "reservation.ready": "{item} is ready for you. Collect it at {branch} by {until}.",
  "reservation.expired": "The hold on {item} ended on {until}. You can reserve it again at any branch.",
  "fee.added": "A late fee of {amount} is on your account. You can pay it at any branch.",
};

export function message(key, values = {}) {
  const text = MESSAGES[key];
  if (!text) throw new Error(`unknown message: ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`message ${key} needs a value for ${name}`);
    return values[name];
  });
}
