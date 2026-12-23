export const dynamic = "force-dynamic";

export async function GET() {
  const origin = process.env.NAGAR_API_URL;
  let ok = false;
  if (origin) {
    try {
      const res = await fetch(new URL("/api/v1/ready", origin), {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      ok = res.ok && (await res.json()).ready === true;
    } catch {
      // Return no infrastructure details.
    }
  }
  return Response.json(
    { ok },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
