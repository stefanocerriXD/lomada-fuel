-- 074: las comidas sin foto no se votan (solo las que tienen foto del plato o del postre).
-- Ejecutar en el SQL Editor de Supabase, despues de 073. Se puede correr mas de una vez.

drop policy if exists "puntajes: poner" on public.puntajes_comida;
create policy "puntajes: poner" on public.puntajes_comida for insert to authenticated
  with check (
    usuario_id = auth.uid()
    and exists (
      select 1 from public.comidas c
      where c.id = comida_id and c.usuario_id <> auth.uid() and c.tipo not in ('resumen', 'fiesta')
        and (c.foto_path is not null or c.postre_foto is not null)
    )
  );
drop policy if exists "puntajes: cambiar" on public.puntajes_comida;
create policy "puntajes: cambiar" on public.puntajes_comida for update to authenticated
  using (usuario_id = auth.uid())
  with check (
    usuario_id = auth.uid()
    and exists (
      select 1 from public.comidas c
      where c.id = comida_id and c.usuario_id <> auth.uid() and c.tipo not in ('resumen', 'fiesta')
        and (c.foto_path is not null or c.postre_foto is not null)
    )
  );

select 'Listo: solo se votan las comidas con foto.' as resultado;
