/**
 * Tool results stored on model messages are wrapped as `{ type: "json", value }`.
 * Returns the inner value, or the input unchanged when it is not wrapped.
 */
export function unwrapToolOutput(output: unknown): unknown {
  if (
    typeof output === "object" &&
    output !== null &&
    "type" in output &&
    (output as { type: unknown }).type === "json" &&
    "value" in output
  ) {
    return (output as { value: unknown }).value;
  }
  return output;
}