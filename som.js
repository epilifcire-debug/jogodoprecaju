/* Precaju · O Jogo — som compartilhado: música, torcida, vaia e botão de som.
   Arquivos opcionais em audio/ (listados em audio/lista.json). Sem arquivo, o som é gerado aqui mesmo. */
window.SOM = (() => {
  let AC = null, master = null, musG = null, fxG = null, NB = null;
  let mudo = false; try { mudo = localStorage.getItem('precaju-mudo') === '1'; } catch (e) {}
  const buf = {}; let lista = null; const avisos = [];
  let musFonte = null, musTimer = null, musPasso = 0, musT0 = 0, musBpm = 120, musProg = [0, 7, 9, 5], musRaiz = 57;

  function ctx() {
    if (!AC) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
      AC = new A(); master = AC.createGain(); master.gain.value = mudo ? 0 : 1; master.connect(AC.destination);
      musG = AC.createGain(); musG.gain.value = .5; musG.connect(master);
      fxG = AC.createGain(); fxG.gain.value = .75; fxG.connect(master);
      NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  async function arquivos() {
    if (lista) return lista;
    try { const r = await fetch('audio/lista.json', { cache: 'no-cache' }); lista = r.ok ? await r.json() : {}; } catch (e) { lista = {}; }
    return lista;
  }
  async function carregar(nome) {
    if (nome in buf) return buf[nome];
    buf[nome] = null; const l = await arquivos(); const arq = l[nome]; if (!arq || !ctx()) return null;
    const a = Array.isArray(arq) ? arq : [arq];
    buf[nome] = (await Promise.all(a.map(async f => { try { const r = await fetch('audio/' + f); return await AC.decodeAudioData(await r.arrayBuffer()); } catch (e) { return null; } }))).filter(Boolean);
    if (!buf[nome].length) buf[nome] = null;
    return buf[nome];
  }
  function tocarBuf(b, g, vol = 1, loop = false) {
    const s = AC.createBufferSource(), v = AC.createGain(); s.buffer = b; s.loop = loop; v.gain.value = vol; s.connect(v).connect(g); s.start(); return { s, v };
  }

  /* ---------- sons gerados ---------- */
  const mtof = m => 440 * 2 ** ((m - 69) / 12);
  function ruido(t, dur, tipo, f, q, pico, ataque) {
    const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = NB; s.loop = true; fl.type = tipo; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl).connect(g).connect(fxG); s.start(t, Math.random()); s.stop(t + dur + .05);
  }
  function torcidaSint(forte) {
    const t = AC.currentTime, d = forte ? 2.4 : 1.3;
    ruido(t, d, 'bandpass', 1400, .7, forte ? .9 : .55, .18); ruido(t, d * .9, 'bandpass', 3200, 1.2, forte ? .35 : .2, .12);
    for (let i = 0; i < (forte ? 7 : 3); i++) { // gritos e assobios
      const o = AC.createOscillator(), g = AC.createGain(), st = t + Math.random() * d * .5, f0 = 700 + Math.random() * 900;
      o.type = i % 3 ? 'sine' : 'triangle'; o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f0 * (1.4 + Math.random() * .6), st + .25);
      o.frequency.exponentialRampToValueAtTime(f0 * .9, st + .6);
      g.gain.setValueAtTime(.0001, st); g.gain.exponentialRampToValueAtTime(.05, st + .06); g.gain.exponentialRampToValueAtTime(.0001, st + .6);
      o.connect(g).connect(fxG); o.start(st); o.stop(st + .65);
    }
  }
  function vaiaSint(curta) {
    const t = AC.currentTime, d = curta ? .8 : 1.6;
    ruido(t, d, 'lowpass', 500, .5, curta ? .3 : .5, .15);
    for (let i = 0; i < 6; i++) { // "uuuu" de várias vozes
      const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
      o.type = 'sawtooth'; o.frequency.value = 120 + Math.random() * 70; lfo.frequency.value = 4 + Math.random() * 3; lg.gain.value = 5;
      lfo.connect(lg).connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 420;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(curta ? .03 : .045, t + .2); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(f).connect(g).connect(fxG); o.start(t); lfo.start(t); o.stop(t + d + .05); lfo.stop(t + d + .05);
    }
  }
  // groove de axé gerado (usado quando não há MP3 da música)
  function kick(t) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + .12); g.gain.setValueAtTime(.8, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(musG); o.start(t); o.stop(t + .26); }
  function surdo(t, v) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(70, t + .2); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g).connect(musG); o.start(t); o.stop(t + .36); }
  function hat(t, v, len = .05, f = 7000) { const s = AC.createBufferSource(), h = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; h.type = 'highpass'; h.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(h).connect(g).connect(musG); s.start(t, Math.random()); s.stop(t + len + .01); }
  function bass(t, m, len) { const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 500; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(f).connect(g).connect(musG); o.start(t); o.stop(t + len); }
  function stab(t, m) { [0, 4, 7].forEach(iv => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = mtof(m + iv + 12); g.gain.setValueAtTime(.03, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); o.connect(g).connect(musG); o.start(t); o.stop(t + .15); }); }
  function agendar() {
    const passo = 60 / musBpm / 4;
    while (musT0 + musPasso * passo < AC.currentTime + .15) {
      const t = musT0 + musPasso * passo, i = musPasso % 16, bar = Math.floor(musPasso / 16), ch = musRaiz + musProg[bar % 4];
      if (i % 4 === 0) kick(t); if (i === 4 || i === 12) surdo(t, .55); if (i === 14) surdo(t, .3);
      hat(t, i % 2 ? .05 : .1); if (i === 3 || i === 11) hat(t, .16, .12, 2500);
      if ([0, 3, 6, 10, 12].includes(i)) bass(t, ch - 24, .18); if (bar % 8 > 1 && (i === 2 || i === 6 || i === 10 || i === 14)) stab(t, ch);
      musPasso++;
    }
  }

  /* ---------- API ---------- */
  async function musica(nome, opc = {}) {
    parar(); if (!ctx()) return;
    musBpm = opc.bpm || 120; if (opc.prog) musProg = opc.prog; if (opc.raiz) musRaiz = opc.raiz;
    const b = await carregar('musica-' + nome);
    if (b) { musFonte = tocarBuf(b[0], musG, 1, true); return; }
    musPasso = 0; musT0 = AC.currentTime + .1; musTimer = setInterval(agendar, 25); agendar();
  }
  function tempo(bpm) { // acelera a música gerada (ou o MP3) sem cortar
    if (musTimer && AC) { const proximo = musT0 + musPasso * (60 / musBpm / 4); musBpm = bpm; musT0 = proximo - musPasso * (60 / bpm / 4); }
    else if (musFonte) musFonte.s.playbackRate.value = Math.min(1.25, bpm / 120);
  }
  function parar() {
    if (musTimer) { clearInterval(musTimer); musTimer = null; }
    if (musFonte) { try { musFonte.v.gain.setTargetAtTime(0, AC.currentTime, .15); musFonte.s.stop(AC.currentTime + .6); } catch (e) {} musFonte = null; }
  }
  let ultimo = 0;
  async function fx(nome, sint) {
    if (!ctx() || mudo) return; const agora = AC.currentTime; if (agora - ultimo < .35) return; ultimo = agora;
    const b = await carregar(nome);
    if (b) tocarBuf(b[Math.floor(Math.random() * b.length)], fxG, .9); else sint();
  }
  const torcida = () => fx('torcida', () => torcidaSint(true));
  const uhuu = () => fx('uhuu', () => torcidaSint(false));
  const vaia = () => fx('vaia', () => vaiaSint(false));
  const vaiaCurta = () => fx('vaia-curta', () => vaiaSint(true));
  function setMudo(v) {
    mudo = v; try { localStorage.setItem('precaju-mudo', v ? '1' : '0'); } catch (e) {}
    if (master) master.gain.setTargetAtTime(v ? 0 : 1, AC.currentTime, .05);
    avisos.forEach(f => f(v)); botao();
  }
  function botao() { const b = document.getElementById('bSom'); if (b) { b.textContent = mudo ? 'Som: desligado' : 'Som: ligado'; b.classList.toggle('on', !mudo); b.setAttribute('aria-pressed', String(!mudo)); } }
  function montar() {
    const acct = document.querySelector('.acct'); if (!acct || document.getElementById('bSom')) return;
    const b = document.createElement('button'); b.className = 'chip'; b.id = 'bSom'; b.onclick = () => { ctx(); setMudo(!mudo); };
    acct.appendChild(b); botao();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });
  return { musica, tempo, parar, torcida, uhuu, vaia, vaiaCurta, ctx, get mudo() { return mudo; }, aoMudar: f => avisos.push(f) };
})();
