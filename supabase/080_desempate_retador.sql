-- 080: desempate con retador (va con el 078 y el 079).
-- Si todos los platos empatados son de la misma persona, compite tambien el mejor plato de otro (el retador),
-- igual que en la app (src/lib/estrellas.js). El aviso le llega entonces tambien al duenio de los empatados,
-- y el martes no se le recuerda a quien ya eligio al retador.

do $$
begin
  if to_regprocedure('public.destinos_desempate(text, text, date)') is null then
    raise exception 'Falta correr antes el SQL del aviso del desempate (079_aviso_desempate.sql)';
  end if;
end $$;

create or replace function public.destinos_desempate(p_clave text, p_tipo text, p_hoy date default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  hoy date := coalesce(p_hoy, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  domingo date := hoy - extract(isodow from hoy)::integer;
  lunes date := domingo - 6;
  recordar boolean := p_tipo = 'desempate_recordatorio';
begin
  if not exists (select 1 from clave_recordatorio where hash = encode(digest(coalesce(p_clave, ''), 'sha256'), 'hex')) then
    raise exception 'clave_invalida';
  end if;
  if p_tipo not in ('desempate', 'desempate_recordatorio') then raise exception 'tipo_invalido'; end if;
  -- El desempate dura el lunes y el martes.
  if hoy - domingo > 2 then
    return jsonb_build_object('destinos', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'titulo', 'Desempate del plato de la semana',
    'cuerpo', 'Hubo empate en el plato de la semana.',
    'vista', 'resumen',
    'destinos', coalesce((
      with platos as (
        select m.grupo_id, c.id, c.usuario_id, c.creado_en, count(*) as votos, round(avg(pc.estrellas::numeric), 9) as promedio
        from comidas c
        join miembros_grupo m on m.usuario_id = c.usuario_id and m.grupo_id = any(c.grupos)
        join puntajes_comida pc on pc.comida_id = c.id
        where c.fecha between lunes and domingo
          and not c.privada and not c.planeada
          and c.tipo not in ('resumen', 'fiesta')
          and (nullif(c.foto_path, '') is not null or nullif(c.postre_foto, '') is not null)
        group by m.grupo_id, c.id, c.usuario_id, c.creado_en
        having count(*) >= 2
      ),
      empatados as (
        select p.* from platos p
        where p.promedio = (select max(q.promedio) from platos q where q.grupo_id = p.grupo_id)
      ),
      empates as (
        select grupo_id, count(*)::integer as cuantos, max(promedio) as promedio,
               count(distinct usuario_id) as autores, min(usuario_id::text) as autor
        from empatados group by grupo_id having count(*) > 1
      ),
      -- Todos de la misma persona: entra el mejor plato de otro (mas promedio, mas votos, el primero subido).
      retadores as (
        select distinct on (e.grupo_id) p.*
        from empates e
        join platos p on p.grupo_id = e.grupo_id and p.usuario_id::text <> e.autor
        where e.autores = 1
        order by e.grupo_id, p.promedio desc, p.votos desc, p.creado_en
      ),
      finalistas as (
        select d.* from empatados d join empates e on e.grupo_id = d.grupo_id
        union all
        select * from retadores
      ),
      -- Pueden elegir los del grupo con al menos un finalista que no es suyo; el martes, solo los que faltan.
      votantes as (
        select m.usuario_id, e.cuantos, e.promedio
        from empates e
        join miembros_grupo m on m.grupo_id = e.grupo_id
        where exists (select 1 from finalistas f where f.grupo_id = e.grupo_id and f.usuario_id <> m.usuario_id)
          and (not recordar or not exists (
            select 1 from desempate_plato d
            join finalistas f on f.id = d.comida_id and f.grupo_id = e.grupo_id
            where d.usuario_id = m.usuario_id
          ))
      )
      select jsonb_agg(jsonb_build_object(
        'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth,
        'cuerpo', case when recordar
          then U&'Hoy a la noche se cierra y todav\00EDa no elegiste. Toc\00E1 para votar entre los finalistas.'
          else format(U&'Empataron %s platos con %s estrellas. Toc\00E1 para elegir el que m\00E1s te gust\00F3.',
            x.cuantos, replace(to_char(round(x.promedio, 1), 'FM9.0'), '.', ','))
        end
      ))
      from (
        select distinct on (s.endpoint) s.endpoint, s.p256dh, s.auth, v.cuantos, v.promedio
        from suscripciones_push s
        join votantes v on v.usuario_id = s.usuario_id
        order by s.endpoint, v.cuantos desc
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.destinos_desempate(text, text, date) from public;
grant execute on function public.destinos_desempate(text, text, date) to anon;

select 'Listo: si los empatados son todos de uno, compite tambien el mejor plato de otro.' as resultado;
