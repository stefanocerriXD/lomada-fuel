-- 079: aviso del desempate del plato de la semana (va con el 078).
-- Solo si hubo empate: el lunes a las 12 (hora argentina) le llega a los del grupo que pueden elegir
-- (los que tienen al menos un finalista que no es suyo) y el martes a las 20, a los que todavia no eligieron.
-- Se apaga junto con los podios del lunes (Ajustes > Notificaciones). Las cuentas son las mismas que la app
-- (src/lib/estrellas.js): platos con foto de la semana pasada, con 2 votos o mas, y empate en el mejor promedio.

do $$
begin
  if to_regclass('public.desempate_plato') is null then
    raise exception 'Falta correr antes el SQL del desempate (078_desempate_plato.sql)';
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
        select m.grupo_id, c.id, c.usuario_id, round(avg(pc.estrellas::numeric), 9) as promedio
        from comidas c
        join miembros_grupo m on m.usuario_id = c.usuario_id and m.grupo_id = any(c.grupos)
        join puntajes_comida pc on pc.comida_id = c.id
        where c.fecha between lunes and domingo
          and not c.privada and not c.planeada
          and c.tipo not in ('resumen', 'fiesta')
          and (nullif(c.foto_path, '') is not null or nullif(c.postre_foto, '') is not null)
        group by m.grupo_id, c.id, c.usuario_id
        having count(*) >= 2
      ),
      finalistas as (
        select p.* from platos p
        where p.promedio = (select max(q.promedio) from platos q where q.grupo_id = p.grupo_id)
      ),
      empates as (
        select grupo_id, count(*)::integer as cuantos, max(promedio) as promedio
        from finalistas group by grupo_id having count(*) > 1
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

-- Se apaga con los podios del lunes (categoria 'semana'); el resto queda como en el 060.
create or replace function public.categoria_aviso(p_tipo text)
returns text
language sql
immutable
as $$
  select case
    when p_tipo = 'mensaje' then 'mensajes'
    when p_tipo in ('reaccion', 'reaccion_mensaje') then 'reacciones'
    when p_tipo in ('comida', 'postre') then 'comidas'
    when p_tipo in ('invitacion', 'salida') then 'invitaciones'
    when p_tipo = 'medalla' then 'logros'
    when p_tipo = 'recordatorio' then 'recordatorio'
    when p_tipo in ('caca', 'anuncio_caca') then 'caca'
    when p_tipo in ('registros', 'propios') then 'registros'
    when p_tipo in ('semana', 'desempate', 'desempate_recordatorio') then 'semana'
    when p_tipo = 'informe' then 'informe'
    when p_tipo in ('matchday', 'matchday_previa', 'viaje') then 'lomada'
    when p_tipo in ('mejora', 'mejora_hecha', 'mejora_respuesta') then 'mejoras'
    when p_tipo in ('solicitud_grupo', 'grupo_aceptado') then 'grupos'
    when p_tipo = 'anuncio' then 'anuncios'
    else null
  end;
$$;

-- Lunes 15 UTC = lunes 12 en Argentina. Martes 23 UTC = martes 20.
do $$
declare
  pedido text;
begin
  select command into pedido from cron.job where jobname = 'lomada-recordatorio';
  if pedido is null then raise exception 'falta el recordatorio de las 21'; end if;
  perform cron.schedule('lomada-desempate', '0 15 * * 1', replace(pedido, '{"tipo":"recordatorio"}', '{"tipo":"desempate"}'));
  perform cron.schedule('lomada-desempate-recordatorio', '0 23 * * 2', replace(pedido, '{"tipo":"recordatorio"}', '{"tipo":"desempate_recordatorio"}'));
end $$;

select 'Listo: aviso del desempate programado (lunes 12 y martes 20, solo si hay empate).' as resultado;
