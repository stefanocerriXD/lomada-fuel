-- 075: el resumen de la semana del chat cambia "Constancia" por "Mejores puntuados":
-- el promedio de estrellas que recibio cada uno en sus platos con foto de la semana.
-- Ejecutar en el SQL Editor de Supabase, despues de 074. Se puede correr mas de una vez.

create or replace function public.armar_resumen_semanal(p_grupo uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ahora timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  fin date := date_trunc('week', ahora)::date - 1;
  inicio date := fin - 6;
  grupo_comidas integer;
  grupo_fotos integer;
  puntuados text;
  proteina text;
  calorias text;
  texto text;
  miles constant text := 'FM999G999';
begin
  if p_grupo is null then return null; end if;
  if extract(isodow from ahora) = 1 and extract(hour from ahora) < 9 then return null; end if;
  if exists (select 1 from mensajes where bot_semana = inicio and grupo_id = p_grupo) then return null; end if;

  create temporary table semana on commit drop as
    with por_dia as (
      select c.usuario_id, c.fecha,
             total_del_dia(pf.modo_total, sum(coalesce(c.calorias, 0)) filter (where c.tipo <> 'resumen'), sum(coalesce(c.calorias, 0)) filter (where c.tipo = 'resumen')) as kcal,
             total_del_dia(pf.modo_total, sum(coalesce(c.proteinas, 0)) filter (where c.tipo <> 'resumen'), sum(coalesce(c.proteinas, 0)) filter (where c.tipo = 'resumen')) as proteinas,
             count(*) filter (where c.tipo <> 'resumen') as comidas,
             count(c.foto_path) as fotos
      from comidas c
      join perfiles pf on pf.id = c.usuario_id
      join miembros_grupo m on m.usuario_id = c.usuario_id and m.grupo_id = p_grupo
      where c.fecha between inicio and fin and not c.privada and p_grupo = any(c.grupos)
      group by c.usuario_id, c.fecha, pf.modo_total
    )
    select p.id, p.nombre,
           sum(d.kcal)::integer as kcal,
           round(sum(d.proteinas))::integer as proteinas,
           sum(d.comidas)::integer as comidas,
           sum(d.fotos)::integer as fotos,
           count(*)::integer as dias
    from por_dia d
    join perfiles p on p.id = d.usuario_id
    group by p.id, p.nombre;

  select sum(comidas), sum(fotos) into grupo_comidas, grupo_fotos from semana;
  if grupo_comidas is null then
    drop table semana;
    return null;
  end if;

  -- Mejores puntuados: promedio de las estrellas recibidas en los platos con foto de la semana.
  select string_agg(format('%s. %s, %s (%s %s)', puesto, nombre, replace(to_char(round(promedio, 1), 'FM9.0'), '.', ','), votos, case when votos = 1 then 'voto' else 'votos' end), E'\n' order by puesto) into puntuados
  from (
    select v.*, p.nombre, row_number() over (order by v.promedio desc, v.votos desc, p.nombre) as puesto
    from (
      select c.usuario_id, count(*)::integer as votos, avg(pc.estrellas) as promedio
      from puntajes_comida pc
      join comidas c on c.id = pc.comida_id
      join miembros_grupo m on m.usuario_id = c.usuario_id and m.grupo_id = p_grupo
      where c.fecha between inicio and fin and not c.privada and p_grupo = any(c.grupos)
        and c.tipo not in ('resumen', 'fiesta')
        and (c.foto_path is not null or c.postre_foto is not null)
      group by c.usuario_id
    ) v
    join perfiles p on p.id = v.usuario_id
  ) s where puesto <= 3;

  select string_agg(format('%s. %s, %s g', puesto, nombre, replace(to_char(proteinas, miles), ',', '.')), E'\n' order by puesto) into proteina
  from (select *, row_number() over (order by proteinas desc, nombre) as puesto from semana) s where puesto <= 3;

  select string_agg(format('%s. %s, %s kcal', puesto, nombre, replace(to_char(kcal, miles), ',', '.')), E'\n' order by puesto) into calorias
  from (select *, row_number() over (order by kcal desc, nombre) as puesto from semana) s where puesto <= 3;

  texto := format(U&'Resumen de la semana (%s al %s)\000AEntre todos: %s comidas y %s fotos\000A\000AMejores puntuados\000A%s\000A\000AProte\00EDna\000A%s\000A\000AM\00E1s comi\00F3\000A%s',
    to_char(inicio, 'DD/MM'), to_char(fin, 'DD/MM'), grupo_comidas, grupo_fotos,
    coalesce(puntuados, U&'Nadie puntu\00F3 platos esta semana'), proteina, calorias);

  insert into mensajes (usuario_id, texto, bot_semana, grupo_id) values (null, texto, inicio, p_grupo)
  on conflict (grupo_id, bot_semana) do nothing;
  drop table semana;
  return texto;
end;
$$;

revoke all on function public.armar_resumen_semanal(uuid) from public, anon, authenticated;

select 'Listo: el resumen de la semana trae los mejores puntuados.' as resultado;
