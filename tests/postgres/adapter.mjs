import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";
import { once } from "node:events";
const db = await PGlite.create({ extensions: { postgis } });
await db.exec(
  `create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql as $$ select current_setting('request.user',true)::uuid $$; create schema storage; create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security`,
);
const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
await server.start();
try {
  const port = server.server.address().port;
  const child = spawn(
    process.env.PYTHON || "python",
    ["workflow.py", String(port)],
    { stdio: "inherit" },
  );
  const [code] = await once(child, "close");
  process.exitCode = code ?? 1;
} finally {
  await server.stop();
  await db.close();
}
