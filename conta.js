/* Precaju · O Jogo — conta (apelido ou e-mail) e ranking semanal por jogo, via Supabase */
(() => {
  const JOGOS = { corrida: 'Corrida do Circuito', ritmo: 'Ritmo no Trio' };
  const JOGO = document.body.dataset.jogo || 'corrida';
  const C = window.PRECAJU_CONFIG || {};
  const DOM = '@jogadores.jogodoprecaju.efcsys.com';
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let sb = null, user = null, nome = '', pend = null, rkJogo = JOGO;

  document.body.insertAdjacentHTML('beforeend', `
<div class="modal" id="mConta" hidden role="dialog" aria-modal="true" aria-labelledby="tConta"><div class="box">
<button class="x" data-close aria-label="Fechar">×</button>
<h2 id="tConta">Sua conta</h2><p class="sub">Uma conta só para os dois jogos e os rankings da semana.</p>
<div id="vSaida" hidden><p class="rk">Você está como <b id="meNome"></b>.</p><p class="sub" style="margin-top:6px">Seus scores entram automaticamente no ranking.</p><button class="big wide" id="bSair" style="font-size:18px">Sair da conta</button></div>
<div id="vForms">
<div class="tabs" role="tablist"><button role="tab" aria-selected="true" data-tab="in">Entrar</button><button role="tab" aria-selected="false" data-tab="up">Criar conta</button></div>
<form id="fIn" novalidate>
<label class="fld">Usuário ou e-mail<input id="inUser" autocomplete="username" autocapitalize="none" required></label>
<label class="fld">Senha<input id="inPass" type="password" autocomplete="current-password" required></label>
<p class="err" id="inErr" aria-live="polite"></p><button class="big wide" type="submit">Entrar</button>
</form>
<form id="fUp" novalidate hidden>
<label class="fld">Apelido no ranking<input id="upUser" autocomplete="username" autocapitalize="none" maxlength="16" required><small>3 a 16 letras, números ou _ (sem espaço). Aparece para todo mundo.</small></label>
<label class="fld">Senha<input id="upPass" type="password" autocomplete="new-password" minlength="6" required><small>Pelo menos 6 caracteres.</small></label>
<label class="fld">E-mail (opcional)<input id="upMail" type="email" autocomplete="email"><small>Só se quiser entrar também pelo e-mail. Não aparece no ranking.</small></label>
<label class="chk"><input type="checkbox" id="upOk"> Tenho 12 anos ou mais, ou meu responsável autorizou o cadastro.</label>
<p class="err" id="upErr" aria-live="polite"></p><button class="big wide" type="submit">Criar conta</button>
</form></div></div></div>
<div class="modal" id="mRank" hidden role="dialog" aria-modal="true" aria-labelledby="tRank"><div class="box">
<button class="x" data-close aria-label="Fechar">×</button>
<h2 id="tRank">Ranking da semana</h2><p class="sub" id="rkSem">Zera toda segunda-feira.</p>
<div class="rtabs">${Object.entries(JOGOS).map(([k, v]) => `<button data-rk="${k}" aria-pressed="false">${v}</button>`).join('')}</div>
<ol class="list" id="rkList"><li class="empty">Carregando…</li></ol>
<p class="sub" style="margin:12px 0 0">Vale o melhor score de cada jogador na semana.</p>
</div></div>`);

  const on = () => !!sb;
  function set(s) {
    user = s?.user || null; nome = user?.user_metadata?.apelido || '';
    const b = $('bConta'); if (b) { b.textContent = user ? nome : 'Entrar'; b.classList.toggle('on', !!user); }
    if (user && pend) { const p = pend; pend = null; salvar(p); }
  }
  function abrir(id) { $(id).hidden = false; $(id).querySelector('input,button:not(.x)')?.focus(); }
  function fechar(id) { $(id).hidden = true; }
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) fechar(m.id); }));
  addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach(m => fechar(m.id)); });
  function conta() { $('vSaida').hidden = !user; $('vForms').hidden = !!user; if (user) $('meNome').textContent = nome; abrir('mConta'); }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    const up = b.dataset.tab === 'up';
    document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b));
    $('fIn').hidden = up; $('fUp').hidden = !up; (up ? $('upUser') : $('inUser')).focus();
  });
  const busy = (f, v) => { const b = f.querySelector('[type=submit]'); b.disabled = v; b.style.opacity = v ? .6 : 1; };

  $('fIn').onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = $('inErr'); err.textContent = '';
    let u = $('inUser').value.trim(); const p = $('inPass').value;
    if (!u || !p) { err.textContent = 'Preencha usuário (ou e-mail) e senha.'; return; }
    busy(f, 1);
    try {
      if (u.includes('@')) {
        const r = await sb.rpc('apelido_por_email', { p_email: u }); if (r.error) throw r.error;
        if (!r.data) { err.textContent = 'Nenhuma conta com esse e-mail.'; return; } u = r.data;
      }
      const r = await sb.auth.signInWithPassword({ email: u.toLowerCase() + DOM, password: p });
      if (r.error) { err.textContent = 'Usuário ou senha incorretos.'; return; }
      fechar('mConta'); f.reset();
    } catch (x) { err.textContent = 'Sem conexão com o ranking agora. Tente de novo.'; } finally { busy(f, 0); }
  };
  $('fUp').onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = $('upErr'); err.textContent = '';
    const u = $('upUser').value.trim(), p = $('upPass').value, m = $('upMail').value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) { err.textContent = 'Apelido: 3 a 16 letras, números ou _.'; $('upUser').focus(); return; }
    if (p.length < 6) { err.textContent = 'A senha precisa de pelo menos 6 caracteres.'; $('upPass').focus(); return; }
    if (m && !/^\S+@\S+\.\S+$/.test(m)) { err.textContent = 'Esse e-mail não parece válido.'; $('upMail').focus(); return; }
    if (!$('upOk').checked) { err.textContent = 'Confirme a idade ou a autorização do responsável.'; return; }
    busy(f, 1);
    try {
      const l = await sb.rpc('apelido_livre', { p_apelido: u }); if (l.error) throw l.error;
      if (!l.data) { err.textContent = 'Esse apelido já está em uso.'; return; }
      if (m) { const q = await sb.rpc('apelido_por_email', { p_email: m }); if (q.data) { err.textContent = 'Esse e-mail já tem conta. Use a aba Entrar.'; return; } }
      const r = await sb.auth.signUp({ email: u.toLowerCase() + DOM, password: p, options: { data: { apelido: u, email_contato: m || null } } });
      if (r.error) { err.textContent = 'Não deu para criar a conta: ' + r.error.message; return; }
      if (!r.data.session) {
        const s = await sb.auth.signInWithPassword({ email: u.toLowerCase() + DOM, password: p });
        if (s.error) { err.textContent = 'Conta criada, mas o login automático falhou. Tente entrar.'; return; }
      }
      fechar('mConta'); f.reset();
    } catch (x) { err.textContent = 'Sem conexão com o ranking agora. Tente de novo.'; } finally { busy(f, 0); }
  };
  $('bSair').onclick = async () => { await sb.auth.signOut(); fechar('mConta'); };

  async function carregar() {
    document.querySelectorAll('[data-rk]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rk === rkJogo));
    const L = $('rkList'); L.innerHTML = '<li class="empty">Carregando…</li>';
    const r = await sb.rpc('ranking_semanal', { p_limite: 50, p_jogo: rkJogo });
    if (r.error) { L.innerHTML = '<li class="empty">Não deu para carregar o ranking agora.</li>'; return; }
    L.innerHTML = r.data.length
      ? r.data.map(x => `<li class="${x.eu ? 'me' : ''}"><span class="pos">${+x.posicao}º</span><span>${esc(x.apelido)}</span><span class="pts">${(+x.pontos).toLocaleString('pt-BR')} pts</span></li>`).join('')
      : '<li class="empty">Ninguém pontuou ainda esta semana. Seja o primeiro!</li>';
  }
  function ranking(j) {
    if (j) rkJogo = j;
    const d = new Date(), seg = new Date(d); seg.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const dom = new Date(seg); dom.setDate(seg.getDate() + 6);
    const f = x => x.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    $('rkSem').textContent = `Semana de ${f(seg)} a ${f(dom)}. Zera toda segunda-feira.`;
    abrir('mRank'); carregar();
  }
  document.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { rkJogo = b.dataset.rk; carregar(); });

  async function salvar(p) {
    if (!on()) return; const msg = $('eRank'), bs = $('bSalvar');
    if (msg) { msg.hidden = false; msg.textContent = 'Salvando no ranking…'; } if (bs) bs.hidden = true;
    const r = await sb.rpc('registrar_partida', { p_pontos: p.pts, p_metros: p.m, p_venceu: p.w, p_jogo: JOGO });
    if (!msg) return;
    if (r.error) { msg.textContent = /aguarde/.test(r.error.message) ? 'Calma! Espere uns segundos entre as partidas para salvar.' : 'Não deu para salvar no ranking agora.'; return; }
    const x = r.data?.[0];
    msg.innerHTML = x ? `Ranking da semana: você está em <b>${+x.posicao}º</b> (melhor: ${(+x.melhor).toLocaleString('pt-BR')} pts)` : 'Score salvo!';
  }
  function fim(pts, m, w) {
    const msg = $('eRank'), bs = $('bSalvar'); if (msg) msg.hidden = true; if (bs) bs.hidden = true;
    if (!on()) return; const p = { pts, m, w };
    if (user) salvar(p); else if (bs) { pend = null; bs.hidden = false; bs.onclick = () => { pend = p; conta(); }; }
  }
  function init() {
    const bC = $('bConta'), bR = $('bRank');
    if (!C.SUPABASE_URL || !window.supabase) { if (bC) bC.hidden = true; if (bR) bR.hidden = true; return; }
    sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
    sb.auth.getSession().then(({ data }) => set(data.session)); sb.auth.onAuthStateChange((_e, s) => set(s));
    if (bC) bC.onclick = conta; if (bR) bR.onclick = () => ranking();
  }
  window.CONTA = { fim, ranking: j => on() && ranking(j), conta: () => on() && conta() };
  if (document.readyState === 'complete') init(); else addEventListener('load', init);
})();
