-- 078: desempate del plato de la semana.
-- Si al cerrar la semana dos o mas platos quedan con el mismo promedio de estrellas, el lunes y el martes
-- cada uno elige uno de los finalistas (el suyo no). La app cuenta un voto por persona (el ultimo que eligio).
-- Los votos los ve quien puede ver la comida (como las estrellas).
-- Ejecutar en el SQL Editor de Supabase, despues de 077. Se puede correr mas de una vez.

create table if not exists public.desempate_plato (
  comida_id uuid not null references public.comidas(id) on delete cascade,
  usuario_id uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (comida_id, usuario_id)
);
create index if not exists desempate_plato_usuario on public.desempate_plato (usuario_id);
create index if not exists desempate_plato_creado on public.desempate_plato (creado_en);

alter table public.desempate_plato enable row level security;
revoke all on public.desempate_plato from anon, authenticated;
grant select, insert, update, delete on public.desempate_plato to authenticated;

-- Ver: si ves la comida, ves quien la eligio.
drop policy if exists "desempate: ver" on public.desempate_plato;
create policy "desempate: ver" on public.desempate_plato for select to authenticated
  using (exists (select 1 from public.comidas c where c.id = comida_id));

-- Elegir: solo a tu nombre, una comida de otro que ves y que se puede votar (con foto, no resumen ni fiesta).
drop policy if exists "desempate: elegir" on public.desempate_plato;
create policy "desempate: elegir" on public.desempate_plato for insert to authenticated
  with check (
    usuario_id = auth.uid()
    and exists (
      select 1 from public.comidas c
      where c.id = comida_id and c.usuario_id <> auth.uid() and c.tipo not in ('resumen', 'fiesta')
        and (c.foto_path is not null or c.postre_foto is not null)
    )
  );
drop policy if exists "desempate: cambiar" on public.desempate_plato;
create policy "desempate: cambiar" on public.desempate_plato for update to authenticated
  using (usuario_id = auth.uid())
  with check (
    usuario_id = auth.uid()
    and exists (select 1 from public.comidas c where c.id = comida_id and c.usuario_id <> auth.uid() and c.tipo not in ('resumen', 'fiesta'))
  );
drop policy if exists "desempate: sacar" on public.desempate_plato;
create policy "desempate: sacar" on public.desempate_plato for delete to authenticated
  using (usuario_id = auth.uid());

select 'Listo: desempate del plato de la semana.' as resultado;
