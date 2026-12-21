const allowed = new Set([
  "NEXT_PUBLIC_API_BASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN",
]);
for (const [name, value] of Object.entries(process.env)) {
  if (!name.startsWith("NEXT_PUBLIC_") || !value) continue;
  if (
    !allowed.has(name) ||
    (name.endsWith("_URL") &&
      !/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(value)) ||
    (name.endsWith("_TOKEN") && !/^pk\.[\w-]+\.[\w-]+$/.test(value)) ||
    (name.endsWith("_KEY") && !/^sb_publishable_[\w-]+$/.test(value))
  ) {
    throw new Error(
      "Unsafe public environment variable. Check frontend configuration.",
    );
  }
}
export default {
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";
    return [
      {source:"/orvo", destination:"/orvo/index.html"},
      {source:"/orvo/generate", destination:api + "/api/v1/orvo/draft"},
    ];
  },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; img-src 'self' data: blob: https://*.mapbox.com https://*.supabase.co; worker-src blob: 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' " +
              (process.env.NODE_ENV === "development" ? "'unsafe-eval'" : "") +
              "; connect-src 'self' http://localhost:8000 http://127.0.0.1:8000 https://*.mapbox.com https://*.supabase.co " +
              (process.env.NEXT_PUBLIC_API_BASE_URL || "") +
              "; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
    ];
  },
};
