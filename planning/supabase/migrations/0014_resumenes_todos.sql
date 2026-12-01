-- Planning Modus Retis · todos pueden cargar resúmenes mensuales
-- Se corre una vez en Supabase → SQL Editor (después de 0008). Se puede volver a correr.
--
-- Admins y líderes: escriben y editan cualquier resumen (como antes).
-- El resto del equipo: carga resúmenes nuevos en la app y edita los que cargó. No toca los de otros
-- ni las copias de ClickUp. Borrar sigue siendo solo de admins.

drop policy if exists summaries_insert on public.monthly_summaries;
drop policy if exists summaries_update on public.monthly_summaries;

create policy summaries_insert on public.monthly_summaries for insert to authenticated
  with check (
    public.is_staff()
    or (public.my_role() is not null and source = 'app' and created_by = auth.uid() and (clickup_key is null or clickup_key like 'doc:%'))
  );
create policy summaries_update on public.monthly_summaries for update to authenticated
  using (public.is_staff() or (source = 'app' and created_by = auth.uid()))
  with check (
    public.is_staff()
    or (public.my_role() is not null and source = 'app' and created_by = auth.uid() and (clickup_key is null or clickup_key like 'doc:%'))
  );
