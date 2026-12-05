// Reads a JSON request body as a plain object. Anything else (bad JSON, `null`, a number, an array) becomes {},
// so routes can read `body.x` without crashing on odd input.
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const v: unknown = await req.json().catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
