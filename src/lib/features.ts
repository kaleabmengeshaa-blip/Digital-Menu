export function isWaiterEnabled() {
  return process.env.ENABLE_WAITER?.trim().toLowerCase() === "true";
}
