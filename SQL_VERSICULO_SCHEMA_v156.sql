-- MM IBNM v156 — agenda de seis versículos individuais por dia.
-- Horários aleatórios ao longo das 24h, com pelo menos 60 min entre avisos.
-- Fuso operacional: America/Sao_Paulo.
--
-- A agenda cria um token aleatório diretamente no Supabase Vault; não há
-- segredo gravado no ZIP. VAPID_PUBLIC/VAPID_PRIVATE já devem existir no projeto.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE TABLE IF NOT EXISTS public.versiculo_catalogo (
  id integer PRIMARY KEY,
  livro_num smallint NOT NULL,
  livro_nome text NOT NULL,
  capitulo smallint NOT NULL,
  numero smallint NOT NULL,
  texto text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.versiculo_agenda (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_local date NOT NULL,
  slot smallint NOT NULL,
  agendado_em timestamptz NOT NULL,
  versiculo_id integer NOT NULL REFERENCES public.versiculo_catalogo(id),
  estado text NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente','processando','enviado','falhou')),
  tentativas smallint NOT NULL DEFAULT 0,
  claim_token uuid,
  reservado_em timestamptz,
  enviado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (data_local, slot)
);

CREATE INDEX IF NOT EXISTS versiculo_agenda_pendente_idx
  ON public.versiculo_agenda (agendado_em)
  WHERE estado IN ('pendente','processando');

ALTER TABLE public.versiculo_catalogo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.versiculo_agenda ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.versiculo_catalogo FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.versiculo_agenda FROM PUBLIC, anon, authenticated;

-- Token criptográfico para a chamada interna cron → Edge Function.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'mmibnm_versiculo_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(gen_random_bytes(32), 'hex'),
      'mmibnm_versiculo_cron_secret',
      'Autorização interna do agendador de Versículo do momento',
      NULL
    );
  END IF;
END;
$$;
