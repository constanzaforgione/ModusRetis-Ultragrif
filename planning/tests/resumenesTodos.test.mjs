// Todos pueden cargar resúmenes (supabase/migrations/0014_resumenes_todos.sql)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8");
const ADMIN = "00000000-0000-0000-0000-00000000000a";
const BARBI = "00000000-0000-0000-0000-00000000000b";
const YANI = "00000000-0000-0000-0000-00000000000c";

test("cualquiera carga un resumen nuevo y edita el suyo, no el de otros", async () => {
  const db = new PGlite();
  await db.exec(`create role authenticated; create role anon; create schema auth; create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const f of ["0001_init.sql", "0002_horarios_repeticion_asignacion.sql", "0003_avisos.sql", "0004_varios_responsables.sql", "0008_resumenes.sql", "0014_resumenes_todos.sql", "0014_resumenes_todos.sql"]) await db.exec(read(f));
  await db.exec(`grant usage on schema public, auth to authenticated; grant select on public.clients to authenticated; grant execute on all functions in schema public, auth to authenticated;
    insert into auth.users (id, email) values ('${ADMIN}', 'a@x'), ('${BARBI}', 'b@x'), ('${YANI}', 'y@x');`);
  const as = async (u, sql, p = []) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${u}', false);`);
    try { return await db.query(sql, p); } finally { await db.exec("reset role"); }
  };
  const c = (await db.query(`insert into public.clients (name, color) values ('Confort', '#000') returning id`)).rows[0].id;
  const ins = (u, extra = "") => as(u, `insert into public.monthly_summaries (client_id, client_name, month, title, content, created_by${extra ? ", " + extra.split("=")[0] : ""}) values ($1, 'Confort', '2026-11', 'Resumen', 'texto', $2${extra ? ", " + extra.split("=")[1] : ""}) returning id`, [c, u]);

  // Barbi (no es admin ni líder) carga uno nuevo
  const mine = (await ins(BARBI)).rows[0].id;
  // Y lo edita
  assert.equal((await as(BARBI, `update public.monthly_summaries set content = 'otro' where id = $1 returning id`, [mine])).rows.length, 1);
  // Yani no puede editar el de Barbi
  assert.equal((await as(YANI, `update public.monthly_summaries set content = 'x' where id = $1 returning id`, [mine])).rows.length, 0);
  // Nadie se hace pasar por otro ni carga copias de ClickUp o de tareas
  await assert.rejects(as(YANI, `insert into public.monthly_summaries (client_id, month, created_by) values ($1, '2026-11', $2)`, [c, BARBI]));
  await assert.rejects(ins(YANI, "source='clickup'"));
  await assert.rejects(ins(YANI, "clickup_key='task:1'"));
  // Una copia de ClickUp: solo admins y líderes la editan
  const cu = (await db.query(`insert into public.monthly_summaries (client_id, month, source, clickup_key) values ($1, '2026-10', 'clickup', 'doc:1:2') returning id`, [c])).rows[0].id;
  assert.equal((await as(BARBI, `update public.monthly_summaries set content = 'x' where id = $1 returning id`, [cu])).rows.length, 0);
  assert.equal((await as(ADMIN, `update public.monthly_summaries set content = 'x' where id = $1 returning id`, [cu])).rows.length, 1);
  // Borrar sigue siendo de admins
  assert.equal((await as(BARBI, `delete from public.monthly_summaries where id = $1 returning id`, [mine])).rows.length, 0);
});
