CREATE OR REPLACE FUNCTION public.gerar_agenda_versiculos(p_data_local date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_versos integer;
  v_dia_indice integer;
  v_prev_minuto integer;
  v_min_inicio integer := 0;
  v_min_agora integer;
  v_meta integer;
  v_folga integer;
  v_offsets integer[] := ARRAY[]::integer[];
  v_minutos integer[];
  v_minuto integer;
  v_slot integer;
  v_idx integer;
  v_agendado timestamptz;
  v_i integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mmibnm_versiculo_agenda'), p_data_local - DATE '2000-01-01');

  IF EXISTS (SELECT 1 FROM public.versiculo_agenda WHERE data_local = p_data_local) THEN
    RETURN 0;
  END IF;

  SELECT count(*) INTO v_total_versos FROM public.versiculo_catalogo;
  IF v_total_versos < 6 THEN
    RAISE EXCEPTION 'Catálogo de versículos vazio/incompleto; não foi criada a agenda.';
  END IF;

  -- Mantém pelo menos uma hora entre o último aviso do dia anterior e o primeiro de hoje.
  SELECT max(
    EXTRACT(HOUR FROM (a.agendado_em AT TIME ZONE 'America/Sao_Paulo'))::integer * 60 +
    EXTRACT(MINUTE FROM (a.agendado_em AT TIME ZONE 'America/Sao_Paulo'))::integer
  )
  INTO v_prev_minuto
  FROM public.versiculo_agenda a
  WHERE a.data_local = p_data_local - 1;

  IF v_prev_minuto IS NOT NULL THEN
    v_min_inicio := greatest(v_min_inicio, v_prev_minuto + 60 - 1440);
  END IF;

  -- Na implantação, não envia notificações atrasadas do começo do dia.
  -- O primeiro horário de hoje fica alguns minutos à frente; amanhã terá os seis.
  IF p_data_local = timezone('America/Sao_Paulo', clock_timestamp())::date THEN
    v_min_agora := EXTRACT(HOUR FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer * 60 +
                   EXTRACT(MINUTE FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer + 2;
    v_min_inicio := greatest(v_min_inicio, v_min_agora);
  END IF;

  IF v_min_inicio > 1439 THEN
    RETURN 0;
  END IF;

  -- Até seis horários aleatórios, com separação mínima de 60 minutos.
  v_meta := least(6, 1 + ((1439 - v_min_inicio) / 60));
  v_folga := 1439 - v_min_inicio - ((v_meta - 1) * 60);

  -- Escolhe deslocamentos aleatórios ordenados. A folga garante a distância mínima.
  FOR v_i IN 1..v_meta LOOP
    v_offsets := array_append(v_offsets, floor(random() * (v_folga + 1))::integer);
  END LOOP;
  SELECT array_agg(x ORDER BY x) INTO v_minutos FROM unnest(v_offsets) AS offsets(x);

  v_dia_indice := p_data_local - DATE '2026-01-01';
  FOR v_slot IN 1..v_meta LOOP
    v_minuto := v_min_inicio + v_minutos[v_slot] + ((v_slot - 1) * 60);
    v_idx := (((v_dia_indice * 6 + v_slot - 1) % v_total_versos) + v_total_versos) % v_total_versos + 1;
    v_agendado := (p_data_local::timestamp + (v_minuto * interval '1 minute')) AT TIME ZONE 'America/Sao_Paulo';

    INSERT INTO public.versiculo_agenda (data_local, slot, agendado_em, versiculo_id)
    VALUES (p_data_local, v_slot, v_agendado, v_idx)
    ON CONFLICT (data_local, slot) DO NOTHING;
  END LOOP;

  RETURN v_meta;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_versiculo_agenda()
RETURNS TABLE (
  event_id uuid,
  claim_token uuid,
  livro_num smallint,
  livro_nome text,
  capitulo smallint,
  numero smallint,
  texto text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT a.event_id
    FROM public.versiculo_agenda a
    WHERE (
      (a.estado = 'pendente' AND a.agendado_em <= now() AND a.tentativas < 3)
      OR
      (a.estado = 'processando' AND a.reservado_em < now() - interval '10 minutes' AND a.tentativas < 3)
    )
    ORDER BY a.agendado_em
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.versiculo_agenda a
    SET estado = 'processando',
        claim_token = gen_random_uuid(),
        reservado_em = now(),
        tentativas = a.tentativas + 1
    FROM due
    WHERE a.event_id = due.event_id
    RETURNING a.event_id, a.claim_token, a.versiculo_id
  )
  SELECT c.event_id, c.claim_token, v.livro_num, v.livro_nome, v.capitulo, v.numero, v.texto
  FROM claimed c
  JOIN public.versiculo_catalogo v ON v.id = c.versiculo_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_versiculo_agenda(
  p_event_id uuid,
  p_claim_token uuid,
  p_success boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.versiculo_agenda a
  SET estado = CASE
        WHEN p_success THEN 'enviado'
        WHEN a.tentativas >= 3 THEN 'falhou'
        ELSE 'pendente'
      END,
      enviado_em = CASE WHEN p_success THEN now() ELSE NULL END,
      reservado_em = NULL,
      claim_token = NULL
  WHERE a.event_id = p_event_id
    AND a.claim_token = p_claim_token
    AND a.estado = 'processando';
END;
$$;

CREATE OR REPLACE FUNCTION public.autorizar_versiculo_cron(p_secret text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(EXISTS (
    SELECT 1
    FROM vault.decrypted_secrets s
    WHERE s.name = 'mmibnm_versiculo_cron_secret'
      AND s.decrypted_secret = p_secret
  ), false);
$$;

CREATE OR REPLACE FUNCTION public.tick_versiculo_agenda()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hoje date := timezone('America/Sao_Paulo', now())::date;
  v_secret text;
BEGIN
  PERFORM public.gerar_agenda_versiculos(v_hoje);
  PERFORM public.gerar_agenda_versiculos(v_hoje + 1);

  SELECT s.decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets s
  WHERE s.name = 'mmibnm_versiculo_cron_secret'
  ORDER BY s.updated_at DESC
  LIMIT 1;
  IF coalesce(v_secret, '') = '' THEN
    RAISE EXCEPTION 'Configure o secret mmibnm_versiculo_cron_secret no Supabase Vault.';
  END IF;

  PERFORM net.http_post(
    url := 'https://whtbzermbyuxicswyvsy.supabase.co/functions/v1/versiculo-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-ibnm-versiculo-secret', v_secret
    ),
    body := jsonb_build_object('origem', 'pg_cron')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gerar_agenda_versiculos(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_versiculo_agenda() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_versiculo_agenda(uuid,uuid,boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.autorizar_versiculo_cron(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tick_versiculo_agenda() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autorizar_versiculo_cron(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_versiculo_agenda() TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_versiculo_agenda(uuid,uuid,boolean) TO service_role;

-- Um único job: gera a agenda de hoje/amanhã e aciona a função push a cada minuto.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT jobid FROM cron.job WHERE jobname = 'mmibnm-versiculo-push' LOOP
    PERFORM cron.unschedule(r.jobid);
  END LOOP;
  PERFORM cron.schedule(
    'mmibnm-versiculo-push',
    '* * * * *',
    'SELECT public.tick_versiculo_agenda();'
  );
END;
$$;
