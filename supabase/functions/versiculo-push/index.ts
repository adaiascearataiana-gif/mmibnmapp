import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const vapidPublic = Deno.env.get("VAPID_PUBLIC") ?? "";
const vapidPrivate = Deno.env.get("VAPID_PRIVATE") ?? "";

const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

if (vapidPublic && vapidPrivate) {
  webpush.setVapidDetails("mailto:push@example.com", vapidPublic, vapidPrivate);
}

type AgendaItem = {
  event_id: string;
  claim_token: string;
  livro_num: number;
  livro_nome: string;
  capitulo: number;
  numero: number;
  texto: string;
};

type PushSub = {
  endpoint: string;
  sub: Record<string, unknown>;
  prefs: Record<string, unknown> | null;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function finalizar(event: AgendaItem, success: boolean) {
  const { error } = await db.rpc("finalize_versiculo_agenda", {
    p_event_id: event.event_id,
    p_claim_token: event.claim_token,
    p_success: success,
  });
  if (error) throw error;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!supabaseUrl || !serviceRoleKey || !vapidPublic || !vapidPrivate) {
    return json({ error: "push_not_configured" }, 500);
  }
  const presentedSecret = req.headers.get("x-ibnm-versiculo-secret") ?? "";
  if (!presentedSecret) return json({ error: "unauthorized" }, 401);
  const { data: authorized, error: authError } = await db.rpc("autorizar_versiculo_cron", {
    p_secret: presentedSecret,
  });
  if (authError || authorized !== true) return json({ error: "unauthorized" }, 401);

  // Read subscriptions before claiming a schedule slot. A read failure does not consume the event.
  const { data: subscriptions, error: subsError } = await db
    .from("push_subs")
    .select("endpoint,sub,prefs");
  if (subsError) return json({ error: "subscriptions_unavailable" }, 503);

  const { data: items, error: claimError } = await db.rpc("claim_versiculo_agenda");
  if (claimError) return json({ error: "agenda_unavailable" }, 503);

  let enviados = 0;
  let pendentes = 0;
  for (const event of (items ?? []) as AgendaItem[]) {
    const payload = JSON.stringify({
      // Keep the reference first so it remains visible in Android's compact notification layout.
      title: `📖 ${event.livro_nome} ${event.capitulo}:${event.numero}`,
      // The complete verse stays in the body; tapping opens the full in-app verse card with reference.
      body: event.texto,
      tag: "ibnm-versiculo",
      link: `versiculo:${event.livro_num}:${event.capitulo}:${event.numero}`,
      id: `versiculo-${event.event_id}`,
    });

    const eligible = ((subscriptions ?? []) as PushSub[]).filter((sub) =>
      !!sub.endpoint && !!sub.sub && sub.prefs?.versiculo !== false
    );

    if (!eligible.length) {
      // Do not accumulate old verses for someone who subscribes later.
      try {
        await finalizar(event, true);
      } catch (_) {
        pendentes++;
      }
      continue;
    }

    let successes = 0;
    let transientErrors = 0;
    await Promise.all(eligible.map(async (sub) => {
      try {
        // v167: TTL de 6 h (antes 1 h: celular em repouso/Doze perdia o versículo) e urgência alta para chegar na hora.
        await webpush.sendNotification(sub.sub, payload, {
          TTL: 21600,
          urgency: "high",
        });
        successes++;
      } catch (err) {
        const status = Number((err as { statusCode?: number })?.statusCode ?? 0);
        if (status === 404 || status === 410) {
          try {
            await db.from("push_subs").delete().eq("endpoint", sub.endpoint);
          } catch (_) {
            // An invalid subscription must not block delivery to other devices.
          }
        } else {
          transientErrors++;
        }
      }
    }));

    // A partial delivery completes the slot; total transient failure gets retried by the database.
    const success = successes > 0 || transientErrors === 0;
    try {
      await finalizar(event, success);
      if (success) enviados += successes;
      else pendentes++;
    } catch (_) {
      pendentes++;
    }
  }

  return json({
    horarios_processados: (items ?? []).length,
    notificacoes_entregues: enviados,
    para_tentar_novamente: pendentes,
  });
});
