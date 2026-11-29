-- 073: la etapa en el perfil (en definicion, en bulk o manteniendo), chiquita debajo del nombre.
-- Sale del objetivo del plan (perfiles_salud, que es privado): se copia solo la etapa a perfiles, que ve el grupo.
-- Nada mas del cuerpo (peso, altura...) se comparte. Ejecutar en el SQL Editor de Supabase, despues de 072.
-- Se puede correr mas de una vez.

alter table public.perfiles add column if not exists etapa text check (etapa in ('definir', 'mantener', 'bulk'));

-- Cada vez que alguien cambia su objetivo, se actualiza la etapa de su perfil.
create or replace function public.copiar_etapa()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update perfiles set etapa = new.objetivo where id = new.usuario_id and etapa is distinct from new.objetivo;
  return new;
end;
$$;
revoke all on function public.copiar_etapa() from public, anon, authenticated;

drop trigger if exists copiar_etapa on public.perfiles_salud;
create trigger copiar_etapa after insert or update of objetivo on public.perfiles_salud
  for each row execute function public.copiar_etapa();

-- Los que ya tenian objetivo.
update public.perfiles p set etapa = s.objetivo
from public.perfiles_salud s
where s.usuario_id = p.id and p.etapa is distinct from s.objetivo;

select 'Listo: la etapa en el perfil.' as resultado;
