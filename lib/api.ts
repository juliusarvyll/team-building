import { ZodError } from "zod";

export function apiError(error: unknown) {
  if (error instanceof ZodError) {
    return Response.json(
      { error: "Validation failed", details: error.flatten() },
      { status: 400 },
    );
  }

  if (error instanceof Error) {
    const status = error.message.startsWith("Not found") ? 404 : 400;
    return Response.json({ error: error.message }, { status });
  }

  return Response.json({ error: "Unexpected server error" }, { status: 500 });
}

export async function readJson(request: Request) {
  const text = await request.text();
  return text ? JSON.parse(text) : {};
}
