-- 076: el aviso a todos del dueno puede abrir el resumen del mes (Wrapped) al tocarlo.
-- Ejecutar en el SQL Editor de Supabase, despues de 075. Se puede correr mas de una vez.

create or replace function public.aviso_anuncio(p_titulo text, p_cuerpo text, p_vista text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_titulo text := btrim(coalesce(p_titulo, ''));
  v_cuerpo text := btrim(coalesce(p_cuerpo, ''));
  v_vista text := coalesce(nullif(btrim(coalesce(p_vista, '')), ''), 'resumen');
begin
  if auth.uid() is null or not public.es_dueno() then raise exception 'no_sos_dueno'; end if;
  if char_length(v_titulo) not between 3 and 70 or char_length(v_cuerpo) not between 3 and 200 then raise exception 'texto_invalido'; end if;
  if v_vista not in ('resumen', 'grupo', 'chat', 'imagenes', 'retos', 'ajustes', 'mejoras', 'wrapped') then raise exception 'texto_invalido'; end if;
  if exists (select 1 from anuncios where creado_en > now() - interval '10 minutes') then raise exception 'muy_seguido'; end if;
  insert into anuncios (titulo, cuerpo, vista, enviado_por) values (v_titulo, v_cuerpo, v_vista, auth.uid());
  return jsonb_build_object(
    'titulo', v_titulo,
    'cuerpo', v_cuerpo,
    'vista', v_vista,
    'destinos', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) from suscripciones_push s), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.aviso_anuncio(text, text, text) from public, anon;
grant execute on function public.aviso_anuncio(text, text, text) to authenticated;

select 'Listo: el aviso a todos puede abrir el Wrapped del mes.' as resultado;
