/** Liest den JSON-Body; bei ungültigem JSON ein leeres Objekt. */
export async function readJson(req: { json(): Promise<unknown> }): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null)
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
}
