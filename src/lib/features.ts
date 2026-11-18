// Optional modules that are switched on per client deployment (via environment variables).
// The waiter module is sold as an add-on, so it stays off unless ENABLE_WAITER is "true".
export function isWaiterEnabled() {
  return process.env.ENABLE_WAITER?.trim().toLowerCase() === 'true';
}
