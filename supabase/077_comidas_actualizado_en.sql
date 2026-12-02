-- 077: comidas.actualizado_en, para que la app baje solo lo que cambio (y no todas las comidas
-- del grupo cada vez que alguien vuelve a la app). Menos egress de la base.
-- Se puede correr mas de una vez.

alter table public.comidas add column if not exists actualizado_en timestamptz not null default now();

create or replace function public.comidas_marcar_actualizada()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists comidas_marcar_actualizada on public.comidas;
create trigger comidas_marcar_actualizada
  before update on public.comidas
  for each row execute function public.comidas_marcar_actualizada();

create index if not exists comidas_actualizado_en_idx on public.comidas (actualizado_en);
create index if not exists comidas_usuario_actualizado_idx on public.comidas (usuario_id, actualizado_en);
