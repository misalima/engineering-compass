/** Local-only owner bypass for browser verification without GitHub OAuth. */
export function isDevAuthBypass(
  value = process.env.AUTH_DEV_BYPASS,
  nodeEnv = process.env.NODE_ENV,
) {
  return value === "1" && nodeEnv !== "production";
}
