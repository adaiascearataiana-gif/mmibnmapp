/* Service Worker - Ministério de Música IBNM */
const CACHE = 'mmibnm-v183';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './biblia-versos.js',
  './biblia.js',
  './hinos.js',
  './cantor.js',
  './harpa.js',
  './harpa_data.js',
  './academia.js',
  './melhorias.js',
  './culto.js',
  './escala.js',
  './membros.js',
  './cantadas.js',
  './ensaio.js',
  './temp-acervo.js',
  './avisos.js',
  './central.js',
  './telegram.js',
  './cifras.js',
  './vozes.js',
  './cores.js',
  './push.js',
  './tour.js',
  './ajustes.js',
  './extras.js',
  './seguranca.js',
  './sync.js',
  './financeiro.js',
  './inventario.js',
  './papeis.js',
  './rascunho.js',
  './buscaonline.js',
  './pdfmusicas.js',
  './pdfcifras.js',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon-32.png',
  './badge-96.png',
  './notif-icon-192.png'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    /* arquivo por arquivo: um falho na rede não derruba a instalação inteira */
    /* cache:'reload' = pega do servidor, nunca da cópia velha do navegador */
    return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== 'ibnm-fotos'; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // sw.js sempre vai direto à rede: a página usa isso para conferir se há versão nova
  if (/\/sw\.js$/.test(url.pathname)) return;
  // Fotos de perfil do Supabase: guardadas no celular (não baixam de novo a cada abertura).
  if (/supabase\.co$/.test(url.hostname) && url.pathname.indexOf('/storage/v1/object/public/fotos/') >= 0) {
    e.respondWith(caches.open('ibnm-fotos').then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; });
      });
    }));
    return;
  }
  // Supabase (dados) / CDNs externas: sempre a rede.
  if (url.origin !== location.origin) return;

  // Abrir o app: rede primeiro; sem internet, usa a cópia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function (r) {
        const cp = r.clone();
        if (/\/(index\.html)?$/.test(url.pathname)) caches.open(CACHE).then(function (c) { c.put('./index.html', cp); });   /* só a tela do app (não a do Drive) */
        return r;
      }).catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  // Imagens das intros: não mudam, então cache primeiro.
  if (url.pathname.indexOf('/cc-intro/') >= 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return r;
      });
    }));
    return;
  }

  // Partituras da Harpa: não mudam, então cache primeiro.
  if (url.pathname.indexOf('/partituras') >= 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return r;
      });
    }));
    return;
  }

  // Scripts e demais arquivos: a cópia guardada responde na hora (app abre
  // rápido, sem esperar a rede), e por baixo dos panos já busca a versão
  // nova do servidor pra guardar pronta pra próxima vez (atualização em
  // segundo plano). Isso é seguro porque confereVersaoApp() já confere a
  // versão a cada abertura/retorno do app e recarrega sozinho quando sai
  // uma atualização — então não tem risco de ficar "preso" numa cópia velha.
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        const rede = fetch(req, { cache: 'no-cache' }).then(function (r) {
          if (r && r.ok) c.put(req, r.clone());
          return r;
        }).catch(function () { return hit; });
        return hit || rede;
      });
    })
  );
});

/* ===== Notificações na barra do celular (Web Push) =====
   TODA notificação (seja Web Push real, seja um aviso local tipo o
   "versículo do dia") passa por mostraAviso(), que sempre fixa o ícone
   do app (notif-icon-192.png) e o selo da barra de status (badge-96.png)
   — em URL absoluta (a partir da própria origem do app), pra nunca
   depender de interpretação de caminho relativo e nunca ficar sem ícone.
   O "Versículo do momento" não usa imagem grande, para reservar mais
   espaço de texto; o livro e a referência seguem no título. Escala,
   financeiro e avisos do ADM usam só o ícone normal do app. */
function mostraAviso(d) {
  var base = self.registration.scope; // ex.: https://meusite.com/
  var abs = function (nome) { return new URL(nome, base).href; };
  var linkVersiculo = /^versiculo(?::|$)/.test(String(d.link || ''));
  var ehVersiculo = d.tag === 'ibnm-versiculo' || linkVersiculo;
  var opts = {
    body: d.body || '', icon: abs('notif-icon-192.png'), badge: abs('badge-96.png'),
    tag: d.id ? 'ibnm-' + d.id : (d.tag || undefined), renotify: ehVersiculo ? false : true, vibrate: [80, 40, 80],
    data: { link: d.link || '' }
  };
  return self.registration.showNotification(d.title || 'Ministério de Música IBNM', opts);
}
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'MM IBNM', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    // App visível: entrega o versículo individual para a janela do app.
    // Sem janela visível (inclusive app fechado): mostra Web Push no aparelho.
    var visivel = cs.find(function (c) { return c.visibilityState === 'visible'; });
    var ehVersiculo = d.tag === 'ibnm-versiculo' || /^versiculo(?::|$)/.test(String(d.link || ''));
    if (visivel) {
      if (ehVersiculo) visivel.postMessage({ tipo: 'versiculo_push', link: d.link || '', title: d.title || '', body: d.body || '' });
      return;
    }
    return mostraAviso(d);
  }));
});
/* Avisos locais pedidos pela página do app (para fluxos antigos que ainda
   usam postMessage). A agenda do Versículo do momento usa Web Push no servidor. */
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.tipo === 'notificar') { try { mostraAviso(d); } catch (err) {} }
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var link = (e.notification.data && e.notification.data.link) || '';
  var url = './' + (link ? '?n=' + encodeURIComponent(link) : '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { var c = cs[i]; if ('focus' in c) { c.postMessage({ tipo: 'abrir', link: link }); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
