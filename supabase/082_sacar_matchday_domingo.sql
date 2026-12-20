-- 082: se apaga el Match Day de los domingos que el SQL 052 les cargo solo a los de la Lomada
-- (domingo a las 16, "partido"). Si alguien armo su propio Match Day con otro dia, hora o nombre, no se toca.
-- Quien lo quiera de vuelta lo prende en Ajustes > Viaje y Match Day.
-- Ejecutar en el SQL Editor de Supabase, despues de 052. Se puede correr mas de una vez.

do $$
begin
  if to_regclass('public.motivacion') is null then
    raise exception 'Falta correr antes el SQL 052_viaje_y_matchday_propios.sql';
  end if;
end $$;

with apagados as (
  update public.motivacion
     set match_activo = false, actualizado_en = now()
   where match_activo and match_dia = 0 and match_hora = 16 and match_nombre = 'partido'
  returning 1
)
select 'Listo: Match Day de los domingos apagado (' || count(*) || ' personas).' as resultado from apagados;
