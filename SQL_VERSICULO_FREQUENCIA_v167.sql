-- MM IBNM v167 — Versículo do momento: mais frequente e só em horário de vigília.
-- Rode UMA vez no Supabase → SQL Editor. É seguro rodar de novo.
--
-- O que muda:
--  • 8 versículos por dia (antes 6), entre 07:00 e 22:00 (antes 24h, e ~1/3 caía na madrugada).
--  • Horários espalhados: o dia é dividido em 8 blocos de ~112 min e sai 1 versículo aleatório em cada bloco
--    (antes: sorteio livre, podia juntar vários seguidos e deixar horas sem nenhum). Mínimo de 30 min entre dois.
--  • Versículo atrasado mais de 3 h (ex.: o servidor ficou fora) é descartado, em vez de sair fora de hora.
-- Para mudar: c_qtd (quantidade), c_ini e c_fim (janela, em minutos desde 00:00).

CREATE OR REPLACE FUNCTION public.gerar_agenda_versiculos(p_data_local date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  c_qtd constant integer := 8;
  c_ini constant integer := 7 * 60;
  c_fim constant integer := 22 * 60;
  v_total integer;
  v_dia integer;
  v_bloco integer;
  v_min_agora integer := -1;
  v_slot integer;
  v_minuto integer;
  v_idx integer;
  v_agendado timestamptz;
  v_criados integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mmibnm_versiculo_agenda'), p_data_local - DATE '2000-01-01');

  IF EXISTS (SELECT 1 FROM public.versiculo_agenda WHERE data_local = p_data_local) THEN
    RETURN 0;
  END IF;

  SELECT count(*) INTO v_total FROM public.versiculo_catalogo;
  IF v_total < c_qtd THEN
    RAISE EXCEPTION 'Catálogo de versículos vazio/incompleto; não foi criada a agenda.';
  END IF;

  -- Hoje: não cria horários que já passaram.
  IF p_data_local = timezone('America/Sao_Paulo', clock_timestamp())::date THEN
    v_min_agora := EXTRACT(HOUR FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer * 60 +
                   EXTRACT(MINUTE FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer + 2;
  END IF;

  v_bloco := (c_fim - c_ini) / c_qtd;            -- 112 min
  v_dia := p_data_local - DATE '2026-01-01';

  FOR v_slot IN 1..c_qtd LOOP
    -- 1 horário aleatório por bloco, com 15 min de margem nas pontas (mínimo de 30 min entre dois).
    v_minuto := c_ini + (v_slot - 1) * v_bloco + 15 + floor(random() * (v_bloco - 30 + 1))::integer;
    CONTINUE WHEN v_minuto <= v_min_agora;

    v_idx := (((v_dia * c_qtd + v_slot - 1) % v_total) + v_total) % v_total + 1;
    v_agendado := (p_data_local::timestamp + (v_minuto * interval '1 minute')) AT TIME ZONE 'America/Sao_Paulo';

    INSERT INTO public.versiculo_agenda (data_local, slot, agendado_em, versiculo_id)
    VALUES (p_data_local, v_slot, v_agendado, v_idx)
    ON CONFLICT (data_local, slot) DO NOTHING;
    v_criados := v_criados + 1;
  END LOOP;

  RETURN v_criados;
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
  -- Descarta versículos muito atrasados (servidor fora do ar etc.): não sai versículo velho fora de hora.
  UPDATE public.versiculo_agenda a
  SET estado = 'falhou', reservado_em = NULL, claim_token = NULL
  WHERE a.estado IN ('pendente', 'processando')
    AND a.agendado_em < now() - interval '3 hours';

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

REVOKE ALL ON FUNCTION public.gerar_agenda_versiculos(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_versiculo_agenda() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_versiculo_agenda() TO service_role;

-- Refaz a agenda de AMANHÃ (ainda não enviada) com a regra nova. A de hoje segue como está.
DELETE FROM public.versiculo_agenda
WHERE data_local > timezone('America/Sao_Paulo', now())::date
  AND estado = 'pendente';
SELECT public.gerar_agenda_versiculos(timezone('America/Sao_Paulo', now())::date + 1) AS horarios_criados_amanha;
