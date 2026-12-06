-- MM IBNM v167 — DIAGNÓSTICO do Versículo do momento (só LEITURA; não altera nada).
-- Rode cada bloco no Supabase → SQL Editor e me mande o resultado se algo parecer estranho.

-- 1) Últimos 7 dias: quantos versículos foram agendados, enviados, falharam ou ficaram pendentes
SELECT data_local,
       count(*) AS agendados,
       count(*) FILTER (WHERE estado = 'enviado')     AS enviados,
       count(*) FILTER (WHERE estado = 'falhou')      AS falharam,
       count(*) FILTER (WHERE estado IN ('pendente','processando')) AS pendentes,
       to_char(min(agendado_em AT TIME ZONE 'America/Sao_Paulo'), 'HH24:MI') AS primeiro,
       to_char(max(agendado_em AT TIME ZONE 'America/Sao_Paulo'), 'HH24:MI') AS ultimo
FROM public.versiculo_agenda
WHERE data_local >= (timezone('America/Sao_Paulo', now())::date - 7)
GROUP BY data_local ORDER BY data_local DESC;

-- 2) Horários de hoje e amanhã
SELECT data_local, slot, to_char(agendado_em AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') AS hora, estado, tentativas
FROM public.versiculo_agenda
WHERE data_local >= timezone('America/Sao_Paulo', now())::date
ORDER BY agendado_em;

-- 3) O agendador (cron) está ligado e rodando?
SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'mmibnm-versiculo-push';
SELECT status, return_message, start_time FROM cron.job_run_details
WHERE jobid IN (SELECT jobid FROM cron.job WHERE jobname = 'mmibnm-versiculo-push')
ORDER BY start_time DESC LIMIT 10;

-- 4) A função de envio respondeu o quê? (200 = ok; 401 = segredo errado; 500 = falta VAPID/config)
SELECT status_code, count(*) AS vezes, max(created) AS ultima
FROM net._http_response WHERE created > now() - interval '1 day'
GROUP BY status_code ORDER BY status_code;

-- 5) Quantos aparelhos recebem versículo? (quem desligou ou nunca ativou não recebe)
SELECT count(*) AS aparelhos_inscritos,
       count(*) FILTER (WHERE coalesce((prefs->>'versiculo')::boolean, true) = false) AS com_versiculo_desligado,
       count(*) FILTER (WHERE updated_at < now() - interval '30 days') AS sem_renovar_ha_30_dias
FROM public.push_subs;
