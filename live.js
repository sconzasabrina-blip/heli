/* Formato "en vivo": el juego arriba (estirado a 1:1) y los comentarios abajo, o el juego a pantalla completa con los
   comentarios encima. Los comentarios reaccionan a lo que pasa; algunos los escribe Claude mirando la imagen y algunos
   son órdenes que el juego cumple. Lo que escribís vos va al chat y a Claude, y su respuesta aparece en el chat. */
(() => {
  const $ = id => document.getElementById(id), html = document.documentElement;
  html.classList.add('live');
  const rnd = (a, b) => a + Math.random() * (b - a), pickA = A => A[Math.floor(Math.random() * A.length)];

  // ---------- estilos
  const css = document.createElement('style');
  css.textContent = `
  html.live, html.live body { height: 100%; overflow: hidden; background: #000; }
  html.live body { display: block; }
  html.live #bar, html.live #cmdBox, html.live #bFull { display: none !important; }
  #live { position: fixed; top: 0; left: 50%; transform: translateX(-50%); width: var(--cw, 100vw); height: var(--vh, 100dvh); background: #000; overflow: hidden;
          display: flex; flex-direction: column; font: 14px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #fff; -webkit-tap-highlight-color: transparent; }
  #live #wrap { position: relative; flex: 0 0 auto; width: 100%; height: var(--sh); max-height: 100%; overflow: hidden; display: block; background: #000; }
  #live #stage { position: absolute; left: 50%; top: 0; transform: translateX(-50%); width: var(--sw) !important; height: var(--sh) !important; aspect-ratio: auto; max-height: none !important; }
  #live #stage canvas { width: 100% !important; height: 100% !important; }
  #live #hud { top: 58px; left: 10px; right: auto; font-size: 10.5px; opacity: .85; }
  #live #msg { bottom: 10px; font-size: 12.5px; max-width: 92%; }
  html.live #cover p.long { display: none; } html.live #cover p.short { display: block !important; font-size: 13.5px; }
  html.live #cover { position: absolute; inset: 0; z-index: 50; overflow-y: auto; justify-content: center; padding: 20px 16px calc(20px + env(safe-area-inset-bottom)); gap: 12px; background: rgba(8,10,13,.94); }
  html.live #go { font-size: 18px; padding: 12px 34px; border-radius: 24px; background: #fe2c55; border-color: #fe2c55; } html.live #cover h1 { font-size: 21px; }
  #ltop { position: absolute; left: 0; right: 0; top: 0; z-index: 20; display: flex; align-items: center; gap: 8px; padding: calc(8px + env(safe-area-inset-top)) 8px 8px; pointer-events: none;
          background: linear-gradient(rgba(0,0,0,.35), rgba(0,0,0,0)); }
  #ltop > * { pointer-events: auto; }
  .lhost { display: flex; align-items: center; gap: 7px; background: rgba(0,0,0,.32); border-radius: 22px; padding: 3px 4px 3px 3px; min-width: 0; }
  .lhost .av { width: 34px; height: 34px; font-size: 17px; }
  .lhost .nm { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
  .lhost .nm b { font-size: 13px; max-width: 34vw; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lhost .nm span { font-size: 11px; color: rgba(255,255,255,.78); }
  .lfol { border: 0; border-radius: 16px; background: #fe2c55; color: #fff; font-weight: 700; font-size: 12px; padding: 6px 9px; cursor: pointer; white-space: nowrap; }
  .lfol.on { background: rgba(255,255,255,.18); }
  .lsp { flex: 1; }
  .lviews { display: flex; align-items: center; }
  .lviews .av { width: 28px; height: 28px; font-size: 12px; margin-left: -7px; border: 1.5px solid rgba(0,0,0,.4); }
  .lcount { background: rgba(0,0,0,.32); border-radius: 14px; padding: 5px 9px; font-size: 12.5px; font-weight: 600; }
  .licon { border: 0; background: rgba(0,0,0,.32); color: #fff; width: 32px; height: 32px; border-radius: 50%; font-size: 16px; padding: 0; display: grid; place-items: center; cursor: pointer; }
  .av { flex: 0 0 auto; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: 13px; color: #fff; text-shadow: none; overflow: hidden; }
  #lchat { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 8px 10px 4px; display: flex; flex-direction: column; gap: 9px; scrollbar-width: none;
           -webkit-mask-image: linear-gradient(transparent 0, #000 34px); mask-image: linear-gradient(transparent 0, #000 34px); }
  #lchat::-webkit-scrollbar { display: none; }
  #lchat .sp { flex: 1 0 auto; }
  .lc { display: flex; gap: 8px; align-items: flex-start; animation: lin .22s ease-out; max-width: 100%; }
  .lc .tx { min-width: 0; font-size: 14px; line-height: 1.28; overflow-wrap: anywhere; }
  .lc .u { display: block; color: rgba(255,255,255,.62); font-size: 12.5px; font-weight: 600; margin-bottom: 1px; }
  .lc .u i { font-style: normal; font-size: 10px; font-weight: 700; background: #fe2c55; color: #fff; border-radius: 3px; padding: 0 4px; margin-left: 5px; vertical-align: 1px; }
  .lc.host .u i { background: #d97757; }
  .lc.me .u { color: #8fd3ff; }
  .lc.sys .tx { color: rgba(255,255,255,.72); font-size: 12.5px; }
  .lj { display: flex; gap: 7px; align-items: center; font-size: 13px; color: rgba(255,255,255,.75); animation: lin .22s ease-out; }
  .lj .av { width: 22px; height: 22px; font-size: 10px; }
  .lj b { color: rgba(255,255,255,.62); font-weight: 600; }
  .lg { display: inline-flex; align-self: flex-start; gap: 8px; align-items: center; padding: 4px 12px 4px 4px; border-radius: 20px; background: linear-gradient(90deg, rgba(254,44,85,.55), rgba(254,44,85,.08)); font-size: 13px; animation: lin .22s ease-out; }
  .lg .av { width: 26px; height: 26px; }
  .lg big { font-size: 20px; line-height: 1; }
  @keyframes lin { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  #lbar { flex: 0 0 auto; display: flex; gap: 8px; align-items: center; padding: 7px 10px calc(8px + env(safe-area-inset-bottom)); }
  #lbar #cmdIn { flex: 1; min-width: 0; font: inherit; font-size: 16px; color: #fff; background: rgba(255,255,255,.14); border: 0; border-radius: 22px; padding: 10px 15px; outline: none; }
  #lbar #cmdIn::placeholder { color: rgba(255,255,255,.6); }
  #lMic.lmicOn { background: #fe2c55 !important; animation: lmicP 1s ease-in-out infinite; }
  @keyframes lmicP { 50% { box-shadow: 0 0 0 8px rgba(254,44,85,.25); } }
  #lbar .licon { width: 40px; height: 40px; font-size: 20px; background: rgba(255,255,255,.12); flex: 0 0 auto; }
  #lhearts { position: absolute; right: 6px; bottom: 60px; width: 60px; height: 260px; pointer-events: none; z-index: 15; }
  #lhearts span { position: absolute; bottom: 0; left: 18px; font-size: 24px; animation: lh 2.4s ease-out forwards; }
  @keyframes lh { 0% { opacity: 0; transform: translate(0,0) scale(.4); } 12% { opacity: 1; transform: translate(0,-20px) scale(1); }
                  100% { opacity: 0; transform: translate(var(--dx), -240px) scale(.8); } }
  /* con el teclado abierto: el video queda igual; la barra para escribir queda justo arriba del teclado */
  /* escribiendo: el campo va justo debajo del video (arriba del teclado), así el navegador no tiene que correr la página y el video no se mueve */
  #lfake { flex: 1; min-width: 0; font-size: 16px; color: rgba(255,255,255,.6); background: rgba(255,255,255,.14); border-radius: 22px; padding: 10px 15px; cursor: text; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  html.lfull #lfake { background: rgba(0,0,0,.35); }
  #ltype { position: absolute; left: 0; right: 0; top: var(--ty); z-index: 45; display: none; gap: 8px; align-items: center; padding: 7px 10px; background: rgba(0,0,0,.72); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  html.ltyping #ltype { display: flex; }
  #ltype.anim { transition: transform .28s cubic-bezier(.2, 0, 0, 1); }   /* misma curva que usa el teclado de Android al subir */
  #ltype.down { transform: translateY(var(--dy, 0px)); }
  html.ltyping #lbar, html.ltyping #lhearts { visibility: hidden; }
  #ltype #cmdIn { flex: 1; min-width: 0; font: inherit; font-size: 16px; color: #fff; background: rgba(255,255,255,.16); border: 0; border-radius: 22px; padding: 10px 15px; outline: none; }
  #ltype #cmdIn::placeholder { color: rgba(255,255,255,.6); }
  #ltype .licon { width: 40px; height: 40px; font-size: 18px; background: #fe2c55; flex: 0 0 auto; }
  #lmenu { position: absolute; left: 0; right: 0; bottom: 0; z-index: 40; background: #1b1b1f; border-radius: 16px 16px 0 0; padding: 8px 12px calc(14px + env(safe-area-inset-bottom)); display: none; flex-direction: column; gap: 2px;
           box-shadow: 0 -10px 30px rgba(0,0,0,.5); }
  #lmenu.on { display: flex; }
  #lmenu .grab { width: 38px; height: 4px; border-radius: 2px; background: #444; align-self: center; margin: 2px 0 8px; }
  #lmenu button { text-align: left; background: none; border: 0; border-radius: 10px; color: #fff; font-size: 15.5px; padding: 12px 10px; }
  #lmenu button:active { background: #2a2a30; }
  #lmenu small { color: #9a9aa3; font-size: 12px; padding: 4px 10px 0; }
  /* pantalla completa: el juego ocupa todo y los comentarios van encima, abajo a la izquierda */
  html.lfull #live #wrap { position: absolute; inset: 0; height: 100%; }
  html.lfull #lchat { position: absolute; left: 0; right: 22%; bottom: var(--bh, 60px); height: min(38%, 330px); z-index: 10;
                      -webkit-mask-image: linear-gradient(transparent 0, #000 70px); mask-image: linear-gradient(transparent 0, #000 70px); }
  html.lfull #lchat { pointer-events: none; }   /* los comentarios no tapan los toques: tocar el video ahí también dispara */
  html.lfull .lc .tx, html.lfull .lj { text-shadow: 0 1px 2px rgba(0,0,0,.8); }
  html.lfull .lc { background: rgba(0,0,0,.18); border-radius: 14px; padding: 3px 9px 4px 3px; align-self: flex-start; }
  html.lfull #lbar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 12; }
  html.lfull #lbar #cmdIn { background: rgba(0,0,0,.35); }
  html.lfull #lbar .licon { background: rgba(0,0,0,.35); }
  html.lfull #live #msg { bottom: auto; top: 96px; }
  html.lfull #live #hud { left: calc((var(--sw) - var(--cw)) / 2 + 10px); }       /* el video completo se recorta a los costados: el texto va donde se ve */
  `;
  document.head.appendChild(css);

  // ---------- armado
  const L = document.createElement('div'); L.id = 'live';
  const wrap = $('wrap'); wrap.parentNode.insertBefore(L, wrap); L.appendChild(wrap);
  // la portada (con Empezar) va sobre toda la pantalla, no solo sobre el video, así el botón nunca queda tapado ni cortado
  const cover = $('cover'); L.appendChild(cover);
  const go = $('go');
  go.addEventListener('pointerup', () => setTimeout(() => { if (cover.style.display !== 'none' && !go.disabled && go.onclick) go.onclick(); }, 450));   // por si el toque no llega como clic
  const top = document.createElement('div'); top.id = 'ltop';
  top.innerHTML = `<div class="lhost"><span class="av" style="background:linear-gradient(135deg,#d97757,#7a2e1b)">🚁</span><div class="nm"><b>Helicóptero en vivo</b><span id="lLikes">0 Me gusta</span></div><button class="lfol" id="lFol">+ Seguir</button></div>
    <div class="lsp"></div><div class="lviews" id="lViews"></div><div class="lcount" id="lCount">0</div><button class="licon" id="lMode" title="Pantalla completa / video arriba">⤢</button>`;
  L.appendChild(top);
  const chat = document.createElement('div'); chat.id = 'lchat'; chat.innerHTML = '<div class="sp"></div>'; L.appendChild(chat);
  const hearts = document.createElement('div'); hearts.id = 'lhearts'; L.appendChild(hearts);
  const bar = document.createElement('form'); bar.id = 'lbar'; bar.setAttribute('onsubmit', 'return false'); L.appendChild(bar);
  const inp = $('cmdIn'); inp.placeholder = 'Escribe algo...';
  const fake = document.createElement('div'); fake.id = 'lfake'; fake.textContent = 'Escribe algo...'; bar.appendChild(fake);
  const typeBox = document.createElement('form'); typeBox.id = 'ltype'; typeBox.setAttribute('onsubmit', 'return false'); typeBox.appendChild(inp); L.appendChild(typeBox);
  const bSend = document.createElement('button'); bSend.type = 'button'; bSend.className = 'licon'; bSend.textContent = '➤'; bSend.title = 'Enviar'; typeBox.appendChild(bSend);
  // tocar "Escribe algo..." abre el campo de arriba (debajo del video) y le da el foco en el mismo toque, para que salga el teclado
  let saved = '', kbSeen = false;   // lo que escribiste si cerraste el teclado sin mandar (vuelve al tocar de nuevo)
  // el campo aparece abajo, justo donde tocaste, y sube junto con el teclado hasta quedar apoyado arriba de él; al cerrarse desaparece
  let hideT = 0;
  function showField() {
    clearTimeout(hideT);
    const dy = Math.max(0, Math.round(bar.getBoundingClientRect().top - parseFloat(getComputedStyle(L).getPropertyValue('--ty'))));
    typeBox.style.setProperty('--dy', dy + 'px'); typeBox.classList.remove('anim'); typeBox.classList.add('down');
    html.classList.add('ltyping'); void typeBox.offsetHeight;
    typeBox.classList.add('anim'); typeBox.classList.remove('down');
  }
  function hideField() {
    if (!html.classList.contains('ltyping')) return;
    clearTimeout(hideT); html.classList.remove('ltyping'); typeBox.classList.remove('anim', 'down');   // al cerrar el teclado el campo desaparece en el acto (no baja)
  }
  // la cámara lenta empieza al tocar la barra (no cuando se suelta el dedo ni cuando aparece el teclado)
  fake.addEventListener('pointerdown', () => { if (window.Cmd && Cmd.hold) { Cmd.hold(); setTimeout(() => { if (window.Cmd && Cmd.release) Cmd.release(); }, 900); } });
  fake.addEventListener('click', () => { if (!inp.value && saved) inp.value = saved; saved = ''; kbSeen = false; showField(); inp.focus({ preventScroll: true }); if (window.Cmd && Cmd.hold) Cmd.hold(); });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) hideField(); fake.textContent = inp.value || saved || 'Escribe algo...'; }, 0));
  // si bajás el teclado sin mandar: se cancela el modo escribir, desaparece el campo y el video vuelve a la velocidad normal
  function cancelTyping() {
    if (inp.value) saved = inp.value; inp.value = '';
    hideField(); fake.textContent = saved || 'Escribe algo...';
    inp.blur(); if (window.Cmd && Cmd.release) setTimeout(() => Cmd.release(), 60);
  }
  bSend.addEventListener('pointerdown', e => e.preventDefault());   // que el botón no le saque el foco al campo antes de mandar
  bSend.addEventListener('click', () => send());
  const mk = (t, id, title) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'licon'; b.id = id; b.textContent = t; b.title = title; bar.appendChild(b); return b; };
  const bMic = mk('🎤', 'lMic', 'Hablar'), bRose = mk('🌹', 'lRose', 'Mandar una rosa'), bGift = mk('🎁', 'lGift', 'Regalo'), bMore = mk('⋯', 'lMore', 'Opciones');
  const menu = document.createElement('div'); menu.id = 'lmenu'; L.appendChild(menu);

  // ---------- tamaños: video arriba (1:1, estirado) o pantalla completa (comentarios encima)
  let full = false, baseH = 0, vkH = 0;
  const coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  // Chrome en Android: el teclado se dibuja ENCIMA de la página (no la achica ni la corre) y avisa su alto exacto
  try { if (navigator.virtualKeyboard) { navigator.virtualKeyboard.overlaysContent = true; navigator.virtualKeyboard.addEventListener('geometrychange', e => { const h = Math.round(e.target.boundingRect.height || 0); if (vkH > 80 && h < 40 && kbFocus()) setTimeout(cancelTyping, 0); vkH = h; layout(); }); } } catch (e) { }
  const kbFocus = () => document.activeElement === inp;
  full = true;   // siempre pantalla completa con el video entero
  function layout() {
    const vv = window.visualViewport, vh = Math.round(vv ? vv.height : innerHeight), vw = innerWidth;
    if (!kbFocus() || !baseH) baseH = vh;                       // alto de la pantalla SIN teclado: el video se calcula con este y no se mueve al abrir el teclado
    const kb = baseH - vh > 80; html.classList.toggle('lkb', kb);
    if (kbFocus()) { if (kb) kbSeen = true; else if (kbSeen) { kbSeen = false; setTimeout(cancelTyping, 0); } } else kbSeen = false;   // el teclado estaba abierto y se cerró
    const narrow = vw <= 820 || vw < vh;
    const cw = (window.VH || 0) > (window.VW || 1) ? Math.min(vw, Math.round(baseH * window.VW / window.VH)) : full && !narrow ? vw : narrow ? vw : Math.min(vw, Math.max(420, Math.round(baseH * .62)));   // video vertical: columna con su forma
    L.style.setProperty('--vh', baseH + 'px');   // el alto SIN teclado: el teclado se pone encima y nada (video, comentarios) cambia de lugar L.style.setProperty('--cw', cw + 'px');
    L.style.top = (vv && kbFocus() ? Math.round(vv.offsetTop) : 0) + 'px';
    const bh = bar.offsetHeight || 58; L.style.setProperty('--bh', bh + 'px');
    let sw, sh;
    if (full) { sh = baseH; sw = cw; }      // pantalla completa: el video ENTERO estirado a toda la pantalla
    else { sw = cw; sh = Math.max(140, Math.min(cw, baseH - bh - 120)); }                                     // el cuadro entero estirado a 1:1; el teclado NO lo cambia
    L.style.setProperty('--sw', sw + 'px'); L.style.setProperty('--sh', sh + 'px');
    // el campo para escribir va justo arriba del teclado: con la medida exacta si el teléfono la da, y si no, con el alto típico de un teclado
    const kbH = kb ? baseH - vh : vkH > 80 ? vkH : coarse ? Math.round(Math.min(baseH * .5, Math.max(250, (screen.height || baseH) * .368))) : 0;   // medido en tu captura (Android + Gboard): el teclado ocupa el 36,8% del alto de la pantalla
    L.style.setProperty('--ty', Math.max(60, (kb ? vh : baseH - kbH) - 54) + 'px');   // 54 = alto del campo: queda apoyado justo sobre el teclado
    html.classList.toggle('lfull', full);
    $('lMode').textContent = full ? '⤡' : '⤢';
    scrollChat();
  }
  addEventListener('resize', layout);
  if (window.visualViewport) { visualViewport.addEventListener('resize', layout); visualViewport.addEventListener('scroll', layout); }
  for (const ms of [0, 60, 250, 600]) { inp.addEventListener('focus', () => setTimeout(() => { scrollTo(0, 0); layout(); }, ms)); inp.addEventListener('blur', () => setTimeout(layout, ms)); }
  addEventListener('scroll', () => { if (scrollY) scrollTo(0, 0); });
  // por si el navegador no avisa cuando se cierra el teclado: cada medio segundo se vuelve a acomodar todo y se sale del modo escribir
  setInterval(() => {
    if (document.activeElement !== inp && html.classList.contains('ltyping')) { hideField(); fake.textContent = inp.value || saved || 'Escribe algo...'; }
    if (document.activeElement !== inp) { if (scrollY) scrollTo(0, 0); const se = document.scrollingElement; if (se && se.scrollTop) se.scrollTop = 0; if (document.body.scrollTop) document.body.scrollTop = 0; }
    layout();
  }, 500);
  function setFull(v) { full = true; try { localStorage.setItem('live_full', v ? '1' : '0'); } catch (e) { } layout(); }
  $('lMode').style.display = 'none';

  // ---------- gente
  const USERS = ['lucho_fpv', 'meli.gomez', 'el_tano22', 'sofi.vuela', 'nachoo.ok', 'rocio_bs', 'pipe.aviones', 'juanma.x', 'cande.lr', 'tomi_gamer', 'flor.ch', 'maxi_404',
    'agus.vlogs', 'brenda.m', 'facu.r', 'gonza_tw', 'luli.pz', 'santi.ff', 'mica.ok', 'el_ruso_77', 'valen.cba', 'joaco.mdz', 'pau_rosario', 'fede.sim', 'caro.88', 'nico.f16',
    'dami_pilot', 'ailu.tkm', 'leo.radar', 'marti.bsas', 'gaby.r', 'kevin.ok', 'eze_10', 'yani.lp', 'bauti.jet', 'cami.sol', 'emi.tucu', 'lauti.ok', 'ro.lanus', 'aye.mza'];
  const EMO = ['😎', '🦋', '🐱', '🔥', '🌙', '⚽', '🎧', '🐶', '🌸', '👾', '🍕', '✨'];
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  function avatar(name) {
    const s = document.createElement('span'); s.className = 'av'; const h = hash(name);
    if (name === 'Claude') { s.style.background = 'linear-gradient(135deg,#e08a68,#b8532f)'; s.textContent = '✳'; return s; }
    s.style.background = `linear-gradient(135deg, hsl(${h % 360} 55% 52%), hsl(${(h >> 8) % 360} 50% 32%))`;
    s.textContent = h % 3 === 0 ? EMO[h % EMO.length] : name.replace(/[^a-zA-ZñÑ]/g, '').charAt(0).toUpperCase() || '•';
    return s;
  }
  const watching = new Set(); let viewers = 0, likes = 0;
  const fmt = v => v >= 10000 ? (v / 1000).toFixed(0) + 'K' : v >= 1000 ? (v / 1000).toFixed(1).replace('.0', '') + 'K' : String(v);
  function paintTop() {
    $('lCount').textContent = fmt(viewers); $('lLikes').textContent = fmt(likes) + ' Me gusta';
    const v = $('lViews'); if (v.childElementCount !== Math.min(innerWidth < 420 ? 2 : 3, watching.size)) { v.textContent = ''; [...watching].slice(innerWidth < 420 ? -2 : -3).forEach(u => v.appendChild(avatar(u))); }
  }
  $('lFol').onclick = () => { const b = $('lFol'), on = !b.classList.contains('on'); b.classList.toggle('on', on); b.textContent = on ? 'Siguiendo' : '+ Seguir'; };

  // ---------- chat
  let stick = true;
  chat.addEventListener('scroll', () => { stick = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 30; });
  function scrollChat() { if (stick) chat.scrollTop = chat.scrollHeight; }
  function push(el) { chat.appendChild(el); while (chat.childElementCount > 80) chat.children[1].remove(); scrollChat(); }
  function comment(user, text, cls, badge) {
    const d = document.createElement('div'); d.className = 'lc' + (cls ? ' ' + cls : ''); d.appendChild(avatar(user));
    const t = document.createElement('div'); t.className = 'tx'; const u = document.createElement('span'); u.className = 'u'; u.textContent = user;
    if (badge) { const i = document.createElement('i'); i.textContent = badge; u.appendChild(i); }
    t.appendChild(u); t.appendChild(document.createTextNode(text)); d.appendChild(t); push(d); recent.push(user + ': ' + text); if (recent.length > 14) recent.shift();
    if (cls !== 'me' && cls !== 'host' && cls !== 'sys') { watching.add(user); }
  }
  function joined(user) {
    const d = document.createElement('div'); d.className = 'lj'; d.appendChild(avatar(user)); const b = document.createElement('b'); b.textContent = user; d.appendChild(b); d.appendChild(document.createTextNode(' se unió'));
    push(d); watching.add(user); viewers++; paintTop();
  }
  function gift(user, name, icon) {
    const d = document.createElement('div'); d.className = 'lg'; d.appendChild(avatar(user)); const t = document.createElement('span');
    const b = document.createElement('b'); b.textContent = user; t.appendChild(b); t.appendChild(document.createElement('br')); t.appendChild(document.createTextNode('envió ' + name)); d.appendChild(t);
    const g = document.createElement('big'); g.textContent = icon; d.appendChild(g); push(d);
  }
  function heart(k) {
    for (let i = 0; i < (k || 1); i++) setTimeout(() => {
      const s = document.createElement('span'); s.textContent = pickA(['❤️', '💖', '💗', '🧡', '💜']); s.style.setProperty('--dx', rnd(-40, 18) + 'px'); s.style.left = rnd(8, 28) + 'px';
      hearts.appendChild(s); setTimeout(() => s.remove(), 2500); likes++; paintTop();
    }, i * 110);
  }
  const recent = [];

  // ---------- lo que pasa en el juego
  const started = () => { const c = $('cover'); return !c || c.style.display === 'none'; };
  const LOG = [];       // eventos de los últimos segundos (para que los comentarios hablen de eso)
  function log(t) { LOG.push({ t: performance.now(), txt: t }); while (LOG.length > 30) LOG.shift(); }
  // Claude es el único espectador: un troll que se burla de lo que pasa y de vos (en chiste)
  const REACT = {
    jet: ['uh le diste a uno, ni vos lo podés creer', 'suerte de principiante 🙄', 'bueno, hasta un reloj roto acierta dos veces', 'un avión. aplaudan todos 👏 (no)'],
    look: ['mirando el paisaje en vez de jugar 🙄', 'girá todo lo que quieras, igual no le pegás a nada', 'turismo en helicóptero, qué emoción'],
    ship: ['le pegaste a un barco quieto, crack 😂', 'el barco no se movía, no te agrandes', 'hundiste un barco, ahora sos almirante?'],
    car: ['prendiste fuego autos, qué maduro', 'el seguro de esos autos te odia', 'autos estacionados, el enemigo más peligroso'],
    ground: ['explotar la ciudad: original, nunca visto 🥱', 'tanta explosión para tapar que no sabés jugar', 'boom. ok. y?'],
    water: ['le tiraste al río. el río 1, vos 0', 'splash. patético 💦', 'al agua, como tu dignidad'],
    cloud: ['le tirás a las nubes?? jajaja', 'la nube sigue ahí eh', 'matando nubes, el héroe que nadie pidió'],
    air: ['le erraste a TODO 😂', 'al aire, como tus ideas', 'eso fue un disparo o un estornudo?'],
    pantalla: ['rompiste la pantalla, felicitaciones genio', 'la pantalla no te hizo nada', 'ahora quién mira la tele? vos no'],
    hueco: ['abriste un agujero, como en tu estrategia 🕳️', 'se cae todo, igual que este live'],
    camino: ['ese camino? ok… valiente', 'yo hubiera ido por el otro, pero bueno, vos sabrás', 'por ahí? 💀'],
    cruce: ['dale, elegí, no tengo todo el día', 'cuánto tarda en decidir este 😴', 'izquierda o derecha, no es física cuántica'],
    idle: ['y? vas a escribir algo o miramos el paisaje?', 'me estoy durmiendo 😴', 'qué live aburrido, 1 espectador y soy yo', 'escribí algo, aunque sea mal', 'hola? hay alguien manejando esto?'],
    burst: ['cuántos cohetes más? compensás algo? 😂', 'spam de cohetes, qué creativo', 'apretás el botón como si te pagaran'],
  };
  const NAME_EV = { jet: 'le dio a un avión', ship: 'le dio a un barco', car: 'prendió fuego un auto', ground: 'explotó en el piso/ciudad', water: 'cayó al agua', cloud: 'atravesó una nube', air: 'explotó en el aire', pantalla: 'le dio a la pantalla gigante', hueco: 'abrió un hueco en la estructura' };
  let lastReact = 0, burst = {};
  function react(kind, p) {
    if (!started()) return;
    const now = performance.now(); burst[kind] = (burst[kind] || 0) + 1;
    if (now - lastReact < 5000 || Math.random() > (p ?? .45)) return; lastReact = now;
    const k = kind; setTimeout(() => { const T = burst[k] > 6 ? REACT.burst : REACT[k]; if (T) say(pickA(T)); burst[k] = 0; }, rnd(250, 1100));
  }
  function event(kind) { if (NAME_EV[kind]) log(NAME_EV[kind]); react(kind); }
  // ganchos (sin tocar el resto): impactos, mensajes del juego y cambios de camino
  if (window.Cars && Cars.hit) { const h = Cars.hit; Cars.hit = function (c, t) { const r = h.apply(this, arguments); if (r !== 'hidden') event(c && c.kind === 'cloud' ? 'cloud' : c && c.kind ? c.kind : c && c.ground ? 'ground' : 'car'); return r; }; }
  const t0 = window.toast;
  window.toast = function (s, ms) {
    t0(s, ms); s = String(s || '');
    if (/Impacto en la pantalla/.test(s)) event('pantalla'); else if (/hueco/.test(s)) event('hueco');
    else if (/^Camino: /.test(s)) { log('el caza tomó el camino ' + s.slice(8)); react('camino', .5); }
    else if (/por dónde querés ir/.test(s)) { log('el juego está pausado en el cruce esperando que el jugador elija camino'); react('cruce', 1); }
  };

  // ---------- lo que escribís vos
  function send() {
    const t = inp.value.trim(); if (!t) return;
    comment('Vos', t, 'me');
    if (window.Cmd) Cmd.run();          // Claude lee la orden ahora (antes de borrar el campo)
    inp.value = ''; inp.blur();
    lastSay = performance.now();
  }
  typeBox.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); send(); } }, true);
  bRose.onclick = () => { gift('Vos', 'Rosa', '🌹'); heart(6); };
  // ---------- control por voz: tocá 🎤, hablá, y cada frase que terminás se manda como orden (tocá de nuevo para dejar de escuchar)
  let dict = null, rec = null, listening = false;
  try { window.claude && claude.use && claude.use('dictation').then(d => { dict = d; if (d) { d.onPartial(({ text }) => partial(text)); d.onFinal(({ text }) => voiceSend(text)); d.onState(({ state }) => setMic(state === 'listening')); } }).catch(() => { }); } catch (e) { }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micToast = t => { if (window.toast) toast(t, 2600); else comment('LIVE', t); };
  let heard = 0, micT = 0;
  function setMic(on) { listening = on; bMic.classList.toggle('lmicOn', on); if (!on) { fake.textContent = 'Escribe algo...'; clearTimeout(micT); } else { heard = 0; clearTimeout(micT); micT = setTimeout(() => { if (listening && !heard) micToast('🎤 No me llega nada del micrófono (' + (dict ? 'dictado de Claude' : 'micrófono del navegador') + ')'); }, 6000); } }
  function partial(t) { heard++; if (t) fake.textContent = '🎤 ' + t; }
  function voiceSend(t) { heard++; t = (t || '').trim(); if (!t) return; inp.value = t; send(); fake.textContent = listening ? '🎤 escuchando…' : 'Escribe algo...'; }
  bMic.onclick = () => {
    if (listening) { if (dict) dict.stop().catch(() => { }); if (rec) { rec.onend = null; rec.stop(); rec = null; } setMic(false); return; }
    if (dict) { dict.start().then(() => { setMic(true); fake.textContent = '🎤 escuchando…'; }).catch(e => { micToast(String(e && (e.code || e.message || e)).includes('not_granted') ? 'No diste permiso al micrófono' : 'No pude usar el micrófono'); }); return; }
    if (!SR) { micToast('Acá no se puede usar el micrófono (probá en Chrome)'); return; }
    try {
      rec = new SR(); rec.lang = 'es-AR'; rec.continuous = true; rec.interimResults = true;
      rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) voiceSend(r[0].transcript); else partial(r[0].transcript); } };
      rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') micToast('El micrófono está bloqueado acá'); else if (e.error === 'no-speech') micToast('🎤 No escuché nada, hablá más cerca'); else if (e.error !== 'aborted') micToast('Error del micrófono: ' + e.error); };
      rec.onend = () => { if (listening && rec) { try { rec.start(); } catch (e) { setMic(false); } } else setMic(false); };     // sigue escuchando hasta que lo apagues
      rec.start(); setMic(true); fake.textContent = '🎤 escuchando…';
    } catch (e) { micToast('No pude usar el micrófono'); setMic(false); }
  };

  bGift.onclick = () => { gift('Vos', pickA(['Corazón', 'Helado', 'Galaxia']), pickA(['💖', '🍦', '🌌'])); heart(10); };

  // ---------- menú
  let claudeOn = true; try { claudeOn = localStorage.getItem('live_claude') !== '0'; } catch (e) { }
  function paintMenu() {
    menu.textContent = ''; const g = document.createElement('div'); g.className = 'grab'; menu.appendChild(g);
    const it = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { fn(); menu.classList.remove('on'); }; menu.appendChild(b); };
    it(($('bPlay').textContent || 'Pausa') === 'Pausa' ? '⏸  Pausa' : '▶  ' + $('bPlay').textContent, () => $('bPlay').click());
    it('📡  Radar: ' + (($('bRadar').getAttribute('aria-pressed') === 'false') ? 'no' : 'sí'), () => $('bRadar').click());
    it('⚙️  Configuración', () => cfgPanel());
    it('📷  Captura 9:16', () => shot());
    it('🖼️  Captura horizontal (16:9)', () => shot('h'));
    it('🌐  Captura 180° (16:9)', () => shot('180'));
    it('↺  Reiniciar partida', () => $('bReset').click());
    it('🔄  Reiniciar app', () => { try { localStorage.removeItem('heli180cfg'); } catch (e) { } try { location.reload(); } catch (e) { location.href = location.href; } });
    it('📱  Pantalla completa del teléfono', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await html.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { } setTimeout(layout, 300); });
  }
  // configuración: sacar el helicóptero y cambiar los grados del zoom (campo de visión)
  function cfgPanel() {
    if (!window.HeliCfg) return; const C = HeliCfg.get();
    const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
    const p = document.createElement('div'); p.style.cssText = 'width:100%;max-width:480px;background:#1b1b1f;color:#fff;border-radius:16px 16px 0 0;padding:18px 20px 26px;font-size:15px;display:flex;flex-direction:column;gap:18px';
    p.innerHTML = '<div style="font-weight:700;font-size:17px">Configuración</div>'
      + '<label style="display:flex;justify-content:space-between;align-items:center">Mostrar helicóptero <input id="cfH" type="checkbox" style="width:22px;height:22px;accent-color:#fe2c55"></label>'
      + '<label style="display:none;justify-content:space-between;align-items:center">Mirar con el dedo (arrastrar) <input id="cfD" type="checkbox" style="width:22px;height:22px;accent-color:#fe2c55"></label>'
      + '<div><div style="display:flex;justify-content:space-between"><span>Zoom (grados de visión)</span><b id="cfV"></b></div>'
      + '<input id="cfF" type="range" min="20" max="120" step="1" style="width:100%;accent-color:#fe2c55;margin-top:10px">'
      + '<div style="display:flex;justify-content:space-between;color:#999;font-size:12px"><span>20° (más cerca)</span><span>120° (más abierto)</span></div>'
      + '<div id="cfN" style="color:#f6b;font-size:12px;min-height:15px;margin-top:4px"></div></div>'
      + '<div style="display:flex;gap:10px"><button id="cfR" style="flex:1;font:inherit;color:#fff;background:#333;border:0;border-radius:20px;padding:10px">Zoom normal</button><button id="cfX" style="flex:1;font:inherit;font-weight:700;color:#fff;background:#fe2c55;border:0;border-radius:20px;padding:10px">Listo</button></div>';
    ov.appendChild(p); document.body.appendChild(ov);
    const h = p.querySelector('#cfH'), f = p.querySelector('#cfF'), v = p.querySelector('#cfV'), n = p.querySelector('#cfN');
    h.checked = C.heli; f.value = C.fov; v.textContent = C.fov + '°';
    h.onchange = () => HeliCfg.setHeli(h.checked);
    const dg = p.querySelector('#cfD'); dg.checked = !!C.drag; dg.onchange = () => HeliCfg.setDrag(dg.checked);
    f.oninput = () => { const want = +f.value, got = HeliCfg.setFov(want); v.textContent = got + '°'; n.textContent = got < want - 1 ? 'Más abierto no se puede mirando para acá: se termina la foto' : ''; };
    p.querySelector('#cfR').onclick = () => { HeliCfg.resetFov(); setTimeout(() => { const c = HeliCfg.get(); f.value = c.fov; v.textContent = c.fov + '°'; n.textContent = ''; }, 450); };
    p.querySelector('#cfX').onclick = () => ov.remove(); ov.onclick = e => { if (e.target === ov) ov.remove(); };
  }
  // captura: junta el 3D, los efectos y el radar en una imagen y la comparte o la baja
  async function shot(kind) {
    try {
      let c; if (kind === '180' && window.Shot180) c = window.Shot180(); else if (kind === 'h' && window.ShotH) c = window.ShotH(); else { c = (() => {
      const a = document.getElementById('cv'), c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d');
      for (const id of ['cv', 'fx']) { const e = document.getElementById(id); if (e) g.drawImage(e, 0, 0, c.width, c.height); }
      // siempre 9:16 (se recorta desde el centro)
      { const W = c.width, H = c.height; let cw = W, ch = H; if (W / H > 9 / 16) cw = Math.round(H * 9 / 16); else ch = Math.round(W * 16 / 9);
        const o = document.createElement('canvas'); o.width = cw; o.height = ch; o.getContext('2d').drawImage(c, Math.round((W - cw) / 2), Math.round((H - ch) / 2), cw, ch, 0, 0, cw, ch); c.width = cw; c.height = ch; g.drawImage(o, 0, 0); }
        return c; })(); }
      const blob = await new Promise(r => c.toBlob(r, 'image/png')), f = new File([blob], 'captura-helicoptero.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      // las descargas están bloqueadas acá: se muestra la imagen para guardarla manteniéndola apretada
      const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px';
      const im = document.createElement('img'); im.src = URL.createObjectURL(blob); im.style.cssText = 'max-width:100%;max-height:78%;border-radius:10px;-webkit-touch-callout:default;user-select:auto';
      const t = document.createElement('div'); t.textContent = 'Mantené apretada la imagen para guardarla'; t.style.cssText = 'color:#ddd;font-size:14px;text-align:center';
      const x = document.createElement('button'); x.textContent = 'Cerrar'; x.style.cssText = 'font:inherit;font-weight:700;color:#fff;background:#fe2c55;border:0;border-radius:20px;padding:10px 28px'; x.onclick = () => ov.remove();
      ov.append(im, t, x); document.body.appendChild(ov);
    } catch (e) { if (window.toast) toast('No pude sacar la captura', 2000); }
  }
  bMore.onclick = e => { e.stopPropagation(); paintMenu(); menu.classList.toggle('on'); };
  document.addEventListener('pointerdown', e => { if (menu.classList.contains('on') && !menu.contains(e.target) && e.target !== bMore) menu.classList.remove('on'); });

  // ---------- público: gente que entra, likes, regalos
  let tStart = 0;
  let lastSay = 0;
  function say(t) { comment('Claude', t); lastSay = performance.now(); }
  function ambient() {
    setTimeout(ambient, rnd(6000, 10000));
    if (!started() || state !== 'play') return;
    if (performance.now() - lastSay > 24000) say(pickA(REACT.idle));
  }
  setTimeout(ambient, 1500);
  let welcomed = false;
  setInterval(() => {
    if (started() && !welcomed) { welcomed = true; tStart = performance.now(); viewers = 0; likes = 0; watching.clear(); lastSay = performance.now(); paintTop();
      comment('LIVE', 'Bienvenido al vivo. Escribí lo que querés que haga el helicóptero (mirar a la derecha, al parque, disparar…): Claude lo lee y lo hace.', 'sys');
      setTimeout(() => { joined('Claude'); setTimeout(() => say(pickA(['llegué. a ver qué desastre hacés hoy', 'otra vez vos? 🙄', 'a ver, sorprendeme (no vas a poder)'])), 1500); }, 800); }
    if (!started()) welcomed = false;
  }, 300);

  // ---------- comentarios de Claude: cada ~12 s mira la imagen y lo que pasó, y escribe lo que diría el público
  let inflight = false, nextAt = 0, backoff = 0, pend = [];
  const objs = n => { try { return (Cmd.objects(n) || []).map(o => o.que + ' en (' + o.x + ',' + o.y + ')').slice(0, 25); } catch (e) { return []; } };
  async function batch() {
    if (inflight || !claudeOn || !window.Cmd || !Cmd.getS) return;
    const S = await Cmd.getS(); if (!S) return;
    inflight = true;
    const n = Math.min(curN, TMAX), cam = window.Ramas ? Ramas.describe(n) : null, now = performance.now();
    const ev = LOG.filter(e => now - e.t < 15000).map(e => `hace ${Math.round((now - e.t) / 1000)} s: ${e.txt}`);
    const typing = document.activeElement === inp || !!inp.value;
    const camOk = cam && !cam.decidiendo && !typing && cam.opciones.length > 1;
    const prompt = `Sos el público de una transmisión EN VIVO (tipo live de una red social de videos cortos) de un juego: un caza vuela sobre una ciudad y tira cohetes. La imagen es lo que se ve AHORA en la transmisión (640x360; las coordenadas que uses van en 1280x720, x hacia la derecha, y hacia abajo). Abajo al centro está nuestro caza.
Estado: ${state === 'pause' ? (cam && cam.decidiendo ? 'pausado en el cruce: el jugador tiene que elegir por dónde ir' : 'en pausa') : 'en juego'}. ${cam ? (cam.en_vivo ? 'El caza llega a un cruce en ' + cam.segundos_al_cruce.toFixed(0) + ' s.' : cam.actual ? 'Camino actual: ' + cam.actual + '.' : '') : ''}
Lo que pasó hace poco: ${ev.length ? ev.join('; ') : 'nada especial todavía'}.
Objetos que se ven ahora: ${JSON.stringify(objs(n))}.
Últimos comentarios del chat (los de "Vos" son del jugador; los de "Claude" son las respuestas del anfitrión): ${JSON.stringify(recent.slice(-12))}.
${camOk ? 'Caminos que todavía se pueden tomar: ' + JSON.stringify(cam.opciones.map(o => ({ camino: o.camino, que_pasa: o.que_pasa }))) + '.' : ''}
Hay poca gente mirando. Escribí los próximos 1 o 2 comentarios del público para los próximos 20 segundos (pocos: no llenes el chat), como en un vivo real de Argentina: cortos (de 1 a 12 palabras), en minúscula casi siempre, castellano rioplatense, con algún emoji a veces, alguno con un error de tipeo, gente distinta. Tienen que estar MUY relacionados con lo que se ve en la imagen y con lo que acaba de pasar (nombrá cosas concretas que se ven: el río, el barco, el otro avión, las nubes, los edificios, la pantalla, el fuego…), contestarle al jugador si escribió algo, preguntar, gastar, hacer hype. No inventes cosas que no pasaron.
A veces (no siempre) uno de esos comentarios es una ORDEN de un espectador que le pide al caza que haga algo ("tirale 5 al barco", "metele uno a la nube grande", "lluvia de cohetes al río", "explosión en forma de corazón al avión"…): esos llevan "orden" y el juego la cumple justo cuando aparece el comentario, así que pedí cosas que se vean o que vayan a aparecer. En "orden.disparos", para un objeto usá SIEMPRE "objetivo" (el juego lo busca en el momento) y x,y como pista de dónde está ahora; x,y solos sirven para lugares (el cielo, un punto de la ciudad).${camOk ? ' Muy de vez en cuando (no más de uno) un espectador puede pedir un camino: poné "camino" con uno de los de la lista.' : ' No pidas caminos.'}
Respondé SOLO con JSON:
{"comentarios":[{"usuario":"nombre de usuario inventado, estilo red social (podés repetir alguno de estos: ${USERS.slice(0, 12).join(', ')})","texto":"…","en":segundos desde ahora (0 a 20, en orden),
 "orden":null o {"disparos":[{"objetivo":"avión"|"río"|"lago"|"nube"|"barco"|"puente"|"edificio"|"ciudad"|"montaña","x":número,"y":número,"cohetes":número,"que":"nombre corto","intervalo":cuadros entre cohetes (4 normal),"segundos":segundos desde que aparece el comentario (opcional),"escala":1,"explosion":{opcional, mismas opciones de siempre: "forma":"corazon"|"estrella"|"circulo"|"espiral"|"flor"|"infinito"|"cruz"|"carita"|"bola"|"texto","texto","colores":[…],"tamano":120}}]${camOk ? ',"camino":"opcional"' : ''}}}]}`;
    try {
      const opts = { modelTier: 'quick', cache: false };
      try { const lim = S.limits ? await S.limits() : null; if (lim && lim.images) opts.images = [await Cmd.frameBlob()]; } catch (e) { }
      const r = await S.json(prompt, opts);
      const C = r && Array.isArray(r.comentarios) ? r.comentarios.slice(0, 2) : [];
      const t = performance.now();
      for (const c of C) {
        if (!c || !c.texto) continue;
        const u = String(c.usuario || pickA(USERS)).replace(/\s+/g, '_').slice(0, 24), tx = String(c.texto).slice(0, 140);
        let o = c.orden && typeof c.orden === 'object' ? c.orden : null;
        if (o && !(camOk && o.camino)) o = { ...o, camino: null };
        if (o && Array.isArray(o.disparos)) o.disparos = o.disparos.slice(0, 6).map(d => d && typeof d === 'object' ? { ...d, segundos: +d.segundos > 0 ? +d.segundos : undefined } : d);
        pend.push({ at: t + Math.max(0, Math.min(20, +c.en || 0)) * 1000 + rnd(0, 600), u, tx, o });
      }
      pend.sort((a, b) => a.at - b.at); backoff = 0;
    } catch (e) {
      if (e && e.code === 'not_granted') { claudeOn = false; }
      backoff = e && e.code === 'rate_limited' ? 60000 : 15000;
    } finally { inflight = false; nextAt = performance.now() + (backoff || 0) + 20000; }
  }
  // salen los comentarios en su momento; si traen orden, se cumple ahí
  setInterval(() => {
    const now = performance.now();
    while (pend.length && pend[0].at <= now) {
      const p = pend.shift();
      if (!started()) continue;
      comment(p.u, p.tx);
      if (p.o && window.Cmd && Cmd.apply && (state === 'play' || state === 'pause')) {
        const camino = p.o.camino && !(document.activeElement === inp || inp.value) ? p.o.camino : null;
        Cmd.apply({ disparos: p.o.disparos || [], camino }).then(k => { if (k) log(p.u + ' pidió algo en el chat y el caza lo hizo (' + k + ' cohetes)'); if (camino) log(p.u + ' pidió el camino ' + camino); }).catch(() => { });
      }
    }
    const playing = state === 'play' || (state === 'pause' && window.Ramas && Ramas.deciding);
    if (false) { if (!nextAt) { nextAt = now + 1500; return; } batch(); }
    if (!started()) { pend = []; nextAt = 0; LOG.length = 0; }
  }, 200);

  // ---------- cámara lenta suave: a 0,1× el video trae una imagen nueva cada 0,4 s; para que no se vea a los saltos,
  // entre una imagen y la siguiente se pasa de una a otra de a poco (solo cuando va lento)
  (() => {
    const cv = $('cv'), B = document.createElement('canvas'); B.width = cv.width; B.height = cv.height;
    B.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none';
    cv.after(B); const g = B.getContext('2d');
    const A = document.createElement('canvas'), Cc = document.createElement('canvas'); A.width = Cc.width = cv.width; A.height = Cc.height = cv.height;
    const ga = A.getContext('2d'), gc = Cc.getContext('2d'); let tNew = 0, have = 0;
    const grab = fade => { if (fade && have) { ga.clearRect(0, 0, A.width, A.height); ga.drawImage(Cc, 0, 0); } else { ga.clearRect(0, 0, A.width, A.height); ga.drawImage(cv, 0, 0); } gc.clearRect(0, 0, Cc.width, Cc.height); gc.drawImage(cv, 0, 0); have = 1; tNew = fade ? performance.now() : 0; };
    if (typeof processFrame === 'function') { const pf = processFrame; window.processFrame = function (n) { const r = pf.apply(this, arguments); if (speed < .6) grab(true); return r; }; }
    if (typeof rerender === 'function') { const rr = rerender; window.rerender = function () { const r = rr.apply(this, arguments); if (speed < .6) grab(false); return r; }; }
    (function loop() {
      requestAnimationFrame(loop);
      const on = speed < .6 && have && (state === 'play' || state === 'pause');
      if (!on) { if (B.style.display !== 'none') B.style.display = 'none'; have = speed < .6 ? have : 0; return; }
      const iv = 1000 / (24 * Math.max(.05, speed)), k = tNew ? Math.min(1, (performance.now() - tNew) / iv) : 1;
      g.globalAlpha = 1; g.drawImage(A, 0, 0); g.globalAlpha = k; g.drawImage(Cc, 0, 0); g.globalAlpha = 1;
      if (B.style.display === 'none') B.style.display = '';
    })();
  })();

  // la respuesta de Claude a tu orden
  window.Live = { on: true, reply: t => say(String(t)), event, comment, joined, gift, heart, setFull, get full() { return full; } };
  layout(); paintTop();
  requestAnimationFrame(layout); setTimeout(layout, 400);
})();
