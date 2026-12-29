export function safeJsonScript(value: unknown): string {
  const json = JSON.stringify(value);
  return (json === undefined ? "null" : json).replace(/</g, "\\u003c");
}
