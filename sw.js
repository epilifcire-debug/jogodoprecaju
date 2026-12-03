/* Precaju · O Jogo — service worker v0.13.0 */
const VERSAO='precaju-v0.13.0';
const ARQUIVOS=['./','index.html','corrida.html','ritmo.html','bloco.html','conta.js','conta.css','som.js','audio/lista.json','config.js','manifest.webmanifest','logo.png','garoto.png','corre.png','danca.png','itens.png','pista.jpg','trio.png','isopor.png','galera.png','corda.png','notas.png','alvos.png','palco.jpg','galera-palco.png','orla-lado.jpg','folioes.png','trio-lado.png','estrutura.png','garoto-feliz.png','garoto-triste.png','artista-0.jpg','artista-1.jpg','artista-2.jpg','artista-3.jpg','artista-4.jpg','icons/icon-192.png','icons/icon-512.png','icons/favicon.png','404.html'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSAO).then(c=>c.addAll(ARQUIVOS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('precaju-')&&n!==VERSAO).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 // página: rede primeiro (pega versão nova), cache se estiver offline
 if(r.mode==='navigate'){e.respondWith((async()=>{try{const res=await fetch(r);if(res.ok){const c=res.clone();caches.open(VERSAO).then(x=>x.put(r,c))}return res}catch(_){const nome=u.pathname.endsWith('/')?'index.html':u.pathname.split('/').pop();return (await caches.match(r,{ignoreSearch:true}))||(await caches.match(nome))||(await caches.match('index.html'))}})());return}
 // configuração: sempre da rede quando houver
 if(u.origin===location.origin&&u.pathname.endsWith('config.js')){e.respondWith(fetch(r).then(res=>{const c=res.clone();caches.open(VERSAO).then(x=>x.put(r,c));return res}).catch(()=>caches.match(r)));return}
 // fontes do Google: usa o cache e atualiza por trás
 if(u.hostname.includes('fonts.g')){e.respondWith(caches.open(VERSAO).then(c=>c.match(r).then(m=>{const f=fetch(r).then(res=>{c.put(r,res.clone());return res}).catch(()=>m);return m||f})));return}
 // imagens e arquivos do jogo: cache primeiro
 if(u.origin===location.origin)e.respondWith(caches.match(r).then(m=>m||fetch(r)));
});
