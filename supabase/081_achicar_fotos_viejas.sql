-- 081: las fotos de mas de 30 dias se recomprimen para que entren en el plan gratis (1 GB).
-- Cada uno achica las suyas desde la app, en la misma ruta (no cambia nada mas).
-- Ademas: aviso al duenio tambien al pasar el 50 por ciento, y el panel muestra cuanto se libero.
-- Ejecutar en el SQL Editor de Supabase, despues de 080. Se puede correr mas de una vez.

do $$
begin
  if to_regprocedure('public.destinos_uso(text,text)') is null or to_regclass('public.dueno_app') is null then
    raise exception 'Falta correr antes los SQL 047 y 048';
  end if;
end $$;

-- 1. Pisar una foto propia con la version achicada (antes solo se podia subir y borrar).
drop policy if exists "fotos: pisar propias" on storage.objects;
create policy "fotos: pisar propias" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2. Las que ya se revisaron (achicadas o que no valia la pena), con el peso de antes y de despues.
create table if not exists public.fotos_achicadas (
  ruta text primary key,
  usuario_id uuid not null,
  antes bigint not null,
  despues bigint not null,
  fecha timestamptz not null default now()
);
alter table public.fotos_achicadas enable row level security;
revoke all on public.fotos_achicadas from anon, authenticated;

-- 3. Tus fotos JPG de mas de 30 dias, pesadas y sin revisar. Las mas viejas primero.
create or replace function public.mis_fotos_para_achicar(p_limite integer default 20)
returns table (ruta text, peso bigint)
language sql
stable
security definer
set search_path = public, storage, pg_temp
as $$
  select o.name, coalesce((o.metadata->>'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id = 'fotos'
    and auth.uid() is not null
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and o.created_at < now() - interval '30 days'
    and o.metadata->>'mimetype' = 'image/jpeg'
    and coalesce((o.metadata->>'size')::bigint, 0) > 150000
    and not exists (select 1 from public.fotos_achicadas a where a.ruta = o.name)
  order by o.created_at
  limit least(greatest(coalesce(p_limite, 20), 1), 50);
$$;
revoke all on function public.mis_fotos_para_achicar(integer) from public, anon;
grant execute on function public.mis_fotos_para_achicar(integer) to authenticated;

create or replace function public.anotar_foto_achicada(p_ruta text, p_antes bigint, p_despues bigint)
returns void
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
begin
  if auth.uid() is null or (storage.foldername(p_ruta))[1] is distinct from auth.uid()::text then
    raise exception 'no_es_tuya';
  end if;
  insert into fotos_achicadas (ruta, usuario_id, antes, despues)
  values (p_ruta, auth.uid(), greatest(coalesce(p_antes, 0), 0), greatest(coalesce(p_despues, 0), 0))
  on conflict (ruta) do nothing;
end;
$$;
revoke all on function public.anotar_foto_achicada(text, bigint, bigint) from public, anon;
grant execute on function public.anotar_foto_achicada(text, bigint, bigint) to authenticated;

-- 4. El uso, con lo que se libero achicando.
create or replace function public.medir_uso()
returns jsonb
language sql
stable
security definer
set search_path = public, storage, pg_temp
as $$
  select jsonb_build_object(
    'fotos_bytes', coalesce((select sum(coalesce((metadata->>'size')::bigint, 0)) from storage.objects), 0),
    'fotos_cantidad', (select count(*) from storage.objects),
    'fotos_bytes_30_dias', coalesce((select sum(coalesce((metadata->>'size')::bigint, 0)) from storage.objects where created_at > now() - interval '30 days'), 0),
    'fotos_limite', 1073741824,
    'base_bytes', pg_database_size(current_database()),
    'base_limite', 524288000,
    'ia_sin_cupo', (select fecha from uso_avisos where clave = 'ia'),
    'achicadas_cantidad', (select count(*) from fotos_achicadas where despues < antes),
    'achicadas_antes', coalesce((select sum(antes) from fotos_achicadas), 0),
    'achicadas_despues', coalesce((select sum(despues) from fotos_achicadas), 0)
  );
$$;
revoke all on function public.medir_uso() from public, anon, authenticated;

-- 5. El aviso al duenio: ahora tambien al 50 por ciento.
create or replace function public.destinos_uso(p_clave text, p_tipo text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  uso jsonb := public.medir_uso();
  titulo text;
  cuerpo text;
  partes text[] := '{}';
  peor integer := 0;
  r record;
  pct integer;
  nivel integer;
  antes integer;
begin
  if not exists (select 1 from clave_recordatorio where hash = encode(digest(coalesce(p_clave, ''), 'sha256'), 'hex')) then
    raise exception 'clave_invalida';
  end if;

  if p_tipo = 'uso' then
    for r in select * from (values
      ('fotos', 'las fotos', (uso->>'fotos_bytes')::numeric, (uso->>'fotos_limite')::numeric),
      ('base', 'la base de datos', (uso->>'base_bytes')::numeric, (uso->>'base_limite')::numeric)
    ) as x(clave, nombre, usado, limite)
    loop
      pct := floor(100 * r.usado / r.limite);
      nivel := case when pct >= 95 then 95 when pct >= 85 then 85 when pct >= 70 then 70 when pct >= 50 then 50 else 0 end;
      select coalesce((select u.nivel from uso_avisos u where u.clave = r.clave), 0) into antes;
      if nivel <> antes then
        insert into uso_avisos (clave, nivel) values (r.clave, nivel)
        on conflict (clave) do update set nivel = excluded.nivel;
      end if;
      if nivel > antes then
        partes := partes || format('%s al %s%% (%s de %s MB)', r.nombre, pct, round(r.usado / 1048576), round(r.limite / 1048576));
        peor := greatest(peor, pct);
      end if;
    end loop;
    if cardinality(partes) = 0 then return null; end if;
    titulo := U&'\26A0\FE0F Lomada Fuel: ' || array_to_string(partes, ' y ') || ' del plan gratis';
    cuerpo := case
      when peor >= 95 then U&'Est\00E1 por llenarse. Hay que reducir ya: entr\00E1 a Ajustes > Panel del due\00F1o.'
      when peor >= 70 then U&'Todav\00EDa hay margen, pero conviene ir reduciendo. Mir\00E1 Ajustes > Panel del due\00F1o.'
      else U&'Es para que sepas c\00F3mo viene. Las fotos de m\00E1s de 30 d\00EDas se achican solas. Mir\00E1 Ajustes > Panel del due\00F1o.' end;
  elsif p_tipo = 'ia_sin_cupo' then
    titulo := U&'\26A0\FE0F La IA gratis lleg\00F3 al l\00EDmite';
    cuerpo := U&'Gemini dej\00F3 de responder por hoy (fotos, capturas y dictado). Vuelve sola; si pasa seguido, lo reducimos.';
  else
    return null;
  end if;

  return jsonb_build_object(
    'titulo', titulo,
    'cuerpo', cuerpo,
    'vista', 'ajustes',
    'destinos', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from suscripciones_push s join dueno_app d on d.usuario_id = s.usuario_id
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.destinos_uso(text, text) from public;
grant execute on function public.destinos_uso(text, text) to anon;

select 'Listo: las fotos de mas de 30 dias se achican solas y el aviso de espacio arranca al 50%.' as resultado;
