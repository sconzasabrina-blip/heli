/* Helicóptero 180 en vivo (foto ojo de pez de 180°): la panorámica de la ciudad, el Apache flotando (gira con la cámara), y todo lo de los otros juegos:
   radar, cohetes y misiles con estela, cañón con trazadoras, explosiones, fuego, humo, barcos que se hunden, cámara lenta al
   escribir y Claude que interpreta lo que escribís (incluido "mirar a la derecha", "mirar al parque"…). */
(() => {
  const $ = id => document.getElementById(id);
  window.state = 'idle'; window.speed = 1;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a), D2R = Math.PI / 180;
  const coarse = matchMedia('(pointer:coarse)').matches;
  const cv = $('cv'), fx = $('fx'), ov = $('ov'), go_ = ov.getContext('2d'); let gx = fx.getContext('2d'), capMode = false; const capA = new THREE.Vector3(), capR = new THREE.Vector3(), capU = new THREE.Vector3();
  let renderer;
  {   // probar varias formas de abrir el 3D (algunas PC lo rechazan con suavizado o con la placa de video "lenta")
    const tries = [{ antialias: !coarse }, { antialias: false }, { antialias: false, powerPreference: 'low-power' }, { antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false, depth: true, stencil: false }];
    let why = '';
    for (const o of tries) { try { renderer = new THREE.WebGLRenderer(Object.assign({ canvas: cv, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false }, o)); break; } catch (e) { why = String(e && e.message || e); renderer = null; } }
    if (!renderer) for (const kind of ['webgl2', 'webgl', 'experimental-webgl']) { try { const ctx = cv.getContext(kind, { antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false }); if (ctx) { renderer = new THREE.WebGLRenderer({ canvas: cv, context: ctx, preserveDrawingBuffer: true }); break; } } catch (e) { why = String(e && e.message || e); renderer = null; } }
    if (!renderer) { $('cover').querySelector('p').textContent = 'Este navegador tiene el 3D (WebGL) apagado. En Chrome o Edge: Configuración → Sistema → activá "Usar aceleración de hardware cuando esté disponible" y reiniciá el navegador. Si ya está activada, actualizá el navegador o los drivers de la placa de video. (' + why.slice(0, 80) + ')'; return; }
  }
  const DPR = Math.min(devicePixelRatio || 1, 3); renderer.setPixelRatio(DPR);   // resolución completa de la pantalla
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(80, 1, 1, 30000); camera.rotation.order = 'YXZ';

  // ---------- la foto es de 180° (ojo de pez equidistante, cuadrada de 2048 px, eje inclinado FPD° hacia abajo): solo se ve el frente
  const PW = 2048, PH = 2048, ALT = 380, FPD = 0.3, FCX = 1024, FCY = 1026;     // ajustados para que el horizonte quede derecho al girar
  const FP = FPD * D2R, FK = (PW / 2) / (Math.PI / 2), FSP = Math.sin(FP), FCP = Math.cos(FP);
  const FEU = { value: new THREE.Vector3(FK / PW, FSP, FCP) }, FEC = { value: new THREE.Vector2(FCX / PW, 1 - FCY / PH) };
  const GL_FE = 'uniform vec3 fe;uniform vec2 fc;vec3 feUV(vec3 d){float zp=-fe.y*d.y-fe.z*d.z;float xp=d.x;float yp=fe.z*d.y-fe.y*d.z;float sn=length(vec2(xp,yp));float th=atan(sn,zp);float q=sn>1e-5?th/sn:1.0;return vec3(fc.x+xp*q*fe.x,fc.y+yp*q*fe.x,1.0);}';
  // píxel de la foto -> dirección (x derecha, y arriba, -z adelante)
  const dirPx = (x, y) => { const rx = x - FCX, ry = FCY - y, r = Math.hypot(rx, ry), th = r / FK, s = Math.sin(th), c = Math.cos(th), ux = r > 1e-6 ? rx / r : 0, uy = r > 1e-6 ? ry / r : 0;
    return new THREE.Vector3(ux * s, -FSP * c + FCP * uy * s, -FCP * c - FSP * uy * s); };
  // dirección -> píxel de la foto (o null si cae fuera de la foto)
  function pxDir(d, m) { m = m === undefined ? 6 : m; const zp = -FSP * d.y - FCP * d.z, xp = d.x, yp = FCP * d.y - FSP * d.z, sn = Math.hypot(xp, yp), th = Math.atan2(sn, zp), q = sn > 1e-6 ? th / sn : 1, X = FCX + xp * q * FK, Y = FCY - yp * q * FK;
    return (X >= m && X <= PW - m && Y >= m && Y <= PH - m) ? [X, Y] : null; }
  const lonLat = (x, y) => { const d = dirPx(x, y); return { lon: Math.atan2(d.x, -d.z) / D2R, lat: Math.asin(clamp(d.y, -1, 1)) / D2R }; };

  // ---------- la foto, pegada en una esfera (la cámara está en el centro)
  function sphere(R, ws, hs) { const pos = [], uv = [], idx = []; for (let j = 0; j <= hs; j++) { const v = j / hs, lat = Math.PI / 2 - v * Math.PI; for (let i = 0; i <= ws; i++) { const u = i / ws, lon = u * 2 * Math.PI - Math.PI; pos.push(R * Math.cos(lat) * Math.sin(lon), R * Math.sin(lat), -R * Math.cos(lat) * Math.cos(lon)); uv.push(u, 1 - v); } }
    for (let j = 0; j < hs; j++) for (let i = 0; i < ws; i++) { const a = j * (ws + 1) + i, b = a + ws + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
  let panoReady = false; const panoImg = new Image();
  const panoTex = new THREE.TextureLoader().load('pano.jpg', t => { panoReady = true; panoImg.src = 'pano.jpg'; check(); });
  panoTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const WT = { value: 0 };
  const waterTex = new THREE.TextureLoader().load(window.__WATER || 'water.png');
  const domeMat = new THREE.ShaderMaterial({ uniforms: { map: { value: panoTex }, wmask: { value: waterTex }, wt: WT, fe: FEU, fc: FEC }, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'precision highp float;uniform sampler2D map;uniform sampler2D wmask;uniform float wt;varying vec3 vD;' + GL_FE + 'float hs(vec2 p){p=mod(p,4096.0);return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hs(i),hs(i+vec2(1.0,0.0)),f.x),mix(hs(i+vec2(0.0,1.0)),hs(i+vec2(1.0,1.0)),f.x),f.y);}float wh(vec2 p,float t){vec2 a=vec2(p.x*0.9+p.y*0.44,p.y*0.9-p.x*0.44);return vn(vec2(p.x*0.16,p.y*0.32)+vec2(t*0.21,t*0.07))*0.55+vn(vec2(a.x*0.38,a.y*0.62)+vec2(-t*0.17,t*0.26))*0.3+vn(p*0.9+vec2(t*0.45,-t*0.18))*0.15;}void main(){vec2 uv=feUV(normalize(vD)).xy;float wm=texture2D(wmask,uv).r;float sh=0.0;if(wm>0.01){vec3 dd=normalize(vD);if(dd.y<-0.005){vec2 g=dd.xz*(380.0/-dd.y);float L=length(g);float e=0.7;vec2 n=vec2(wh(g+vec2(e,0.0),wt)-wh(g-vec2(e,0.0),wt),wh(g+vec2(0.0,e),wt)-wh(g-vec2(0.0,e),wt))/(2.0*e);float fade=clamp(420.0/L,0.0,1.0)*clamp((L-60.0)/80.0,0.0,1.0)*0.75+0.25*clamp(900.0/L,0.0,1.0);uv+=vec2(n.x,-n.y*0.6)*0.010*wm*fade;sh=(n.y*0.75-n.x*0.25)*0.55*wm*fade;}}float m=smoothstep(0.0,0.004,uv.x)*smoothstep(1.0,0.996,uv.x)*smoothstep(0.0,0.004,uv.y)*smoothstep(1.0,0.996,uv.y);vec3 c=texture2D(map,clamp(uv,0.001,0.999)).rgb;c*=1.0+clamp(sh,-0.06,0.06);gl_FragColor=vec4(mix(vec3(0.02,0.03,0.05),c,m),1.0);}' });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 96, 64), domeMat); scene.add(dome);

  // ---------- el helicóptero (video con fondo magenta, mismo recorte y color que el visor)
  // ---------- helicóptero: los 289 cuadros del video (12 s) ya comprimidos en memoria; mientras se muestra uno se decodifican de antemano
  //            los 24 siguientes (1 segundo), así nunca hay que esperar al reproductor de video. El sonido va en bucle continuo (Web Audio).
  const HFR = 24, AHEAD = 24; let HF = [], NF = 0, shown = -1, curBM = null;
  const ring = new Map(), pend = new Set();
  const vtex = new THREE.Texture(); vtex.minFilter = vtex.magFilter = THREE.LinearFilter; vtex.generateMipmaps = false; vtex.flipY = false;
  let vidReady = false;
  const want = i => { if (ring.has(i) || pend.has(i)) return; pend.add(i); createImageBitmap(HF[i]).then(bm => { pend.delete(i); ring.set(i, bm); }).catch(() => pend.delete(i)); };
  (window.__HFRAMES ? Promise.resolve(window.__HFRAMES) : fetch('heli_frames.json').then(r => r.json())).then(L => {
    HF = L.map(b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: 'image/webp' }); });
    NF = HF.length; for (let k = 0; k < AHEAD; k++) want(k);
    const wait = () => { if (ring.size >= Math.min(8, NF)) { showF(0); vidReady = true; check(); } else setTimeout(wait, 50); }; wait();
  });
  // sonido del helicóptero con un elemento de audio común (el sonido por Web Audio se silencia en iPhone con el modo silencio)
  const hA = { el: null, muted: true, vol: 1, playing: false, t0: performance.now() };
  const hApply = () => { if (hA.el) { hA.el.muted = hA.muted; hA.el.volume = Math.max(0, Math.min(1, hA.vol)); } };
  const hStart = () => {
    if (!hA.el) { const el = new Audio(); el.src = window.__HAUD || 'heli_audio.wav'; el.loop = true; el.preload = 'auto'; el.setAttribute('playsinline', ''); hA.el = el; }
    hApply(); const el = hA.el; el.play().catch(() => { });
  };
  const hTime = () => (performance.now() - hA.t0) / 1000;
  // objeto con la forma de un video, para que el resto del juego (silenciar, volumen, capturas) no cambie
  const video = {
    get muted() { return hA.muted; }, set muted(v) { hA.muted = !!v; hApply(); },
    get volume() { return hA.vol; }, set volume(v) { hA.vol = v; hApply(); },
    get paused() { return !hA.playing; }, ended: false, readyState: 4, playbackRate: 1, get duration() { return (NF || 289) / HFR; },
    get currentTime() { return hTime() % this.duration; }, set currentTime(v) { },
    play() { const was = hA.playing; hA.playing = true; if (!was || !hA.el || hA.el.paused) hStart(); return Promise.resolve(); }, pause() { hA.playing = false; if (hA.el) hA.el.pause(); },
    addEventListener() { }, setAttribute() { }
  };
  window.video = video;
  function showF(i) { const bm = ring.get(i); if (!bm) return false; vtex.image = bm; vtex.needsUpdate = true; curBM = bm; shown = i; return true; }
  function heliLoopTick() {
    if (!NF) return; const idx = Math.floor(hTime() * HFR) % NF;
    for (let k = 0; k <= AHEAD; k++) want((idx + k) % NF);                 // precarga de los siguientes
    if (idx !== shown) showF(idx);                                          // si alguno no llegó, queda el anterior (nunca se frena el juego)
    for (const [i, bm] of ring) { const ahead = (i - idx + NF) % NF; if (ahead > AHEAD && bm !== curBM) { bm.close && bm.close(); ring.delete(i); } }
  }
  const heliMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: vtex }, px: { value: new THREE.Vector2(1 / 720, 1 / 1280) }, soft: { value: 1.4 }, crisp: { value: .65 }, gain: { value: 1.04 }, contrast: { value: .91 }, lift: { value: .025 }, desat: { value: .08 },
      haze: { value: new THREE.Vector3(.55, .68, .85) }, hazeAmt: { value: .16 }, grain: { value: .016 }, seed: { value: 0 }, pano: { value: panoTex }, fe: FEU, fc: FEC, invDome: { value: new THREE.Matrix3() }, amb: { value: .4 } },
    transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vW=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: ['precision highp float;', GL_FE, 'uniform sampler2D map;uniform vec2 px;vec3 T(vec2 q){return texture2D(map,vec2(clamp(q.x,0.0007,0.9993),clamp((0.5-q.y)*2.0,0.0008,0.9992))).rgb;}uniform float soft,crisp,gain,contrast,lift,desat,hazeAmt,grain,seed;uniform vec3 haze;varying vec2 vUv;uniform sampler2D pano;uniform mat3 invDome;uniform float amb;varying vec3 vW;',
      'float keyA(vec3 c){float m=min(c.r,c.b)-c.g;return 1.0-smoothstep(0.14,0.42,m);}', 'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+seed)*43758.5453);}',
      'void main(){', '  if(vUv.y>0.5||vUv.y<0.02){gl_FragColor=vec4(0.0);return;}', '  vec3 acc=vec3(0.0);float aacc=0.0;',
      '  for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){', '    float w=(i==0?2.0:1.0)*(j==0?2.0:1.0);', '    vec3 c=T(vUv+vec2(float(i),float(j))*px*soft);', '    float a=keyA(c);', '    float lim=c.g+0.03;c=vec3(min(c.r,lim),c.g,min(c.b,lim));', '    acc+=c*a*w;aacc+=a*w;', '  }}',
      '  vec3 c0=T(vUv);float a0=keyA(c0);float lm=c0.g+0.03;c0=vec3(min(c0.r,lm),c0.g,min(c0.b,lm));', '  vec3 pm=mix(acc/16.0,c0*a0,crisp);float a=mix(aacc/16.0,a0,crisp);', '  if(a<0.003){gl_FragColor=vec4(0.0);return;}', '  vec3 c=pm/a;',
      '  vec3 d=invDome*normalize(vW);', '  vec2 puv=clamp(feUV(d).xy,0.002,0.998);', '  vec3 bgc=texture2D(pano,puv,5.0).rgb;', '  float l=dot(c,vec3(0.299,0.587,0.114));', '  c=mix(c,vec3(l),desat);', '  c=(c-0.45)*contrast+0.45;', '  c=c*gain+lift;',
      '  float bl=dot(bgc,vec3(0.299,0.587,0.114));', '  c*=mix(vec3(1.0),clamp(bgc/max(bl,0.02),0.6,1.5),amb);', '  c=mix(c,mix(haze,bgc,0.7),hazeAmt);', '  c=mix(c,bgc,(1.0-smoothstep(0.35,1.0,a))*0.6);', '  c+=(hash(gl_FragCoord.xy)-0.5)*grain;', '  gl_FragColor=vec4(clamp(c,0.0,1.0),a);', '}'].join('\n')
  });
  const F = 701.5, VW = 720, VH = 1280, S = 1.7, LIFT = 70;
  const rig = new THREE.Group(); rig.rotation.order = 'YXZ'; scene.add(rig);        // el helicóptero va con la cámara (gira con ella) y queda abajo, sin tapar el centro
  const BASE_Y = -149 - 330 + 330 * S + LIFT;
  const heli = new THREE.Mesh(new THREE.PlaneGeometry(VW, VH), heliMat); heli.position.set(0, BASE_Y, -F); heli.scale.set(S, S, 1); heli.renderOrder = 2; rig.add(heli);
  const shCv = document.createElement('canvas'); shCv.width = shCv.height = 128; { const g = shCv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const shMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCv), transparent: true, depthTest: false, depthWrite: false, color: 0x0b1522, opacity: .42 });
  const shRig = new THREE.Group(); shRig.rotation.x = -47 * D2R; const shadow = new THREE.Mesh(new THREE.PlaneGeometry(330, 150), shMat); shadow.position.set(0, 0, -F); shadow.renderOrder = 1; shRig.add(shadow);   // (sin sombra: el helicóptero ahora va fijo en la pantalla)

  // ---------- mundo: direcciones de la panorámica y metros (cámara en el origen, a ALT metros sobre la ciudad)
  const horiz = lat => lat < -.3 ? Math.min(9000, ALT / Math.tan(-lat * D2R)) : 9000;            // distancia en el piso a ese ángulo
  function pointPx(x, y, yGround) { const d = dirPx(x, y), g = dirPx(x, yGround === undefined ? y : yGround), lat = Math.asin(clamp(g.y, -1, 1)) / D2R, h = horiz(lat), cl = Math.hypot(d.x, d.z); return d.multiplyScalar(h / Math.max(.05, cl)); }
  let OBJ = [];
  let objLoaded = false;
  fetch('objects.json').then(r => r.json()).then(L => {
    OBJ = L.map(o => { const [x0, y0, x1, y1] = o.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P = pointPx(cx, cy, y1), ll = lonLat(cx, cy); return { ...o, cx, cy, lon: ll.lon, lat: ll.lat, dist: P.length(), P, hits: 0, sunk: null }; });
    objLoaded = true; prepShips(); check();
  });
  // ---------- cámara: la manejás escribiendo; se mueve suave (y el helicóptero gira con ella)
  const CFG = (() => { let c = {}; try { c = JSON.parse(localStorage.getItem('heli180cfg') || '{}'); } catch (e) { } return { heli: c.heli !== false, fov: +c.fov || 0, drag: !!c.drag }; })();
  const saveCfg = () => { try { localStorage.setItem('heli180cfg', JSON.stringify(CFG)); } catch (e) { } };
  const HDX = .13, HDY = .10;   // corrimiento del helicóptero: 13% del ancho a la izquierda, 10% del alto más abajo
  const homeFov = () => CFG.fov || (cv.clientWidth < cv.clientHeight ? 82 : 62);
  let yaw = 0, pitch = -22, fov = 82, tw = null;
  // la foto es de 180°: la cámara solo puede ir donde hay imagen (se revisan las esquinas y los bordes de lo que se ve)
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _w = new THREE.Vector3();
  const VFOV = (f, a) => a >= 1 ? f : 2 * Math.atan(Math.tan(f * D2R / 2) / a) / D2R;
  function viewOK(y, p, f) {
    const a = (cv.clientWidth / cv.clientHeight) || .5, th = Math.tan(VFOV(f, a) * D2R / 2), tx = th * a; _e.set(p * D2R, -y * D2R, 0, 'YXZ');
    for (let i = 0; i <= 12; i++) { const u = i / 6 - 1; for (const [sx, sy] of [[u, -1], [u, 1], [-1, u], [1, u]]) { _w.set(sx * tx, sy * th, -1).normalize().applyEuler(_e); if (!pxDir(_w, 12)) return false; } }     // todo el borde de lo que se ve
    return true;
  }
  let limited = false;
  function fitView(y, p, f) {
    p = clamp(p, -85, 60); f = clamp(f, 20, 120); limited = false; if (viewOK(y, p, f)) return [y, p, f];
    limited = true; const hy = 0, hp = -22, hf = homeFov();
    if (viewOK(0, p, f)) { let lo = 0, hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (viewOK(y * m, p, f)) lo = m; else hi = m; } return [y * lo, p, f]; }   // se achica solo el giro
    let lo = 0, hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (viewOK(0, hp + (p - hp) * m, hf + (f - hf) * m)) lo = m; else hi = m; } return [0, hp + (p - hp) * lo, hf + (f - hf) * lo];
  }
  function lookTo(y, p, f, ms) {
    const r = fitView(y, p, f);
    tw = { y0: yaw, p0: pitch, f0: fov, dy: r[0] - yaw, p1: r[1], f1: r[2], t0: performance.now(), ms: ms || 1500 };    // directo (no hay nada atrás para dar la vuelta)
  }
  function stepCam() { if (!tw) return; const k = clamp((performance.now() - tw.t0) / tw.ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    yaw = tw.y0 + tw.dy * e; pitch = tw.p0 + (tw.p1 - tw.p0) * e; fov = tw.f0 + (tw.f1 - tw.f0) * e; if (k >= 1) tw = null; }
  let HOMEV = 100; const vfov = () => { const a = cv.clientWidth / cv.clientHeight; return a >= 1 ? fov : 2 * Math.atan(Math.tan(fov * Math.PI / 360) / a) / D2R; };

  // ---------- tamaños
  let SW = 1, SH = 1;
  function resize() { const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const c of [fx, ov]) { c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); } SW = fx.width; SH = fx.height; }
  new ResizeObserver(resize).observe($('stage')); addEventListener('resize', resize);

  // ---------- proyección de un punto del mundo (en metros, sistema de la panorámica) a la pantalla
  const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
  let focal = 1;
  function proj(P, out) {
    if (capMode) { const L = P.length(); if (L < 1) return null; _v.copy(P).divideScalar(L); const zc = _v.dot(capA), xp = _v.dot(capR), yp = _v.dot(capU), sn = Math.hypot(xp, yp), th = Math.atan2(sn, zc), q = sn > 1e-6 ? th / sn / (Math.PI / 2) : 1, nx = xp * q, ny = yp * q;
      if (Math.hypot(nx, ny) > 1.4) return null; out = out || {}; out.x = (nx + 1) / 2 * SW; out.y = (1 - ny) / 2 * SH; out.z = L; return out; }   // captura 180°: ojo de pez centrado en la cámara
    _v.copy(P).applyMatrix4(dome.matrixWorld); const cam = _v.clone().applyMatrix4(camera.matrixWorldInverse); if (cam.z > -0.5) return null;
    _v.project(camera); out = out || {}; out.x = (_v.x * .5 + .5) * SW; out.y = (-_v.y * .5 + .5) * SH; out.z = -cam.z; return out; }
  function worldToDome(P) { _m.copy(dome.matrixWorld).invert(); return P.clone().applyMatrix4(_m); }
  // un píxel del video del helicóptero (lanzacohetes, cañón) → punto del mundo a unos metros, en esa dirección
  function heliPoint(px, py, meters) { const v = new THREE.Vector3(px - VW / 2, VH / 2 - py, 0); heli.localToWorld(v); return worldToDome(v.normalize().multiplyScalar(meters)); }
  const POD = { L: [193, 922], R: [530, 926], HL: [245, 928], HR: [475, 930], GUN: [360, 905] };

  // ---------- texturas de efectos (hechas acá: humo con ruido, fuego, destello)
  function mkTex(sz, fn) { const c = document.createElement('canvas'); c.width = c.height = sz; const g = c.getContext('2d'), im = g.createImageData(sz, sz); for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) { const o = (y * sz + x) * 4, r = fn(x / sz * 2 - 1, y / sz * 2 - 1); im.data[o] = r[0]; im.data[o + 1] = r[1]; im.data[o + 2] = r[2]; im.data[o + 3] = r[3]; } g.putImageData(im, 0, 0); return c; }
  const h2 = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx_ = x - xi, fy = y - yi, sx = fx_ * fx_ * (3 - 2 * fx_), sy = fy * fy * (3 - 2 * fy); const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  const fbm = (x, y) => vn(x, y) * .5 + vn(x * 2.1, y * 2.1) * .3 + vn(x * 4.3, y * 4.3) * .2;
  const SMOKE = [0, 1, 2].map(k => mkTex(64, (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 2.5 + k * 7, y * 2.5 + k * 3), a = clamp((1 - r) * 1.4, 0, 1) ** 1.5 * (.55 + .7 * n); const sh = .82 + .3 * (-y * .5 + .5) * n; return [255 * sh, 255 * sh, 255 * sh, 255 * clamp(a, 0, 1)]; }));
  const FIRE = mkTex(64, (x, y) => { const r = Math.hypot(x, y * .85), n = fbm(x * 3 + 2, y * 3), a = clamp(1 - r * (1.05 - .3 * n), 0, 1); const t = a ** .7; return [255, 120 + 135 * t, 30 + 190 * t ** 2.5, 255 * a ** 1.2]; });
  const FBALL = [0, 1, 2].map(k => mkTex(64, (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 2.8 + k * 6, y * 2.8 + k * 2), m = fbm(x * 6 + k, y * 6 - k), e = r - (.62 + .3 * (n - .5));
    const a = clamp(-e * 5, 0, 1) * (.75 + .25 * m); const h = clamp(1 - r * 1.15 + .35 * (m - .5), 0, 1);   // centro amarillo, borde rojo oscuro
    return [255 * (.55 + .45 * Math.min(1, h * 1.6)), 255 * (.12 + .78 * h ** 1.3), 255 * (.02 + .55 * h ** 3), 255 * a]; }));
  const GLOW = mkTex(64, (x, y) => { const r = Math.hypot(x, y), a = Math.exp(-r * r * 4); return [255, 235, 190, 255 * a]; });
  // boquete chamuscado en una fachada: centro negro, borde irregular y quemado
  const HOLE = mkTex(64, (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 3.2 + 9, y * 3.2 + 4), e = r - .55 - .35 * (n - .5); const core = clamp(-e * 6, 0, 1), soot = clamp((1 - r) * 1.3, 0, 1) * (.5 + .5 * n);
    const a = Math.max(core, soot * .85); const c = core > .5 ? 8 : 26 + 20 * n; return [c, c * .92, c * .85, 255 * clamp(a, 0, 1)]; });
  const SCORCH = mkTex(64, (x, y) => { const r = Math.hypot(x, y * 1.8), n = fbm(x * 3, y * 3), a = clamp((1 - r) * 1.6 * (.6 + .6 * n), 0, 1); return [18, 15, 12, 200 * a]; });

  // ---------- simulación (en segundos de juego: la cámara lenta los estira)
  let simT = 0;
  const rockets = [], puffs = [], fires = [], flashes = [], sparks = [], scorch = [], bullets = [], rings = [], holes = [];
  const WIND = new THREE.Vector3(3.5, 0, 1.2);
  let shots = 0, hitsN = 0;
  function puff(P, kind, r0, r1, life, vy, a0) { puffs.push({ P: P.clone(), V: new THREE.Vector3(rnd(-.6, .6), vy || 0, rnd(-.6, .6)), t0: simT, kind, r0, r1, life, a0: a0 || .5, sp: Math.floor(Math.random() * 3), rot: Math.random() * 6.28 }); }
  // un cohete (o misil): sale del lanzador, acelera y se dirige al blanco
  function launch(tgt, kind, side, opt) {
    const pod = kind === 'misil' ? (side ? POD.HR : POD.HL) : (side ? POD.R : POD.L);
    const P = heliPoint(pod[0], pod[1], 14), aim = tgt.P.clone().sub(P).normalize();
    const V = aim.clone().multiplyScalar(kind === 'misil' ? 40 : 70); V.y -= 4;
    rockets.push({ P, V, tgt, kind, t0: simT, last: P.clone(), done: false, vel: opt && opt.vel > 1 ? Math.min(6, opt.vel) : 1, exp: opt && opt.exp > 1 ? Math.min(6, opt.exp) : 1 }); shots++;
    Snd.launch(kind); flashes.push({ P: P.clone(), t0: simT, r: 2.2, life: .12, glow: true });
  }
  function stepRockets(dt) {
    for (const r of rockets) {
      if (r.done) continue;
      const age = simT - r.t0, sp = r.V.length(), vmax = (r.kind === 'misil' ? 520 : 760) * (r.vel || 1), acc = (r.kind === 'misil' ? 260 : 520) * (r.vel || 1) * (r.vel || 1);   // ⚡ = más velocidad
      const T = r.tgt.follow ? r.tgt.follow() : r.tgt.P;
      let want = T.clone().sub(r.P); const dist = want.length(); want.normalize();
      if (r.kind === 'misil' && age < .7) want.y += .25;                    // el misil sube un poco antes de bajar al blanco
      const dir = r.V.clone().normalize(), turn = Math.min(1, dt * (r.kind === 'misil' ? 3.5 : 6));
      dir.lerp(want.normalize(), turn).normalize();
      const nsp = Math.min(vmax, sp + acc * dt); r.V.copy(dir).multiplyScalar(nsp);
      const step = nsp * dt;
      if (dist <= step + 2 || age > 14) { r.P.copy(T); r.done = true; impact(r.tgt, r.kind, r.exp); continue; }
      const prev = r.P.clone(); r.P.addScaledVector(r.V, dt);
      // estela: un copo cada ~5 m
      let seg = r.P.distanceTo(r.last);
      while (seg > 5) { r.last.lerp(r.P, 5 / seg); puff(r.last, 'trail', .5, rnd(2.2, 3.6), rnd(2, 2.8), rnd(.2, .6), .3); seg = r.P.distanceTo(r.last); }   // estela fina que se disipa rápido
    }
  }
  // cañón: trazadoras a 10 por segundo
  const gunQ = [];
  function gun(tgt, n) { for (let i = 0; i < n; i++) gunQ.push({ tgt, at: simT + i * .1 }); }
  function stepGun(dt) {
    while (gunQ.length && gunQ[0].at <= simT) { const g = gunQ.shift(); const P = heliPoint(POD.GUN[0], POD.GUN[1], 10), T = (g.tgt.follow ? g.tgt.follow() : g.tgt.P).clone();
      T.x += rnd(-4, 4); T.z += rnd(-4, 4); T.y += rnd(-2, 2); const dist = P.distanceTo(T); bullets.push({ P0: P, T, t0: simT, dur: dist / 900, tgt: g.tgt }); flashes.push({ P: P.clone(), t0: simT, r: 1.1, life: .05, glow: true }); Snd.gun(); shots++; }
    for (const b of bullets) if (!b.done && simT - b.t0 >= b.dur) { b.done = true; // impacto de bala: chispa y polvo
      for (let k = 0; k < 4; k++) sparks.push({ P: b.T.clone(), V: new THREE.Vector3(rnd(-12, 12), rnd(4, 16), rnd(-12, 12)), t0: simT, life: rnd(.25, .5) });
      puff(b.T, 'dust', 1.5, rnd(5, 8), rnd(1.5, 2.5), 1.5, .45);
      const o = b.tgt.obj; if (o) { o.gunHits = (o.gunHits || 0) + 1; if (o.cls === 'barco' && o.gunHits >= 25 && !o.sunk) sink(o); if (o.id === TOWER_ID && o.gunHits >= 40 && o.fallen == null) topple(o); if (o.id === BRIDGE_ID && o.gunHits >= 40 && o.broken == null) breakBridge(o); } }
    for (let i = bullets.length - 1; i >= 0; i--) if (bullets[i].done && simT - bullets[i].t0 > bullets[i].dur + .1) bullets.splice(i, 1);
  }
  // explosión
  function impact(tgt, kind, exp) {
    if (tgt && tgt.far) farKill();
    const P = (tgt.follow ? tgt.follow() : tgt.P).clone(), o = tgt.obj, big = (kind === 'misil' ? 1.6 : 1) * (exp > 1 ? exp : 1),   // 💥 = explosión más grande
 air = tgt.air, water = (o && (o.cls === 'rio' || o.cls === 'laguna')) || (!air && !o && waterAt(P) && depthAt(P) > groundAlong(P) * .97);   // tamaño real en metros: lo lejano se ve chico, como de verdad
    hitsN++;
    flashes.push({ P: P.clone(), t0: simT, r: 16 * big, life: .2, glow: true });
    if (water) {   // al agua: columna de agua que sube y cae, gotas, neblina y anillos de espuma que se abren
      for (let i = 0; i < 22; i++) { const f = { P: P.clone().add(new THREE.Vector3(rnd(-3, 3), rnd(0, 3), rnd(-3, 3)).multiplyScalar(big)), V: new THREE.Vector3(rnd(-2.5, 2.5), rnd(12, 28) * Math.sqrt(big), rnd(-2.5, 2.5)), t0: simT + rnd(0, .15), kind: 'spray', r0: 1.5 * big, r1: rnd(4, 8) * big, life: rnd(1.8, 2.6), a0: .75, sp: i % 3, rot: Math.random() * 6.28, grav: 1 }; puffs.push(f); }
      for (let i = 0; i < 40; i++) sparks.push({ P: P.clone(), V: new THREE.Vector3(rnd(-14, 14), rnd(20, 50), rnd(-14, 14)).multiplyScalar(Math.sqrt(big)), t0: simT, life: rnd(1.6, 3), drop: true });
      for (let i = 0; i < 5; i++) puff(P.clone().add(new THREE.Vector3(rnd(-6, 6), rnd(1, 4), rnd(-6, 6))), 'spray', 4 * big, rnd(10, 15) * big, rnd(3.5, 5), rnd(.5, 1.5), .25);
      rings.push({ P: P.clone(), t0: simT, life: 4, r: 22 * big }, { P: P.clone(), t0: simT + .4, life: 5, r: 34 * big });
      Snd.boom(P, .7); if (window.Live) Live.event('water'); return;
    }
    for (let i = 0; i < 9; i++) { const q = P.clone().add(new THREE.Vector3(rnd(-5, 5), rnd(0, 7), rnd(-5, 5)).multiplyScalar(big)); fires.push({ P: q, t0: simT + i * .03, life: rnd(.6, 1.1), r0: 3 * big, r1: rnd(8, 13) * big, ball: true, sp: i % 3, rot: rnd(0, 6.28) }); }
    for (let i = 0; i < 26; i++) sparks.push({ P: P.clone(), V: new THREE.Vector3(rnd(-40, 40), rnd(15, 55), rnd(-40, 40)).multiplyScalar(big), t0: simT, life: rnd(.6, 1.4) });
    // onda de polvo al ras y escombros que vuelan y caen
    if (!air) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; puffs.push({ P: P.clone(), V: new THREE.Vector3(Math.cos(a) * 9, .5, Math.sin(a) * 9).multiplyScalar(big), t0: simT, kind: 'dust', r0: 2 * big, r1: rnd(6, 9) * big, life: rnd(1.2, 1.8), a0: .35, sp: i % 3, rot: 0 }); }
    if (!air) for (let i = 0; i < 30; i++) sparks.push({ P: P.clone(), V: new THREE.Vector3(rnd(-25, 25), rnd(8, 38), rnd(-25, 25)).multiplyScalar(Math.sqrt(big)), t0: simT, life: rnd(1.2, 2.6), deb: true, s: rnd(.3, 1) * big, rot: rnd(0, 6) });
    // si pegó en una fachada (algo más cerca que el piso en esa dirección): queda un boquete chamuscado, fuego en las ventanas y humo un buen rato
    if (!air && depthAt(P) < groundAlong(P) * .9) {
      holes.push({ P: P.clone().multiplyScalar(.997), r: 4 * big, t0: simT, seed: Math.random() * 99 }); if (holes.length > 60) holes.shift();
      for (let i = 0; i < 3; i++) fires.push({ P: P.clone().add(new THREE.Vector3(rnd(-5, 5), rnd(-3, 5), rnd(-5, 5)).multiplyScalar(big)).multiplyScalar(.996), t0: simT + rnd(.3, 1.5), life: rnd(18, 35), r0: rnd(1.5, 3) * big, r1: 3 * big, burn: true, big: .5 });
    }
    for (let i = 0; i < 18; i++) { const a = rnd(0, 6.283), out = rnd(3, 12); puffs.push({ P: P.clone().add(new THREE.Vector3(rnd(-3, 3), rnd(1, 6), rnd(-3, 3)).multiplyScalar(big)), V: new THREE.Vector3(Math.cos(a) * out, rnd(6, 16), Math.sin(a) * out).multiplyScalar(Math.sqrt(big)),
      t0: simT + rnd(.05, .5), kind: 'dark', r0: 3 * big, r1: rnd(12, 24) * big, life: rnd(6, 11), a0: rnd(.45, .7), sp: i % 3, rot: rnd(0, 6.28) }); }   // el humo sale en hongo: se abre, sube y frena
    if (!air) {
      fires.push({ P: P.clone(), t0: simT, life: o && o.cls === 'barco' ? 9 : rnd(9, 14), r0: 7 * big, r1: 9 * big, burn: true, big });
      scorch.push({ P: P.clone(), r: 14 * big });
    }
    Snd.boom(P, big);
    if (o) { o.hits++; if (o.cls === 'barco' && !o.sunk) sink(o); if (o.id === TOWER_ID && o.fallen == null && o.hits >= 2) topple(o); if (o.id === BRIDGE_ID && o.broken == null && o.hits >= 2) breakBridge(o); }
    if (window.Live) Live.event(air ? 'air' : o ? ({ barco: 'ship', parque: 'ground', rascacielos: 'ground', edificio: 'ground' }[o.cls] || 'ground') : 'ground');
  }
  // ---------- barcos que se hunden: se tapa el barco (de abajo para arriba, inclinado) con el agua que lo rodea, espuma y un anillo
  function prepShips() {
    const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d');
    const ok = () => { g.drawImage(panoImg, 0, 0); for (const o of OBJ) if (o.cls === 'barco') { const [x0, y0, x1, y1] = o.box, w = x1 - x0 + 4, h = y1 - y0 + 4, p = document.createElement('canvas'); p.width = w; p.height = h; const pg = p.getContext('2d');
        // el agua de arriba del barco, en espejo (sin el muelle de abajo)
        for (let j = 0; j < h; j++) pg.drawImage(c, x0 - 2, Math.max(0, y0 - 3 - j), w, 1, 0, j, w, 1);
        o.patch = p; } };
    if (panoImg.complete && panoImg.naturalWidth) ok(); else panoImg.addEventListener('load', ok, { once: true });
  }
  function sink(o) { o.sunk = simT; if (typeof toast === 'function') toast('¡Le diste al ' + o.name.toLowerCase() + '! Se hunde…', 2200); }
  function boxCorners(o) { const [x0, y0, x1, y1] = o.box, R = 2500, a = proj(dirPx(x0 - 2, y0 - 2).multiplyScalar(R)), b = proj(dirPx(x1 + 2, y0 - 2).multiplyScalar(R)), c = proj(dirPx(x0 - 2, y1 + 2).multiplyScalar(R)); return a && b && c ? [a, b, c] : null; }
  // ---------- rascacielos que se derrumban: la torre baja hundiéndose y apenas inclinada, detrás queda la ciudad (foto preparada sin torres),
  //            con polvo, humo y fuego en la base
  const TOWER_ID = 6;   // solo se derrumba el rascacielos más lejano
  const pano2 = new Image(); pano2.src = window.__PANO2 || 'pano_sin_torres.jpg';
  function towerPatches(o) {
    if (o.tw || !panoImg.naturalWidth || !pano2.naturalWidth) return !!o.tw;
    const [x0, y0, x1, y1] = o.box, w = x1 - x0 + 4, h = y1 - y0 + 4, mk = img => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, x0 - 2, y0 - 2, w, h, 0, 0, w, h); return c; };
    o.tw = mk(panoImg); o.bg = mk(pano2); return true;
  }
  function topple(o) {
    o.fallen = simT; towerPatches(o); const side = Math.random() < .5 ? -1 : 1; o.tilt = side * rnd(.05, .11);
    if (typeof toast === 'function') toast('¡El ' + o.name.toLowerCase() + ' se derrumba!', 2400);
    const H = o.P.length(), up = (k) => o.P.clone().add(new THREE.Vector3(0, k, 0));
    [0, 500, 1100, 1800, 2600].forEach((ms, i) => setTimeout(() => { if (o.fallen == null) return; impact({ obj: null, P: up(i < 2 ? 40 + i * 30 : 0).add(new THREE.Vector3(rnd(-25, 25), 0, rnd(-25, 25))) }, 'misil'); }, ms));
  }
  function drawTowers() {
    for (const o of OBJ) { if (o.cls !== 'rascacielos' || o.fallen == null || !towerPatches(o)) continue; const C = boxCorners(o); if (!C) continue;
      const [a, b, c] = C, w = o.tw.width, h = o.tw.height, k = clamp((simT - o.fallen - .3) / 3.2, 0, 1), e = k * k;
      gx.save(); gx.setTransform((b.x - a.x) / w, (b.y - a.y) / w, (c.x - a.x) / h, (c.y - a.y) / h, a.x, a.y);
      gx.drawImage(o.bg, 0, 0);
      if (k < 1) { gx.beginPath(); gx.rect(-w, -h, w * 3, h * 2 - 2); gx.clip();       // se hunde: lo de abajo de la base no se ve
        gx.translate(w / 2, h); gx.rotate(o.tilt * e); gx.translate(-w / 2, -h + e * h * 1.02); gx.drawImage(o.tw, 0, 0); }
      gx.restore();
      // nube de polvo gris que sube por donde cae la torre y se queda un rato
      const td = simT - o.fallen; if (td > .3 && td < 9) { const m = proj(o.P); if (m) { const Ht = Math.hypot(c.x - a.x, c.y - a.y), Wt = Math.hypot(b.x - a.x, b.y - a.y);
        const g = clamp((td - .3) / 3, 0, 1), fade = td < 6 ? 1 : 1 - (td - 6) / 3;
        for (let i = 0; i < 6; i++) { const ph = i / 6, r = Math.max(8, (Wt * 1.1 + Ht * .22 * g) * (.7 + .5 * ph)), yy = m.y - Ht * g * (.15 + .5 * ph), xx = m.x + Math.sin(i * 2.3 + td * .4) * Wt * (.6 + g);
          gx.globalAlpha = .36 * fade * (1 - ph * .4); gx.drawImage(SMOKE[i % SMOKE.length], xx - r, yy - r * .8, r * 2, r * 1.6); } gx.globalAlpha = 1; } }
    }
  }
  // ---------- el Puente de la Mujer se rompe: el mástil cae de costado, el tablero se parte al medio y se hunde; debajo queda el agua (foto preparada sin puente)
  const BRIDGE_ID = 16, BR = [1100, 1295, 1360, 1412];
  const bridgeImg = new Image(); bridgeImg.src = window.__PUENTE || 'puente_agua.png';
  const BPC = {   // piezas (en píxeles del recorte), pivote y cómo caen
    mast: [[119, 13], [128, 6], [150, 6], [150, 40], [196, 56], [191, 62], [150, 50], [148, 55], [126, 55], [126, 23]],
    left: [[4, 41], [138, 45], [138, 77], [4, 76]], right: [[138, 45], [254, 49], [254, 79], [138, 77]] };
  function bridgePatches(o) {
    if (o.bw || !panoImg.naturalWidth || !bridgeImg.naturalWidth) return !!o.bw;
    const [x0, y0, x1, y1] = BR, c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0; c.getContext('2d').drawImage(panoImg, x0, y0, c.width, c.height, 0, 0, c.width, c.height); o.bw = c; return true;
  }
  function breakBridge(o) {
    o.broken = simT; o.painted = false; bridgePatches(o); o.side = Math.random() < .5 ? -1 : 1;
    if (typeof toast === 'function') toast('¡El ' + o.name + ' se derrumba!', 2400);
    const rio = OBJ.find(q => q.cls === 'rio') || null, at = (dt, fn) => { jobs.push({ at: simT + dt, fn }); jobs.sort((a, b) => a.at - b.at); };
    const splash = (x, y) => () => impact({ obj: rio, P: pointPx(x, y) }, 'misil');
    at(.35, () => impact({ obj: null, P: pointPx(1238, 1352).add(new THREE.Vector3(0, 6, 0)) }, 'misil'));   // revienta la base del mástil
    at(1.3, splash(1200, 1372)); at(1.7, splash(1290, 1376)); at(2.4, splash(1238 + o.side * 38, 1366)); at(3.2, splash(1160, 1371));
  }
  function regionCorners(x0, y0, x1, y1) { const R = 2500, a = proj(dirPx(x0, y0).multiplyScalar(R)), b = proj(dirPx(x1, y0).multiplyScalar(R)), c = proj(dirPx(x0, y1).multiplyScalar(R)); return a && b && c ? [a, b, c] : null; }
  // lo roto del puente va dentro de la escena 3D (detrás del helicóptero), no en la capa de efectos
  let bMesh = null, bCv = null, bTex = null; const BS = 2;
  function bridgeMesh() {
    if (bMesh) return bMesh; const [x0, y0, x1, y1] = BR, NX = 16, NY = 8, R = 2500;
    bCv = document.createElement('canvas'); bCv.width = (x1 - x0) * BS; bCv.height = (y1 - y0) * BS;
    bTex = new THREE.CanvasTexture(bCv); bTex.minFilter = THREE.LinearFilter; bTex.generateMipmaps = false;
    const geo = new THREE.PlaneGeometry(1, 1, NX, NY), pos = geo.attributes.position;
    for (let iy = 0; iy <= NY; iy++) for (let ix = 0; ix <= NX; ix++) { const d = dirPx(x0 + (x1 - x0) * ix / NX, y0 + (y1 - y0) * iy / NY).multiplyScalar(R); pos.setXYZ(iy * (NX + 1) + ix, d.x, d.y, d.z); }
    pos.needsUpdate = true; geo.computeBoundingSphere();
    bMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: bTex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    bMesh.renderOrder = 1; bMesh.visible = false; dome.add(bMesh); return bMesh;
  }
  function paintBridge(g, o, td) {     // g ya está en coordenadas del recorte (píxeles de la foto)
    const w = o.bw.width, h = o.bw.height;
    g.drawImage(bridgeImg, 0, 0);                                                    // el agua sin puente
    const E = (t0, d) => { const k = clamp((td - t0) / d, 0, 1); return k * k; };
    const piece = (poly, px, py, ang, dy, al) => {
      g.save(); g.globalAlpha = al == null ? 1 : al; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, 79); g.lineTo(0, 76); g.closePath(); g.clip();   // lo que baja de la línea del agua se hunde
      g.translate(px, py + dy); g.rotate(ang); g.translate(-px, -py);
      g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.clip();
      g.drawImage(o.bw, 0, 0); g.restore(); };
    piece(BPC.left, 6, 60, .2 * E(.55, 1.0) + .05 * E(1.6, 4), 8 * E(1.6, 5));
    piece(BPC.right, 252, 64, -.19 * E(.8, 1.1) - .04 * E(1.9, 4), 8 * E(1.9, 5));
    piece(BPC.mast, 138, 55, o.side * 1.55 * E(.4, 1.7), 90 * E(2.2, 4.5), 1 - E(2.6, 4.5));
  }
  function drawBridge() {
    const o = OBJ.find(q => q.id === BRIDGE_ID); if (!o) return;
    if (o.broken == null || !bridgePatches(o)) { if (bMesh) bMesh.visible = false; return; }
    const td = simT - o.broken;
    if (capMode) { const C = regionCorners(...BR); if (C) { const [a, b, c] = C, w = o.bw.width, h = o.bw.height; gx.save(); gx.setTransform((b.x - a.x) / w, (b.y - a.y) / w, (c.x - a.x) / h, (c.y - a.y) / h, a.x, a.y); paintBridge(gx, o, td); gx.restore(); } }
    else { bridgeMesh(); if (td < 6 || !o.painted) { const g = bCv.getContext('2d'); g.setTransform(BS, 0, 0, BS, 0, 0); g.clearRect(0, 0, bCv.width, bCv.height); paintBridge(g, o, td); bTex.needsUpdate = true; o.painted = td >= 6; } bMesh.visible = true; }
    // polvo y humo sobre el río mientras cae
    if (td > .3 && td < 10) { const C = regionCorners(...BR), m = proj(o.P); if (C && m) { const [a, b] = C, W = Math.hypot(b.x - a.x, b.y - a.y), fade = td < 6 ? 1 : 1 - (td - 6) / 4, g = clamp((td - .3) / 3, 0, 1);
      for (let i = 0; i < 6; i++) { const r = Math.max(6, W * (.12 + .1 * g) * (1 + i * .15)), xx = m.x + (i / 5 - .5) * W * .8, yy = m.y - r * (.2 + .5 * g);
        gx.globalAlpha = .3 * fade * (1 - i * .08); gx.drawImage(SMOKE[i % SMOKE.length], xx - r, yy - r * .7, r * 2, r * 1.4); } gx.globalAlpha = 1; } }
  }
  // ---------- otro helicóptero a lo lejos: va y viene sobre el río, dentro de la escena (detrás del nuestro), con el rotor girando
  const FAR = { px: 1059, py: 1420, D: 160, A: 0, w: .2 };   // quieto en el aire (A = 0: no va y viene)   // a ~190 m, un poco más abajo que nosotros, sobre el río
  let farS = null, farCv = null, farTex = null, farC = null, farU = null; const _fp = new THREE.Vector3();
  function farHeli() {
    if (farS) return farS;
    farCv = document.createElement('canvas'); farCv.width = 256; farCv.height = 128;
    farTex = new THREE.CanvasTexture(farCv); farTex.minFilter = THREE.LinearFilter; farTex.generateMipmaps = false;
    farS = new THREE.Sprite(new THREE.SpriteMaterial({ map: farTex, transparent: true, depthTest: false, depthWrite: false }));
    farS.renderOrder = 1; farS.scale.set(22, 11, 1); dome.add(farS);
    const G = dirPx(FAR.px, FAR.py); farC = G.clone().multiplyScalar(FAR.D); farC.y = 10;   // más alto que nosotros: se recorta contra el cielo
    farU = new THREE.Vector3(G.x, 0, G.z).normalize().cross(new THREE.Vector3(0, 1, 0)).normalize();   // de costado respecto de donde lo vemos
    return farS;
  }
  function paintFar(face, dist) {
    const g = farCv.getContext('2d'), W = 256, H = 128, t = simT; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    const fog = clamp(dist / 4000, 0, .6), mix = (c) => { const n = parseInt(c.slice(1), 16), r = n >> 16, gg = n >> 8 & 255, b = n & 255, k = fog; return `rgb(${r + (186 - r) * k | 0},${gg + (190 - gg) * k | 0},${b + (194 - b) * k | 0})`; };
    g.translate(W / 2, H / 2 + 8); g.scale(face, 1); g.rotate(.07);                       // nariz un poco abajo, como cuando avanza
    const body = mix('#3b3f39'), dark = mix('#262925'), glass = mix('#4c5a63');
    // rotor principal: disco borroso + una pala que se nota por momentos
    g.fillStyle = `rgba(60,62,60,${.22 * (1 - fog)})`; g.beginPath(); g.ellipse(-4, -30, 84, 4.5, 0, 0, 6.3); g.fill();
    g.strokeStyle = `rgba(40,42,40,${.55 * (1 - fog * .8)})`; g.lineWidth = 2.2; const a = Math.cos(t * 31); g.beginPath(); g.moveTo(-4 - 84 * a, -30); g.lineTo(-4 + 84 * a, -30); g.stroke();
    g.fillStyle = dark; g.fillRect(-7, -32, 6, 8);                                         // eje
    // cola: botalón que se afina, deriva y rotor de cola
    g.fillStyle = body; g.beginPath(); g.moveTo(-20, -18); g.lineTo(-100, -14); g.lineTo(-100, -8); g.lineTo(-20, -2); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-92, -14); g.lineTo(-104, -34); g.lineTo(-110, -34); g.lineTo(-104, -9); g.closePath(); g.fill();
    g.fillStyle = `rgba(50,52,50,${.35 * (1 - fog)})`; g.beginPath(); g.arc(-106, -24, 13, 0, 6.3); g.fill();
    g.fillStyle = body; g.fillRect(-98, -6, 14, 3);                                        // estabilizador
    // fuselaje con cabina escalonada (dos asientos), alas cortas con lanzadores, ruedas
    g.beginPath(); g.moveTo(-26, -22); g.lineTo(14, -26); g.quadraticCurveTo(44, -24, 62, -8); g.lineTo(58, 2); g.lineTo(-10, 6); g.lineTo(-30, 0); g.closePath(); g.fill();
    g.fillStyle = glass; g.beginPath(); g.moveTo(16, -25); g.lineTo(34, -22); g.lineTo(50, -10); g.lineTo(30, -12); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-2, -26); g.lineTo(14, -26); g.lineTo(24, -14); g.lineTo(2, -16); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,' + (.18 * (1 - fog)) + ')'; g.fillRect(20, -22, 10, 2);
    g.fillStyle = dark; g.fillRect(-14, -6, 30, 4); g.fillRect(-12, -3, 12, 7); g.fillRect(4, -3, 12, 7);   // ala y pods
    g.fillRect(58, 0, 10, 3);                                                              // cañón
    g.beginPath(); g.arc(30, 10, 3.5, 0, 6.3); g.arc(-6, 10, 3.5, 0, 6.3); g.fill(); g.fillRect(-108, -6, 6, 4);
    if ((t * 1.3) % 1 < .12) { g.fillStyle = 'rgba(255,60,40,.95)'; g.beginPath(); g.arc(-8, 7, 3.5, 0, 6.3); g.fill(); }   // luz que titila
    farTex.needsUpdate = true;
  }
  // estado del helicóptero lejano: vivo, cayendo (le pegaron) o caído (vuelve a aparecer a los 25 s)
  const FAR_ID = 90, FAR_NAME = 'Helicóptero enemigo (quieto en el aire, a lo lejos)';
  let farDead = null, farD0 = null, farV0 = null, farGone = false, farSpin = 0;
  function farAlivePos(out) { const ph = simT * FAR.w; farHeli(); out.copy(farC).addScaledVector(farU, FAR.A * Math.sin(ph)); out.y += Math.sin(simT * .7) * .6; return out; }
  function farPos(out) {
    if (farDead == null) return farAlivePos(out);
    const dt = simT - farDead; return out.copy(farD0).addScaledVector(farV0, dt).add(new THREE.Vector3(0, -4.9 * dt * dt, 0));
  }
  const FARTGT = { far: true, air: true, get P() { return farPos(new THREE.Vector3()); }, follow: () => farPos(new THREE.Vector3()) };
  function farKill() {
    if (farDead != null) return; farD0 = farAlivePos(new THREE.Vector3()); const ph = simT * FAR.w;
    farV0 = farU.clone().multiplyScalar(FAR.A * FAR.w * Math.cos(ph)); farV0.y = 2; farDead = simT; farGone = false;
    if (typeof toast === 'function') toast('¡Derribaste el helicóptero enemigo!', 2400);
  }
  function drawFarHeli() {
    const s = farHeli(); if (capMode) { s.visible = false; return; }
    if (farDead != null && simT - farDead > 25) { farDead = null; farGone = false; s.material.rotation = 0; }   // vuelve otro
    if (farGone) { s.visible = false; return; }
    farPos(_fp); const falling = farDead != null;
    if (falling) {   // cae girando, con humo negro y fuego, hasta el piso o el agua
      const dt = simT - farDead; farSpin = dt * (2 + dt * 1.5); s.material.rotation = farSpin;
      if (Math.random() < .6 * speed) puff(_fp.clone(), 'dark', 2, rnd(9, 16), rnd(4, 7), 1.5, .6);
      if (Math.random() < .5 * speed) fires.push({ P: _fp.clone(), t0: simT, life: rnd(.25, .5), r0: 1.5, r1: 3 });
      const gy = -ALT + 1; if (_fp.y <= gy) { _fp.y = gy; farGone = true; s.visible = false; impact({ obj: null, P: _fp.clone() }, 'misil'); return; }
    }
    s.position.copy(_fp);
    const p = proj(_fp, {}); if (!p) { s.visible = false; return; }
    const ph = simT * FAR.w, face = falling || !FAR.A ? 1 : Math.cos(ph) >= 0 ? 1 : -1;
    const q = proj(_pv2.copy(_fp).addScaledVector(farU, 10), {}), right = q ? (q.x > p.x ? 1 : -1) : 1;
    s.visible = true; s.material.opacity = seen(_fp, 8); paintFar(face * right, _fp.length());
  }
  const _pv2 = new THREE.Vector3();
  function drawShips() {
    for (const o of OBJ) { if (o.cls !== 'barco' || o.sunk == null || !o.patch) continue; const k = clamp((simT - o.sunk - .4) / 4, 0, 1); if (k <= 0) continue; const C = boxCorners(o); if (!C) continue;
      const [a, b, c] = C, w = o.patch.width, h = o.patch.height;
      gx.save(); gx.setTransform((b.x - a.x) / w, (b.y - a.y) / w, (c.x - a.x) / h, (c.y - a.y) / h, a.x, a.y);
      // primero baja la popa: el agua sube más de un lado
      gx.beginPath(); const e = k * k * (3 - 2 * k);
      gx.moveTo(0, h); gx.lineTo(0, h * (1 - clamp(e * 1.6, 0, 1))); gx.lineTo(w, h * (1 - clamp(e * 1.6 - .5, 0, 1))); gx.lineTo(w, h); gx.closePath(); gx.clip();
      gx.drawImage(o.patch, 0, 0); gx.restore();
      if (k > 0 && k < 1) { const m = proj(o.P); if (m) { const r = Math.max(2, (b.x - a.x) * .5); gx.globalAlpha = .35 * (1 - k * .5); gx.drawImage(SMOKE[0], m.x - r, m.y - r * .35, r * 2, r * .7); gx.globalAlpha = 1; } }
    }
  }

  // ---------- dibujo de efectos
  let VISK = 1;   // cuánto se ve lo que se está dibujando (lo tapan los edificios de adelante)
  function sprite(img, x, y, r, a, op) { a *= VISK; if (r < .4 || a <= .004) return; gx.globalAlpha = Math.min(1, a); if (op) gx.globalCompositeOperation = op; gx.drawImage(img, x - r, y - r, r * 2, r * 2); if (op) gx.globalCompositeOperation = 'source-over'; }
  const tmp = {};
  // ---------- el humo y las explosiones de la capa de efectos no tapan a nuestro helicóptero: se borra su silueta de esa capa
  const hmC = document.createElement('canvas'); hmC.width = 180; hmC.height = 160; const hmG = hmC.getContext('2d', { willReadFrequently: true }); let hmFor = null;
  const _h0 = new THREE.Vector3(), _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3();
  function heliScr(v, x, row) { heli.localToWorld(v.set(x - VW / 2, VH / 2 - row, 0)).project(camera); return { x: (v.x + 1) / 2 * SW, y: (1 - v.y) / 2 * SH, ok: v.z < 1 }; }
  function maskHeli() {
    if (!CFG.heli || fpOn || !curBM || !heli.visible) return;
    if (hmFor !== curBM) {   // silueta del cuadro actual (1/4 de tamaño, con la misma llave de color que usa el juego)
      hmG.clearRect(0, 0, 180, 160); hmG.drawImage(curBM, 0, 0, 720, 640, 0, 0, 180, 160);
      const im = hmG.getImageData(0, 0, 180, 160), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const m = (Math.min(d[i], d[i + 2]) - d[i + 1]) / 255, k = clamp((m - .14) / .28, 0, 1); d[i + 3] = (1 - k * k * (3 - 2 * k)) * 255; d[i] = d[i + 1] = d[i + 2] = 0; }
      hmG.putImageData(im, 0, 0); hmFor = curBM;
    }
    heli.updateMatrixWorld(true);
    const P0 = heliScr(_h0, 0, 640), PX = heliScr(_h1, 720, 640), PY = heliScr(_h2, 0, 1280); if (!P0.ok || !PX.ok || !PY.ok) return;
    gx.save(); gx.globalCompositeOperation = 'destination-out'; gx.globalAlpha = 1;
    gx.setTransform((PX.x - P0.x) / 180, (PX.y - P0.y) / 180, (PY.x - P0.x) / 160, (PY.y - P0.y) / 160, P0.x, P0.y);
    gx.drawImage(hmC, 0, 0); gx.restore();
  }
  function drawFX() {
    gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, SW, SH);
    focal = capMode ? SW / Math.PI : SH / 2 / Math.tan(vfov() * D2R / 2);
    // marcas de quemado
    for (const s of scorch) { const p = proj(s.P, tmp); if (!p) continue; const r = focal * s.r / p.z; gx.globalAlpha = .6; gx.drawImage(SCORCH, p.x - r, p.y - r * .5, r * 2, r); }
    for (const h of holes) { const p = proj(h.P, tmp); if (!p) continue; const r = focal * h.r / p.z, age = simT - h.t0; if (r < .4) continue;
      gx.globalAlpha = Math.min(1, age * 6); gx.drawImage(HOLE, p.x - r, p.y - r, r * 2, r * 2);
      if (age < 14) { const fl = .55 + .45 * Math.sin(age * 13 + h.seed) * Math.sin(age * 7.3 + h.seed * 2); sprite(GLOW, p.x, p.y + r * .2, r * 1.1, (1 - age / 14) * .55 * fl, 'lighter'); sprite(FIRE, p.x, p.y, r * .55, (1 - age / 14) * .8 * fl, 'lighter'); } }   // brasas en el borde del boquete
    gx.globalAlpha = 1;
    drawShips(); drawTowers(); drawBridge(); drawFarHeli();
    // todo lo demás, de lejos a cerca
    const L = [];
    for (const f of puffs) { const age = simT - f.t0; if (age < 0) continue; const p = proj(f.P); if (p) L.push([p.z, 0, f, p, age]); }
    for (const f of fires) { const age = simT - f.t0; if (age < 0) continue; const p = proj(f.P); if (p) L.push([p.z - 3, 1, f, p, age]); }
    for (const r of rockets) if (!r.done) { const p = proj(r.P); if (p) L.push([p.z - 1, 2, r, p]); }
    L.sort((a, b) => b[0] - a[0]);
    for (const [z, t, o, p, age] of L) {
      if (t === 0) { const k = age / o.life, rm = o.r0 + (o.r1 - o.r0) * (1 - (1 - k) ** 2), r = focal * rm / z;
        const a = o.a0 * (1 - k) ** 1.5 * Math.min(1, age * 8 + .25) * seen(o.P, rm * .8); if (a <= .004) continue;   // lo que queda detrás de un edificio no se ve
        const img = o.kind === 'dark' ? SMOKE[o.sp] : SMOKE[o.sp];
        if (o.kind === 'dark') { gx.filter = 'none'; gx.globalAlpha = a; gx.save(); gx.translate(p.x, p.y); gx.rotate(o.rot); gx.drawImage(DARK[o.sp], -r, -r, r * 2, r * 2); gx.restore(); }
        else if (o.kind === 'dust') sprite(DUST[o.sp], p.x, p.y, r, a);
        else sprite(img, p.x, p.y, r, a * (o.kind === 'spray' ? 1 : .9)); }
      else if (t === 1) { VISK = seen(o.P, o.ball ? o.r0 : o.r0 * .6); if (VISK <= 0) { VISK = 1; continue; }
        if (o.ball) { const k = age / o.life, r = focal * (o.r0 + (o.r1 - o.r0) * Math.sqrt(k)) / z, a = (1 - k) ** 1.1 * VISK;   // bola de fuego con textura, que se oscurece al apagarse
          if (a > .01 && r > .4) { gx.save(); gx.translate(p.x, p.y); gx.rotate(o.rot || 0); gx.globalAlpha = Math.min(1, a); gx.filter = k > .5 ? `brightness(${1.4 - k})` : 'none'; gx.drawImage(FBALL[o.sp || 0], -r, -r, r * 2, r * 2); gx.filter = 'none'; gx.restore(); }
          if (k < .35) sprite(GLOW, p.x, p.y, r * .7, (1 - k / .35) * .8, 'lighter'); }
        else { const k = age / o.life, fl = .75 + .25 * Math.sin(age * 23 + o.P.x) * Math.sin(age * 17), r = focal * o.r0 * (1 - k * .6) * fl / z;
          for (let i = 0; i < 3; i++) { const yy = p.y - r * (.25 + i * .45) * (1 + .2 * Math.sin(age * 9 + i)); sprite(FIRE, p.x + Math.sin(age * 11 + i * 2) * r * .15, yy, r * (1 - i * .25), (1 - k) * (.9 - i * .2), 'lighter'); }
          sprite(GLOW, p.x, p.y - r * .4, r * 2.2, .25 * (1 - k), 'lighter'); } VISK = 1; }
      else if (seen(o.P, 0) > 0) drawRocket(o, p);
    }
    gx.globalAlpha = 1;
    // trazadoras del cañón
    gx.globalCompositeOperation = 'lighter';
    for (const b of bullets) { if (b.done) continue; const k = (simT - b.t0) / b.dur, A = b.P0.clone().lerp(b.T, Math.max(0, k - .12)), B = b.P0.clone().lerp(b.T, k), pa = proj(A, {}), pb = proj(B, {}); if (!pa || !pb) continue;
      gx.strokeStyle = 'rgba(255,214,140,.9)'; gx.lineWidth = Math.max(1.2, focal * .25 / pb.z) * 1.3; gx.beginPath(); gx.moveTo(pa.x, pa.y); gx.lineTo(pb.x, pb.y); gx.stroke(); }
    for (const s of sparks) { const age = simT - s.t0; if (age < 0 || age > s.life) continue; const P = s.P.clone().addScaledVector(s.V, age); P.y -= 4.9 * age * age * (s.deb || s.drop ? 1.6 : 1); if (P.length() > depthAt(P) * 1.03 + 4) continue; const p = proj(P, tmp); if (!p) continue;
      if (s.deb) { gx.globalCompositeOperation = 'source-over'; const z = Math.max(1, focal * s.s / p.z), a = 1 - age / s.life; gx.globalAlpha = Math.min(1, a * 1.5); gx.fillStyle = '#211d19'; gx.save(); gx.translate(p.x, p.y); gx.rotate(s.rot + age * 7); gx.fillRect(-z / 2, -z / 3, z, z * .66); gx.restore(); gx.globalCompositeOperation = 'lighter'; continue; }   // un pedazo de pared que vuela
      if (s.drop) { gx.globalCompositeOperation = 'source-over'; const z = Math.max(.8, focal * .35 / p.z); gx.globalAlpha = .75 * (1 - age / s.life); gx.fillStyle = '#eef3f5'; gx.fillRect(p.x - z / 2, p.y - z, z, z * 2); gx.globalCompositeOperation = 'lighter'; continue; }   // gota de agua
      const r = Math.max(.8, focal * .5 / p.z); sprite(GLOW, p.x, p.y, r * 2.4, 1 - age / s.life); }
    for (const f of flashes) { const age = simT - f.t0; if (age < 0 || age > f.life) continue; const p = proj(f.P, tmp); if (!p) continue; const r = focal * f.r / p.z; VISK = seen(f.P, f.r * .3); sprite(GLOW, p.x, p.y, r * 2, 1 - age / f.life); VISK = 1; }
    gx.globalCompositeOperation = 'source-over';
    for (const g of rings) { const age = simT - g.t0; if (age > g.life) continue; const p = proj(g.P, tmp); if (!p) continue; const r = focal * g.r * (.3 + age / g.life) / p.z; gx.globalAlpha = .4 * (1 - age / g.life); gx.strokeStyle = '#e8eef0'; gx.lineWidth = Math.max(1, r * .08); gx.beginPath(); gx.ellipse(p.x, p.y, r, r * .3, 0, 0, 6.283); gx.stroke(); }
    gx.globalAlpha = 1; maskDoor();
  }
  const DARK = [0, 1, 2].map(k => mkTex(64, (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 2.5 + k * 5, y * 2.5 + k), a = clamp((1 - r) * 1.5, 0, 1) ** 1.4 * (.6 + .6 * n); const sh = 38 + 50 * (-y * .5 + .5) * n; return [sh, sh * .97, sh * .93, 255 * clamp(a, 0, 1)]; }));
  const DUST = [0, 1, 2].map(k => mkTex(64, (x, y) => { const r = Math.hypot(x, y), n = fbm(x * 3 + k * 4, y * 3), a = clamp((1 - r) * 1.4, 0, 1) ** 1.5 * (.5 + .7 * n); return [165, 150, 130, 255 * clamp(a, 0, 1)]; }));
  function drawRocket(r, p) {
    const d = r.V.clone().normalize(), L = r.kind === 'misil' ? 1.6 : 1.4, A = r.P.clone().addScaledVector(d, -L), B = r.P.clone().addScaledVector(d, L), pa = proj(A, {}), pb = proj(B, {}); if (!pa || !pb) return;
    const w = Math.max(1.1, focal * (r.kind === 'misil' ? .18 : .07) / p.z);
    gx.globalAlpha = 1; gx.lineCap = 'round'; gx.strokeStyle = '#8f9493'; gx.lineWidth = w; gx.beginPath(); gx.moveTo(pa.x, pa.y); gx.lineTo(pb.x, pb.y); gx.stroke();
    gx.strokeStyle = '#c9cdcb'; gx.lineWidth = w * .4; gx.beginPath(); gx.moveTo(pa.x, pa.y - w * .2); gx.lineTo(pb.x, pb.y - w * .2); gx.stroke();
    const fr = Math.max(1.8, focal * .45 / pa.z) * (.85 + .3 * Math.random());
    sprite(GLOW, pa.x, pa.y, fr * 3, .55, 'lighter'); sprite(FIRE, pa.x, pa.y, fr, 1, 'lighter'); sprite(GLOW, pa.x, pa.y, fr * .7, 1, 'lighter');
  }
  function cleanup() {
    const t = simT;
    for (const A of [puffs, fires, flashes, sparks, rings]) for (let i = A.length - 1; i >= 0; i--) if (t - A[i].t0 > (A[i].life || 1) + .1) A.splice(i, 1);
    for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].done && t - rockets[i].t0 > 30) rockets.splice(i, 1);
    // los fuegos que siguen encendidos largan humo
    for (const f of fires) if (f.burn && Math.random() < .35 * speed) puff(f.P.clone().add(new THREE.Vector3(rnd(-2, 2), 3, rnd(-2, 2))), 'dark', 3 * (f.big || 1), rnd(14, 24) * Math.sqrt(f.big || 1), rnd(7, 11), rnd(5, 9) * Math.sqrt(f.big || 1), .4 * (1 - (t - f.t0) / f.life));
  }
  function stepPuffs(dt) { for (const f of puffs) { if (f.grav) f.V.y -= 9.8 * dt; f.P.addScaledVector(f.V, dt); f.P.addScaledVector(WIND, dt * (f.kind === 'trail' ? .5 : f.grav ? .3 : 1)); f.V.multiplyScalar(1 - dt * .3); } }

  // ---------- radar y marcas
  let radarOn = true, lock = null;
  function visible() { const R = []; for (const o of OBJ) { if (o.cls === 'rio' && o.sunk) continue; if (o.cls === 'barco' && o.sunk != null && simT - o.sunk > 4) continue; const p = proj(o.P, {}); if (!p || p.x < 0 || p.y < 0 || p.x > SW || p.y > SH) continue; R.push({ o, p }); } return R; }
  function drawRadar() { if (VMIS.on) return;   // durante el video no hay marcas

    const g = go_; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ov.width, ov.height); if (!radarOn || state === 'idle') return;
    const s = DPR;   // (sin radar: sólo las marcas sobre lo que se ve)
    // marcas suaves sobre lo que se ve y el blanco fijado (lo más cerca del centro)
    const V = visible(); let best = null, bd = 1e9;
    for (const v of V) { if (v.o.cls === 'rio' || v.o.cls === 'avenida') continue; const d = Math.hypot(v.p.x - SW / 2, v.p.y - SH * .45); if (d < bd) { bd = d; best = v; }
      g.strokeStyle = 'rgba(140,255,200,.55)'; g.lineWidth = 1.2 * s; g.beginPath(); const m = 4 * s; g.moveTo(v.p.x, v.p.y - m); g.lineTo(v.p.x + m, v.p.y); g.lineTo(v.p.x, v.p.y + m); g.lineTo(v.p.x - m, v.p.y); g.closePath(); g.stroke(); }
    lock = best;
    if (best) { const C = boxCorners(best.o), w = C ? Math.max(14 * s, Math.abs(C[1].x - C[0].x) + 8 * s) : 26 * s, h = C ? Math.max(14 * s, Math.abs(C[2].y - C[0].y) + 8 * s) : 26 * s, x = best.p.x - w / 2, y = best.p.y - h / 2, k = 6 * s;
      g.strokeStyle = 'rgba(255,90,70,.95)'; g.lineWidth = 1.6 * s; g.beginPath();
      g.moveTo(x, y + k); g.lineTo(x, y); g.lineTo(x + k, y); g.moveTo(x + w - k, y); g.lineTo(x + w, y); g.lineTo(x + w, y + k); g.moveTo(x + w, y + h - k); g.lineTo(x + w, y + h); g.lineTo(x + w - k, y + h); g.moveTo(x + k, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - k); g.stroke();
      const lab = 'FIJADO · ' + best.o.name + ' · ' + (best.o.dist >= 1000 ? (best.o.dist / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(best.o.dist) + ' m');
      g.font = `600 ${10.5 * s}px system-ui`; const tw2 = g.measureText(lab).width; g.fillStyle = 'rgba(120,20,10,.75)'; g.fillRect(x, y - 16 * s, tw2 + 10 * s, 14 * s); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(lab, x + 5 * s, y - 5 * s); }
  }

  // ---------- sonido: rotor (audio del video), lanzamiento, explosión (con demora por la distancia), cañón
  const Snd = (() => { let ac = null, master = null; const init = () => { if (ac) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.connect(ac.destination); } catch (e) { } };
    const noise = (dur, f0, f1, g0, type) => { if (!ac) return; const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(f0, ac.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), ac.currentTime + dur); const g = ac.createGain(); g.gain.setValueAtTime(g0, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + dur); s.connect(f); f.connect(g); g.connect(master); s.start(); };
    return { init, get ac() { return ac; }, setVol(v) { if (master) master.gain.value = v; },
      launch(k) { init(); noise(k === 'misil' ? 1.6 : 1.1, 3000, 500, .35, 'bandpass'); },
      gun() { init(); noise(.08, 1800, 600, .25); },
      boom(P, big) { init(); const d = P.length(), delay = Math.min(6, d / 340) * 1000 / Math.max(.2, speed); setTimeout(() => noise(2.6 * (big || 1), 260, 40, Math.min(1, 1.2 * (big || 1) * Math.max(.25, 1 - d / 9000))), delay); } };
  })();

  // ---------- disparar a un blanco
  // ---------- profundidad de la foto (aproximada): el piso a su distancia real y, delante, cada edificio marcado a la distancia de su base.
  // Sirve para que el cohete pegue en la superficie que se ve (la fachada, no el piso de atrás) y para tapar el humo y el fuego que quedan detrás de algo.
  const DG = 512, DS = PW / DG; let DEP = null, WAT = null;
  const waterImg = new Image(); waterImg.src = window.__WATER || 'water.png';
  function buildDepth() {
    if (DEP) return true; if (!OBJ.length || !panoImg.naturalWidth) return false;
    const c = document.createElement('canvas'); c.width = c.height = DG; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(panoImg, 0, 0, DG, DG); const px = g.getImageData(0, 0, DG, DG).data;
    const D = new Float32Array(DG * DG);
    for (let j = 0; j < DG; j++) for (let i = 0; i < DG; i++) { const d = dirPx((i + .5) * DS, (j + .5) * DS), lat = Math.asin(clamp(d.y, -1, 1)) / D2R, cl = Math.hypot(d.x, d.z); D[j * DG + i] = lat < -.3 ? Math.min(9000, horiz(lat) / Math.max(.05, cl)) : 9000; }
    for (const o of OBJ) { if (/rio|avenida|nube|laguna|parque|barco/.test(o.cls)) continue;
      const [x0, y0, x1, y1] = o.box, base = pointPx((x0 + x1) / 2, y1).length();
      for (let j = Math.max(0, Math.floor(y0 / DS)); j <= Math.min(DG - 1, Math.floor(y1 / DS)); j++) for (let i = Math.max(0, Math.floor(x0 / DS)); i <= Math.min(DG - 1, Math.floor(x1 / DS)); i++) {
        const k = j * DG + i; if (D[k] >= 9000) { const r = px[k * 4], gg = px[k * 4 + 1], b = px[k * 4 + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx > 150 && mx - mn < 26) continue; }   // cielo dentro del recuadro: no es edificio
        D[k] = Math.min(D[k], base); } }
    if (waterImg.naturalWidth) { const w = document.createElement('canvas'); w.width = w.height = DG; const wg = w.getContext('2d', { willReadFrequently: true }); wg.drawImage(waterImg, 0, 0, DG, DG); const wd = wg.getImageData(0, 0, DG, DG).data; WAT = new Uint8Array(DG * DG); for (let k = 0; k < DG * DG; k++) WAT[k] = wd[k * 4] > 128 ? 1 : 0; }
    DEP = D; return true;
  }
  const _dd = new THREE.Vector3();
  function cellOf(dir) { const p = pxDir(_dd.copy(dir).normalize(), 0); if (!p) return -1; const i = clamp(Math.floor(p[0] / DS), 0, DG - 1), j = clamp(Math.floor(p[1] / DS), 0, DG - 1); return j * DG + i; }
  function depthAt(dir) { if (!buildDepth()) return 9000; const k = cellOf(dir); return k < 0 ? 9000 : DEP[k]; }
  function waterAt(dir) { if (!buildDepth() || !WAT) return false; const k = cellOf(dir); return k >= 0 && WAT[k] === 1; }
  function groundAlong(dir) { _dd.copy(dir).normalize(); const lat = Math.asin(clamp(_dd.y, -1, 1)) / D2R; return lat < -.3 ? Math.min(9000, horiz(lat) / Math.max(.05, Math.hypot(_dd.x, _dd.z))) : 9000; }
  // ¿qué parte de algo que está en P (y mide r metros) se ve? 1 = todo, 0 = tapado por algo que está más cerca
  const _vo = [[0, 0, 0], [.5, 0, 0], [-.5, 0, 0], [0, .5, 0], [0, -.5, 0]], _vp = new THREE.Vector3();
  function seen(P, r) { if (!DEP) return 1; const L = P.length(), n = r > .5 ? 5 : 1; let v = 0;
    for (let i = 0; i < n; i++) { _vp.set(P.x + _vo[i][0] * r, P.y + _vo[i][1] * r, P.z + _vo[i][2] * r); const d = depthAt(_vp); if (d >= _vp.length() * .965 - 3) v++; } return v / n; }
  function targetObj(o) {
    if (/edificio|rascacielos/.test(o.cls) && buildDepth()) { const d = dirPx(o.cx, o.cy * .4 + o.box[3] * .6), L = depthAt(d); if (L < 9000) return { obj: o, P: d.multiplyScalar(L * .995) }; }   // en la fachada que se ve
    return { obj: o, P: o.P.clone() }; }
  function targetScreen(sx, sy) {   // un punto de la pantalla (en píxeles de la pantalla)
    if (farDead == null && farC) { const fp = proj(farAlivePos(new THREE.Vector3()), {}); if (fp && Math.hypot(fp.x - sx, fp.y - sy) < 28 * DPR) return FARTGT; }   // tocaste el helicóptero enemigo
    for (const v of visible()) { const C = boxCorners(v.o); if (!C || v.o.cls === 'rio' && false) continue; const x0 = Math.min(C[0].x, C[1].x, C[2].x) - 10 * DPR, x1 = Math.max(C[0].x, C[1].x, C[2].x) + 10 * DPR, y0 = Math.min(C[0].y, C[2].y) - 10 * DPR, y1 = Math.max(C[0].y, C[2].y) + 10 * DPR;
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && v.o.cls !== 'avenida') return targetObj(v.o); }
    const ndc = new THREE.Vector3(sx / SW * 2 - 1, -(sy / SH * 2 - 1), .5).unproject(camera).normalize(); const d = worldToDome(ndc).normalize();
    if (buildDepth()) { const L = depthAt(d); if (L < 9000) return { P: d.multiplyScalar(L * .995) }; }   // donde tocaste: la superficie que se ve ahí (fachada, techo, agua o piso)
    if (d.y < -.01) { const h = Math.min(9000, ALT / -d.y); return { P: d.multiplyScalar(h) }; }
    return { P: d.multiplyScalar(1200), air: true };
  }
  let side = 0;
  function fire(tgt, n, kind, every, opt) { n = clamp(n || 1, 1, kind === 'cañon' ? 500 : 80); kind = kind || 'cohete';
    if (kind === 'cañon') { gun(tgt, Math.max(5, n)); return; }
    for (let i = 0; i < n; i++) schedule(i * (every || .22), () => launch(tgt, kind, side++ % 2, opt)); }
  const jobs = []; function schedule(dt, fn) { jobs.push({ at: simT + dt, fn }); jobs.sort((a, b) => a.at - b.at); }

  // tocar la pantalla: dos cohetes ahí
  // (con "mirar con el dedo" activado en Configuración, arrastrar mueve la cámara dentro de la foto; tocar sin arrastrar sigue disparando)
  let down = null, dragging = false;
  cv.parentElement.style.touchAction = 'none';   // que arrastrar el dedo no mueva la página
  cv.parentElement.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#lbar,#ltype,#lmenu,#ltop')) return; down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now() }; dragging = false; });
  cv.parentElement.addEventListener('pointermove', e => {
    if (!down || state !== 'play') return;   // mirar con el dedo: siempre activado
    if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { dragging = true; tw = null; }
    if (!dragging) return; Watch.moved();
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight, dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
    const degX = fov / w, degY = VFOV(fov, w / h) / h;          // un dedo que cruza la pantalla gira lo que se ve
    yaw = ((yaw - dx * degX + 540) % 360) - 180; pitch = clamp(pitch + dy * degY, -89, 89);   // con el dedo no hay límites: se puede mirar a cualquier lado (fuera de la foto se ve oscuro)
  });
  // ---------- ESTADO preparado con el teclado de emojis: Claude lo analiza una vez y arma lo que va a pasar; cada toque en la pantalla lo ejecuta ahí
  let armed = null, preparing = false;
  let prepN = 0;
  async function prepare(seq) {
    seq = String(seq || '').trim(); if (!seq) { armed = null; return null; }
    const mySeq = ++prepN, prev = armed; preparing = true; armed = prev && (prev.pasos || prev.mirar) ? prev : null;   // mientras Claude lee, los toques usan lo que había toast('Claude está preparando ' + seq + '…', 30000);
    const S = await getS(); let r = null, why = '';
    if (S) { const prompt = `Juego en vivo: un helicóptero Apache a ${ALT} m sobre Buenos Aires dispara a la ciudad. El jugador PREPARA un estado con un teclado de emojis y después, cada vez que toca la pantalla, se ejecuta lo que vos prepares, centrado en el punto que tocó. El estado queda puesto: se repite en cada toque.
Cámara ahora: rumbo ${Math.round(yaw)}° (0 = centro de la foto, se puede girar unos ±90°), inclinación ${Math.round(pitch)}° (negativo = mirando hacia abajo), campo de visión ${Math.round(fov)}° (20 = mucho zoom, 120 = muy abierto). Lugares con nombre ('giro' = grados a girar para verlo): ${JSON.stringify(allList())}.
Emojis del teclado: ⬆️ ⬇️ ⬅️ ➡️ 🚀 ✖️ ⚡ 💥. Significados EXACTOS (respetalos; el orden importa y leé el conjunto entero): las FLECHAS MUEVEN LA CÁMARA (➡️ girar a la derecha, ⬅️ a la izquierda, ⬆️ levantar la mirada, ⬇️ bajarla; varias flechas iguales = más movimiento; vos decidís los grados, más o menos 20-30° de giro u 8-12° de inclinación por flecha); 🚀 = un misil; ✖️ = VARIAS VECES: repetir lo que está antes varias veces (🚀✖️ = el misil varias veces seguidas; cada ✖️ extra = más veces); ⚡ = VELOCIDAD: los misiles vuelan más rápido (cada ⚡ más rápido: poné "velocidad_misil" 2 a 6 en el disparo); 💥 = EXPLOSIÓN MÁS GRANDE (cada 💥 más grande: poné "explosion" 2 a 6 en el disparo).
Te mando la imagen de lo que el jugador ve ahora (360x640; abajo al centro está el helicóptero). Lugares con nombre que se ven (x,y en la imagen): ${JSON.stringify(visList())}.
Estado que preparó (leé TODOS los emojis, en orden, como un conjunto): "${seq}".
Respondé SOLO JSON: {"respuesta":"comentario troll corto y rioplatense para el chat","mirar":null o {"giro":grados (+ derecha, - izquierda),"inclinacion":grados relativos (+ arriba, - abajo),"zoom":campo de visión 20-120 o null} (se aplica apenas responde, por las flechas),"descripcion":"qué va a pasar en cada toque, en pocas palabras","pasos":[{"espera":segundos desde el paso anterior,"velocidad":cámara lenta del juego 0.1 a 1 (1 = normal; NO es el ⚡, dejalo en 1 salvo que tenga sentido),"ritmo":segundos entre disparo y disparo 0.03 a 2,"disparos":[{"dx":píxeles,"dy":píxeles,"arma":"misil"|"cohete"|"cañon","cantidad":número,"velocidad_misil":1 a 6 (1 = normal; solo con ⚡),"explosion":1 a 6 (1 = normal; solo con 💥)}]}]}
dx,dy = desplazamiento desde el punto tocado, en una pantalla de 360x640 (dx + derecha, dy + abajo). Límites: hasta 12 pasos, 30 disparos por paso, 80 misiles o cohetes por disparo, 500 tiros de cañón. Leé el conjunto entero y decidí vos. Si "pasos" viene vacío, los toques siguen haciendo lo que estaba preparado antes.`;
      const opts = { modelTier: 'default', cache: false }; try { const lim = S.limits ? await S.limits() : null; if (lim && lim.images) opts.images = [await frameBlob()]; } catch (e) { }   // también ve la imagen
      try { r = await Promise.race([S.json(prompt, opts), new Promise((_, no) => setTimeout(() => no(new Error('tardó más de 25 s')), 25000))]); } catch (e) { r = null; why = String(e && e.message || e).slice(0, 80); } }
    preparing = false; $('msg').classList.remove('on');
    if (mySeq !== prepN) return undefined;   // mandaste otra cosa mientras tanto
    const NP = normPasos(r), ok = NP.some(p => p.disparos.length); if (r && !r.mirar && NP[0] && NP[0].mirar) r.mirar = NP[0].mirar;
    const look = m => { if (m && typeof m === 'object' && (+m.giro || +m.inclinacion || +m.zoom)) lookTo(yaw + (+m.giro || 0), pitch + (+m.inclinacion || 0), +m.zoom || fov); };
    { const dm = !S ? 'No pude conectarme con Claude (sin acceso desde esta página)' : !r ? 'No me llegó respuesta' + (why ? ': ' + why : '') : !NP.some(p => p.disparos.length) && !r.mirar ? 'Respondí sin pasos ni cámara: ' + JSON.stringify(r).slice(0, 140) : ''; if (dm && window.Live && Live.comment) Live.comment('Claude', dm, 'claude'); }
    if (!r) { armed = prev; toast((S ? 'Claude no respondió' + (why ? ' (' + why + ')' : '') : 'Sin Claude') + ': no cambió nada, probá de nuevo', 3500); return armed; }
    if (r.respuesta && window.Live) Live.reply(String(r.respuesta).slice(0, 200));
    { const m = r.mirar && typeof r.mirar === 'object' ? r.mirar : null, nShots = NP.reduce((a, p) => a + p.disparos.reduce((b, d) => b + (d.cantidad || 1), 0), 0);
      const cam = m && (+m.giro || +m.inclinacion || +m.zoom) ? [+m.giro ? 'gira ' + Math.round(+m.giro) + '°' : '', +m.inclinacion ? 'inclina ' + Math.round(+m.inclinacion) + '°' : '', +m.zoom ? 'zoom ' + Math.round(+m.zoom) + '°' : ''].filter(Boolean).join(', ') : 'no mueve la cámara';
      if (window.Live && Live.comment && (ok || m)) Live.comment('Claude', 'Leí ' + seq + ' → al tocar: ' + cam + ' · ' + (ok ? '' + String(r.descripcion || nShots + ' disparos').slice(0, 80) : 'sin disparos nuevos'), 'claude'); }
    const mv = r.mirar && typeof r.mirar === 'object' && (+r.mirar.giro || +r.mirar.inclinacion || +r.mirar.zoom) ? r.mirar : null;   // nada se mueve hasta que tocás
    if (ok || mv) { armed = { seq, mirar: mv, pasos: ok ? NP.slice(0, 12) : prev && prev.pasos ? prev.pasos : null, descripcion: String(r.descripcion || seq).slice(0, 90) }; toast('Listo: ' + (ok ? armed.descripcion : 'mover la cámara') + '. Tocá la pantalla.', 3000); }
    else { armed = prev && (prev.pasos || prev.mirar) ? prev : null; toast('Claude no armó nada' + (armed ? ' · sigue: ' + armed.seq : ''), 2600); }
    return armed;
  }
  function execArmed(sx, sy) {
    if (armed.mirar) { const m = armed.mirar; lookTo(yaw + (+m.giro || 0), pitch + (+m.inclinacion || 0), +m.zoom || fov); }   // primero gira la cámara (si Claude lo decidió)
    if (!armed.pasos) return;
    let at = armed.mirar ? 1.3 : 0; const tp = (dx, dy) => targetScreen(clamp(sx + (+dx || 0) / 360 * SW, 0, SW), clamp(sy + (+dy || 0) / 640 * SH, 0, SH));
    for (const p of armed.pasos) { if (!p || typeof p !== 'object') continue; at += clamp(+p.espera || 0, 0, 20); const t1 = at;
      const D = Array.isArray(p.disparos) ? p.disparos.slice(0, 30) : [], every = isFinite(+p.ritmo) && +p.ritmo > 0 ? clamp(+p.ritmo, .03, 2) : 0;
      if (isFinite(+p.velocidad) && +p.velocidad > 0 && +p.velocidad < 1) setTimeout(() => { slowOn = true; rampTo(clamp(+p.velocidad, .1, 1), 300); }, t1 * 1000);
      let last = 0;
      for (const d of D) { const k = String(d.arma || 'misil').startsWith('ca') ? 'cañon' : d.arma === 'cohete' ? 'cohete' : 'misil', cnt = clamp(+d.cantidad || (k === 'cañon' ? 20 : 1), 1, k === 'cañon' ? 500 : 80), tg0 = armed.mirar ? null : tp(d.dx, d.dy), dd = d;
        setTimeout(() => { const tg = tg0 || tp(dd.dx, dd.dy); if (tg) fire(tg, cnt, k, every || undefined, { vel: +dd.velocidad_misil || +dd.vel || 1, exp: +dd.explosion || 1 }); }, t1 * 1000); last = Math.max(last, k === 'cañon' ? cnt * .08 : cnt * (every || .22) + 1); }
      at += last; }
    const t0 = performance.now(); const iv = setInterval(() => { if (performance.now() - t0 > 800 + at * 1000 && !rockets.some(x => !x.done)) { clearInterval(iv); release(); } }, 150);
  }
  const upH = e => { if (!down || state !== 'play') { down = null; return; } const d = Math.hypot(e.clientX - down.x, e.clientY - down.y), wasDrag = dragging; down = null; dragging = false; if (wasDrag || d > 12) return;
    const r = cv.getBoundingClientRect(), sx = (e.clientX - r.left) * DPR, sy = (e.clientY - r.top) * DPR;
    fire(targetScreen(sx, sy), 1, 'cohete'); };
  cv.parentElement.addEventListener('pointerup', upH);
  cv.parentElement.addEventListener('pointercancel', () => { down = null; dragging = false; });

  // ---------- cámara lenta (al escribir) y pausa
  let ramp = null, slowOn = false;
  function rampTo(to, ms) { ramp = { from: speed, to, t0: performance.now(), ms }; }
  function hold() { }   // al escribir el juego sigue igual: sin cámara lenta ni volumen más bajo
  function release() { if (!slowOn) return; if (document.activeElement === $('cmdIn') || ($('cmdIn').value || '').trim()) return; slowOn = false; rampTo(1, 1000); }
  let manual = false, vt = 0;
  function stepSpeed(dtReal) {
    if (ramp) { const k = clamp((performance.now() - ramp.t0) / ramp.ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; speed = ramp.from + (ramp.to - ramp.from) * e; if (k >= 1) ramp = null; }
    if (state !== 'play') { if (!video.paused) video.pause(); return; }
    if (speed < .0625) { if (!manual) { manual = true; vt = video.currentTime; video.pause(); } vt += dtReal * speed; if (vt > (video.duration || 8)) vt -= video.duration || 8; if (!video.seeking && Math.abs(video.currentTime - vt) > .04) video.currentTime = vt; }
    else { if (manual) { manual = false; } video.playbackRate = Math.max(.0625, speed); if (video.paused) { const me = video; me.play().catch(() => { me.muted = true; me.play().catch(() => { }); }); } }
    if (!teleOn) { video.volume = 1; Snd.setVol(1); }
  }

  // ---------- Claude: interpreta lo que escribís (mirar, disparar) y contesta en el chat como el único espectador (troll)
  let SAMPLE = null, sTried = false;
  async function getS() { if (SAMPLE || sTried) return SAMPLE; sTried = true; try { if (window.claude && claude.use) SAMPLE = await claude.use('sample'); } catch (e) { SAMPLE = null; } return SAMPLE; }
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const CLS_WORDS = [['parque', /parque|plaza|verde|cancha|arbol/], ['rio', /\brio\b|agua|riachuelo/], ['barco', /barco|buque|lancha|puerto/], ['rascacielos', /rascacielo|torre|madero|alto/], ['laguna', /laguna|lago/], ['edificio', /edificio|casa|blanco/], ['avenida', /avenida|calle/]];
  function findObj(t) {
    for (const o of OBJ) if (t.includes(norm(o.name)) && norm(o.name).length > 6) return o;
    for (const [c, re] of CLS_WORDS) if (re.test(t)) { let best = null, bd = 1e9; for (const o of OBJ) if (o.cls === c) { const d = Math.abs(((o.lon - yaw) % 360 + 540) % 360 - 180); if (d < bd) { bd = d; best = o; } } if (best) return best; }
    return null;
  }
  // "mirar a la derecha / izquierda / atrás / arriba / abajo / al parque / acercá…": se hace al instante, sin esperar a Claude
  function localLook(t) {
    if (!/mir|gir|dobl|volte|apunt|camara|ver |vista|acerc|alej|zoom|date vuelta|derech|izquierd/.test(t)) return false;
    const much = /mucho|todo|bien/.test(t), little = /un poco|poquito|apenas|un toque/.test(t), deg = (t.match(/(\d+)\s*(grados|°)/) || [])[1];
    let y = yaw, p = pitch, f = fov, did = false;
    if (/derech/.test(t)) { y += deg ? +deg : little ? 25 : much ? 100 : 60; did = true; }
    if (/izquierd/.test(t)) { y -= deg ? +deg : little ? 25 : much ? 100 : 60; did = true; }
    if (/atras|detras|date vuelta|vuelta|180/.test(t)) { y += (y >= 0 ? 180 : -180); did = true; }
    if (/arriba|cielo/.test(t)) { p += little ? 10 : 25; did = true; }
    if (/abajo|suelo|piso/.test(t)) { p -= little ? 10 : 25; did = true; }
    if (/acerc|zoom|mas cerca/.test(t)) { f *= little ? .8 : .55; did = true; }
    if (/alej|mas lejos|abrí|abri/.test(t)) { f /= little ? .8 : .55; did = true; }
    if (/adelante|frente|centro|normal/.test(t) && !did) { y = 0; p = -22; f = homeFov(); did = true; }
    const o = !/derech|izquierd|atras|arriba|abajo/.test(t) ? findObj(t) : null;
    if (o) { y = o.lon; p = clamp(o.lat - 3, -70, 5); if (!/acerc|alej|zoom/.test(t)) f = o.dist > 3000 ? 55 : o.dist > 1500 ? 70 : 85; did = true; }
    if (!did) return false;
    const y0 = yaw, p0 = pitch, f0 = fov; lookTo(y, p, f);
    if (limited) { const moved = tw && (Math.abs(tw.dy) > 2 || Math.abs(tw.p1 - p0) > 2 || Math.abs(tw.f1 - f0) > 2);    // si igual se puede mover algo, se mueve hasta el borde
      if (moved) return /derech/.test(t) ? 'girando a la derecha (hasta el borde de la foto)' : /izquierd/.test(t) ? 'girando a la izquierda (hasta el borde de la foto)' : 'moviendo la cámara (hasta el borde de la foto)';
      return /atras|detras|vuelta|180/.test(t) ? 'atrás no hay nada: la foto es de 180°' : 'ahí se termina la foto (es de 180°)'; } return o ? 'mirando: ' + o.name.toLowerCase() : 'girando la cámara';
  }
  function farEntry() { if (farDead != null) return null; const P = farAlivePos(new THREE.Vector3()), p = proj(P, {}); return { P, p }; }
  function visList() { const L = visible().map(v => ({ id: v.o.id, que: v.o.name, x: Math.round(v.p.x / SW * 360), y: Math.round(v.p.y / SH * 640), distancia_m: Math.round(v.o.dist) }));
    const f = farEntry(); if (f && f.p && f.p.x > 0 && f.p.x < SW && f.p.y > 0 && f.p.y < SH) L.push({ id: FAR_ID, que: FAR_NAME, x: Math.round(f.p.x / SW * 360), y: Math.round(f.p.y / SH * 640), distancia_m: Math.round(f.P.length()) });
    return L; }
  function allList() { const L = OBJ.map(o => ({ id: o.id, que: o.name, giro: Math.round(((o.lon - yaw) % 360 + 540) % 360 - 180), distancia_m: Math.round(o.dist) }));
    const f = farEntry(); if (f) { const lon = Math.atan2(f.P.x, -f.P.z) / D2R; L.push({ id: FAR_ID, que: FAR_NAME, giro: Math.round(((lon - yaw) % 360 + 540) % 360 - 180), distancia_m: Math.round(f.P.length()) }); }
    else L.push({ id: FAR_ID, que: 'Helicóptero enemigo: DERRIBADO (vuelve en unos segundos)', giro: 0, distancia_m: 0 });
    return L; }
  async function frameBlob() { const c = document.createElement('canvas'); c.width = 360; c.height = 640; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 360, 640); g.drawImage(fx, 0, 0, 360, 640); return await new Promise(r => c.toBlob(r, 'image/jpeg', .8)); }
  let busy = false;
  // ---------- Claude adivina a qué le querés tirar según cómo moviste la cámara y dónde te quedaste quieto (sin escribir)
  const Watch = (() => {
    const H = [], dwell = {}; let movedAt = performance.now(), pending = true, asking = false, lastP = null, retryAt = 0;   // al empezar también cuenta: si te quedás quieto, dispara
    function moved() { movedAt = performance.now(); pending = true; }
    setInterval(() => {
      if (state !== 'play') return; const now = performance.now();
      H.push({ t: now, yaw, pitch, fov }); while (H.length && now - H[0].t > 10000) H.shift();
      if (now - movedAt < 8000) for (const v of visible()) { const d = Math.hypot(v.p.x - SW / 2, v.p.y - SH * .45) / SW; if (d < .2) dwell[v.o.id] = (dwell[v.o.id] || 0) + .15 * (1 - d / .2); }   // cuánto tiempo pasó cada lugar cerca del centro
      const still = !lastP || (Math.abs(yaw - lastP.yaw) < .15 && Math.abs(pitch - lastP.pitch) < .15 && Math.abs(fov - lastP.fov) < .15); lastP = { yaw, pitch, fov };
      const typing = document.activeElement === $('cmdIn') || !!($('cmdIn').value || '').trim();
      if (!still && !tw && !typing) { movedAt = now; pending = true; }     // lo mueve el jugador (no un giro que pidió Claude)
      if (typing) { pending = false; movedAt = now; }                   // mientras escribís, Claude no hace nada: espera a que mandes
      if (retryAt && now > retryAt) { retryAt = 0; pending = true; }
      /* Claude ya no dispara solo: solo actúa cuando le mandás un mensaje */
    }, 150);
    async function ask() {
      asking = true; toast('Claude está viendo a qué le querés tirar…', 30000);
      const S = await getS(); if (!S) { asking = false; retryAt = performance.now() + 8000; toast('Claude no está disponible acá (abrilo desde claude.ai)', 3500); return; }
      const now = performance.now(), path = H.filter(h => now - h.t < 9000), step = Math.max(1, Math.floor(path.length / 12));
      const rec = path.filter((h, i) => i % step === 0).map(h => ({ hace_s: +((now - h.t) / 1000).toFixed(1), rumbo: Math.round(h.yaw), inclinacion: Math.round(h.pitch), zoom: Math.round(h.fov) }));
      let rev = 0; for (let i = 2; i < path.length; i++) { const a = path[i - 1].yaw - path[i - 2].yaw, b = path[i].yaw - path[i - 1].yaw; if (Math.abs(a) > .3 && Math.abs(b) > .3 && Math.sign(a) !== Math.sign(b)) rev++; }
      const dw = Object.entries(dwell).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, s]) => ({ id: +id, que: (OBJ.find(o => o.id === +id) || {}).name, segundos_cerca_del_centro: +s.toFixed(1) }));
      for (const k in dwell) delete dwell[k];
      const snap = { yaw, pitch, fov }, vis = visList();
      const prompt = `Sos el sistema de puntería de un juego: el jugador maneja un helicóptero de ataque sobre Buenos Aires (foto de 180°) y NO escribe nada: mueve la cámara arrastrando el dedo y se acaba de quedar quieto. Tenés que adivinar, por cómo se movió y dónde se quedó mirando, a qué le quiere disparar. Además sos el único espectador del vivo, un troll que comenta en chiste (rioplatense, corto, sin insultos fuertes).
Te mando la imagen de lo que ve ahora (360x640; el centro de lo que mira está en x=180, y≈290; abajo al centro está el helicóptero).
Recorrido de la cámara en los últimos segundos (de más viejo a más nuevo): ${JSON.stringify(rec)}. Cambios de dirección (ida y vuelta, como buscando algo): ${rev}.
Lugares que más tiempo estuvieron cerca del centro mientras se movía: ${JSON.stringify(dw)}.
Lugares con nombre que se ven ahora (x,y en la imagen): ${JSON.stringify(vis)}.
IMPORTANTE: si se quedó quieto es porque quiere disparar. Disparale SIEMPRE a lo que esté más cerca del centro de la imagen (o a lo que más tiempo estuvo cerca del centro). Solo poné \"disparar\":false si en el centro no hay absolutamente nada (cielo vacío).
Pistas: se quedó quieto apuntando a algo = le quiere tirar a eso (lo que está más cerca del centro, sobre todo si hizo zoom o corrigió la puntería con movimientos chicos). Si fue y volvió sobre algo, le interesa eso. Si solo pasea la vista rápido, o se quedó mirando el cielo o un lugar vacío, puede que no quiera disparar. Elegí el arma según el blanco: barcos o cosas chicas = cohetes o cañón; torres y edificios grandes = misiles. Si lo que mira no tiene nombre en la lista, usá "x","y" de ese punto de la imagen.
Respondé SOLO JSON: {"por_que":"en pocas palabras, a qué creés que le quiere tirar y por qué","disparar":true o false,"disparos":[{"id":número, o "x","y" en la imagen 360x640,"arma":"cohete"|"misil"|"cañon","cantidad":número}],"respuesta":"comentario troll corto (o \\"\\" si no hay nada que decir)"}`;
      let r = null;
      let err = '';
      try { const opts = { modelTier: 'default', cache: false }; try { const lim = S.limits ? await S.limits() : null; if (lim && lim.images) opts.images = [await frameBlob()]; } catch (e) { }
        r = await Promise.race([S.json(prompt, opts), new Promise((_, no) => setTimeout(() => no({ code: 'tardó demasiado' }), 40000))]); } catch (e) { r = null; err = (e && (e.code || e.message)) || 'error'; }
      asking = false; $('msg').classList.remove('on');
      if (!r) { retryAt = performance.now() + 6000; toast('Claude no respondió (' + err + '), reintento…', 3500); return; }
      if (state !== 'play') return;
      if (!r.disparar || !Array.isArray(r.disparos) || !r.disparos.length) toast('Claude no disparó' + (r.por_que ? ': ' + String(r.por_que).slice(0, 80) : ''), 3500);
      if (r.respuesta && window.Live) Live.reply(String(r.respuesta).slice(0, 200));
      if (!r.disparar) return;
      const names = [];
      for (const d of (Array.isArray(r.disparos) ? r.disparos : []).slice(0, 4)) {
        const k = String(d.arma || 'cohete').startsWith('ca') ? 'cañon' : d.arma === 'misil' ? 'misil' : 'cohete', cnt = clamp(+d.cantidad || (k === 'cañon' ? 20 : 2), 1, k === 'cañon' ? 200 : 30);
        const o = d.id ? OBJ.find(o => o.id === +d.id) : null; let tgt = o ? targetObj(o) : null;
        if (!tgt && isFinite(+d.x) && isFinite(+d.y)) {   // un punto de la imagen: se calcula con la cámara como estaba cuando se quedó quieto
          const cur = { yaw, pitch, fov }; yaw = snap.yaw; pitch = snap.pitch; fov = snap.fov; camera.fov = vfov(); camera.updateProjectionMatrix(); camera.rotation.y = -yaw * D2R; camera.rotation.x = pitch * D2R; camera.updateMatrixWorld(true);
          tgt = targetScreen(+d.x / 360 * SW, +d.y / 640 * SH); yaw = cur.yaw; pitch = cur.pitch; fov = cur.fov; camera.fov = vfov(); camera.updateProjectionMatrix(); camera.rotation.y = -yaw * D2R; camera.rotation.x = pitch * D2R; camera.updateMatrixWorld(true); }
        if (tgt) { fire(tgt, cnt, k); names.push(o ? o.name.toLowerCase() : 'ahí'); }
      }
      if (names.length) toast('Claude dispara → ' + names.join(', '), 1800);
    }
    return { moved, get asking() { return asking; } };
  })();
  // ---------- misil teledirigido: fade negro -> video -> fade negro -> vuelta al juego con el impacto en el parque
  let teleOn = false;
  function teleParque(t) {
    const P = OBJ.filter(o => o.cls === 'parque'); if (!P.length) return null;
    if (/parque/.test(t)) return findObj(t) || P[0];
    if (lock && lock.o && lock.o.cls === 'parque') return lock.o;
    let best = null, bd = 1e9; for (const o of P) { const q = proj(o.P); if (!q || q.x < 0 || q.x > SW || q.y < 0 || q.y > SH) continue; const d = Math.hypot(q.x - SW / 2, q.y - SH * .45); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  // ---------- VIDEO del misil desde el ala contra el helicóptero enemigo. Claude lo "mira" una vez (8 cuadros) y sabe qué pasa;
  //            lo reproduce solo cuando pedís esa acción. El primer cuadro es igual a la vista inicial: la cámara se acomoda y corta justo.
  const VMIS = { v: null, desc: null, asking: false, on: false };
  let VFIT = 0, vfitTw = null; const HOMEV916 = () => 2 * Math.atan(Math.tan(homeFov() * Math.PI / 360) / (9 / 16)) / D2R;
  function vfitTo(to, ms) { vfitTw = { a: VFIT, b: to, t0: performance.now(), ms }; }
  function stepVfit() { if (!vfitTw) return; const k = clamp((performance.now() - vfitTw.t0) / vfitTw.ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; VFIT = vfitTw.a + (vfitTw.b - vfitTw.a) * e; if (k >= 1) vfitTw = null; }
  try { VMIS.desc = localStorage.getItem('vmis_desc_v1'); } catch (e) { }
  const VMIS_FALLBACK = 'Video de 4 s: desde atrás de nuestro Apache, sobre el río de Puerto Madero, sale un misil del ala derecha, sube dejando humo blanco y le pega al helicóptero enemigo que está quieto en el cielo; explota en una bola de fuego con pedazos volando.';
  async function vmisLearn(S) {   // Claude mira los cuadros del video y describe qué pasa (se guarda)
    if (VMIS.desc || VMIS.asking || !S) return; VMIS.asking = true;
    try { const lim = S.limits ? await S.limits() : null; if (!lim || !lim.images) throw 0;
      const blob = await (await fetch(window.__VMISG || 'misil_heli_cuadros.jpg')).blob();
      const r = await S.json('Estos son 8 cuadros en orden (izquierda a derecha, arriba y abajo) de un video de 4 segundos de un juego: un helicóptero Apache sobre Buenos Aires. Miralos y describí con precisión qué acción pasa en el video (quién dispara, con qué, desde dónde, a qué le pega, cómo termina), para poder reconocer después cuándo un jugador pide hacer esa misma acción. Respondé SOLO JSON: {"descripcion":"..."}', { modelTier: 'default', cache: false, images: [blob] });
      if (r && r.descripcion) { VMIS.desc = String(r.descripcion).slice(0, 600); try { localStorage.setItem('vmis_desc_v1', VMIS.desc); } catch (e) { } }
    } catch (e) { } VMIS.asking = false;
  }
  function vmisEl() {
    if (VMIS.v) return VMIS.v; const v = document.createElement('video');
    v.src = window.__VMIS || 'misil_heli.mp4'; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:4;opacity:0;pointer-events:none;background:transparent';
    $('stage').appendChild(v); VMIS.v = v; return v;
  }
  function vmisUnlock() { const v = vmisEl(); if (VMIS.on) return; v.muted = false; v.play().then(() => { if (!VMIS.on) { v.pause(); v.currentTime = 0; } }).catch(() => { }); }   // dentro del toque de mandar: así después puede sonar
  function vmisView() {   // la vista del primer cuadro: la inicial (rumbo 0, -22°) con el zoom que hace falta para que el video "cover" coincida
    const W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight, a = W / H, va = 9 / 16;
    const f = a < va ? 2 * Math.atan(Math.tan(homeFov() * D2R / 2) * a / va) / D2R : homeFov(); return [0, -22, f];
  }
  function playVMis() {
    if (VMIS.on || teleOn) return; if (farDead != null) { toast('El helicóptero enemigo ya está derribado', 1800); return; }
    VMIS.on = true; const v = vmisEl(), [y0, p0, f0] = vmisView(); lookTo(y0, p0, f0, 900); vfitTo(1, 900);
    const m0 = video.muted, t0 = performance.now();
    const go = () => {
      if ((tw || vfitTw || v.readyState < 2) && performance.now() - t0 < 5000) return setTimeout(go, 50);
      v.pause(); v.currentTime = 0;
      const start = () => { v.style.transition = 'none'; v.style.opacity = 1; video.muted = true; Snd.setVol(0);   // corte: el primer cuadro es la misma imagen
        v.play().catch(() => { v.muted = true; v.play().catch(end); }); };
      if (v.seeking) v.onseeked = () => { v.onseeked = null; start(); }; else start();
      v.onended = end; v.onerror = end; setTimeout(end, 9000);
    };
    let done = false;
    const end = () => { if (done) return; done = true;
      // vuelta al juego: el enemigo ya explotó (sigue cayendo en llamas) y la cámara queda mirando hacia donde terminó el video
      const EP = farAlivePos(new THREE.Vector3()), EL = EP.length();
      tw = null; const r = fitView(Math.atan2(EP.x, -EP.z) / D2R, Math.asin(clamp(EP.y / EL, -1, 1)) / D2R - 9, 38); yaw = r[0]; pitch = r[1]; fov = r[2];   // como el final del video: la explosión arriba y la ciudad abajo
      farKill(); farGone = true;                                                     // el helicóptero ya está hecho pedazos: queda la explosión, el fuego y el humo
      impact({ obj: null, P: EP.clone(), air: true }, 'misil', 2.2); setTimeout(() => impact({ obj: null, P: EP.clone().add(new THREE.Vector3(4, -3, 2)), air: true }, 'misil', 1.6), 180);
      video.muted = m0; Snd.setVol(1); vfitTo(0, 1200);
      v.style.transition = 'opacity .45s'; v.style.opacity = 0; setTimeout(() => { v.pause(); v.currentTime = 0; VMIS.on = false; }, 500);
    };
    go();
  }
  function playTele(o) {
    teleOn = true; const st = $('stage'), bl = document.createElement('div'), v = document.createElement('video');
    bl.style.cssText = 'position:absolute;inset:0;z-index:5;background:#000;opacity:0;transition:opacity .45s;pointer-events:none';
    v.src = window.__TELE || 'tele.mp4'; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:4;opacity:0;transition:opacity .45s;pointer-events:none;background:#000';
    st.appendChild(v); st.appendChild(bl);
    // se "desbloquea" el video ahora (todavía dentro del toque) para que después pueda sonar en el celular
    v.play().then(() => { if (v.style.opacity !== '1') { v.pause(); v.currentTime = 0; } }).catch(() => { });
    const m0 = video.muted; let done = false;
    // sin transición: corte directo al video y corte directo de vuelta al juego
    const end = () => { if (done) return; done = true;
      v.pause(); v.remove(); bl.remove(); video.muted = m0; video.volume = 1; Snd.setVol(1);
      const r = fitView(o.lon, o.lat - 4, fov); tw = null; yaw = r[0]; pitch = r[1]; fov = r[2];
      impact({ obj: o, P: o.P.clone() }, 'misil'); setTimeout(() => impact({ obj: o, P: o.P.clone().add(new THREE.Vector3(30, 0, 20)) }, 'misil'), 120);
      teleOn = false;
    };
    // primero termina de girar la cámara hasta el parque, recién ahí arranca el video
    const t0 = performance.now(), go = () => {
      if (tw && performance.now() - t0 < 6000) return setTimeout(go, 100);
      setTimeout(() => {
        video.muted = true; video.volume = 0; Snd.setVol(0);      // se apaga el helicóptero
        v.style.transition = 'none'; v.style.opacity = 1;
        v.play().catch(() => { v.muted = true; v.play().catch(end); });
        v.onended = end; v.onerror = end; setTimeout(end, 40000);
      }, 300);
    };
    go();
    toast('Misil teledirigido al ' + o.name.toLowerCase(), 1600);
  }
  // ---------- vista en primera persona: adentro del helicóptero (video de la cabina), por la puerta (lo rosa) se ve la ciudad
  //            mirando a la derecha de donde mirabas. La cabina va en su propia capa encima de las explosiones, así el fuego y el humo
  //            sólo se ven por la puerta.
  let fpOn = false, fpSaved = null, cabR = null, cabMat = null, cabScene = null, cabCam = null;
  const cabCv = $('cab'), cabV = document.createElement('video');
  cabV.src = window.__CAB || 'cabina.mp4'; cabV.loop = true; cabV.muted = true; cabV.playsInline = true; cabV.setAttribute('playsinline', ''); cabV.preload = 'auto';
  function cabInit() {
    if (cabR) return; cabR = true;   // (va en el mismo WebGL que la ciudad: una segunda capa WebGL dejaba la pantalla en negro en el celular)
    const tex = new THREE.VideoTexture(cabV); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    cabMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { map: { value: tex }, sc: { value: new THREE.Vector2(1, 1) }, px: { value: new THREE.Vector2(1 / 720, 1 / 1280) } }, transparent: true, depthTest: false,
      vertexShader: 'varying vec2 vUv;uniform vec2 sc;void main(){vUv=(uv-0.5)*sc+0.5;gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader: 'precision highp float;uniform sampler2D map;uniform vec2 px;varying vec2 vUv;float keyA(vec3 c){float m=min(c.r,c.b)-c.g;return 1.0-smoothstep(0.14,0.42,m);}'
        + 'void main(){vec3 acc=vec3(0.0);float aa=0.0;for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){float w=(i==0?2.0:1.0)*(j==0?2.0:1.0);vec3 c=texture2D(map,vUv+vec2(float(i),float(j))*px).rgb;float a=keyA(c);float lim=c.g+0.03;c=vec3(min(c.r,lim),c.g,min(c.b,lim));acc+=c*a*w;aa+=a*w;}}'
        + 'float a=aa/16.0;if(a<0.003){gl_FragColor=vec4(0.0);return;}gl_FragColor=vec4(acc/16.0,a);}' });
    cabScene = new THREE.Scene(); cabCam = new THREE.Camera(); cabScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cabMat));
  }
  function drawCab() {
    if (!cabMat) return; const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    const va = 720 / 1280, sa = w / h; cabMat.uniforms.sc.value.set(sa > va ? 1 : sa / va, sa > va ? va / sa : 1);     // como "cover": llena la pantalla sin deformar
  }
  // las explosiones y el humo (capa 2D de encima) sólo se ven por la puerta de la cabina
  const doorImg = new Image(); doorImg.src = window.__PUERTA || 'cabina_puerta.png';
  function maskDoor() {
    if (!fpOn || !CFG.heli || capMode || !doorImg.complete || !doorImg.naturalWidth) return; const sc = Math.max(SW / 720, SH / 1280), w = 720 * sc, h = 1280 * sc;
    gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalCompositeOperation = 'destination-in'; gx.drawImage(doorImg, (SW - w) / 2, (SH - h) / 2, w, h); gx.globalCompositeOperation = 'source-over';
  }
  function enterFP() {
    if (fpOn) return 'ya estás adentro'; cabInit(); fpOn = true; fpSaved = { yaw, pitch, fov }; 
    cabV.muted = false; cabV.currentTime = 0; cabV.play().catch(() => { cabV.muted = true; cabV.play().catch(() => { }); }); video.muted = true;      // se escucha la cabina, no el rotor de afuera
    const r = fitView(yaw + 90, -8, 80); tw = null; yaw = r[0]; pitch = r[1]; fov = r[2]; return 'vista en primera persona';   // directo, sin girar
  }
  function exitFP() {
    if (!fpOn) return 'ya estás en vista normal'; fpOn = false; cabV.pause(); video.muted = false;
    tw = null; yaw = fpSaved.yaw; pitch = fpSaved.pitch; fov = fpSaved.fov; return 'vista normal';
  }
  // Claude lee la orden y la imagen de lo que se ve, y decide todo: cámara, primera persona, misil teledirigido y disparos, en pasos con tiempos
  // la respuesta de Claude a veces viene con otros nombres o formas: se acomoda para que lo que pidió se ejecute igual
  function normPasos(r) {
    if (!r || typeof r !== 'object') return [];
    let P = r.pasos || r.steps || r.acciones || r.plan || null;
    if (P && !Array.isArray(P) && typeof P === 'object') P = P.pasos || [P];
    if (!Array.isArray(P)) P = (r.disparos || r.disparo || r.mirar) ? [{ mirar: r.mirar, disparos: r.disparos || r.disparo, ritmo: r.ritmo, velocidad: r.velocidad }] : [];
    return P.filter(p => p && typeof p === 'object').slice(0, 20).map(p => {
      let D = p.disparos || p.disparo || p.shots || p.tiros || [];
      if (!Array.isArray(D)) D = typeof D === 'object' ? [D] : [];
      D = D.filter(d => d && typeof d === 'object').map(d => {
        const ob = d.objetivo != null ? d.objetivo : d.blanco; let id = d.id != null ? d.id : ob && typeof ob === 'object' ? ob.id : ob;
        id = parseInt(id); if (id !== FAR_ID && !OBJ.find(o => o.id === id)) id = null;
        const a = String(d.arma || d.tipo || '').toLowerCase(), arma = /ca[nñ]|bala|ametr|🔫/.test(a) ? 'cañon' : /cohet/.test(a) ? 'cohete' : /mis|🚀|💣|bomba/.test(a) ? 'misil' : (a ? 'cohete' : '');
        return Object.assign({}, d, { id, arma, cantidad: parseInt(d.cantidad != null ? d.cantidad : d.n) || 0 }); });
      return Object.assign({}, p, { disparos: D }); });
  }
  async function runClaude(S, text) {
    busy = true; toast('Claude está leyendo tu orden…', 30000);
    const prompt = `Sos dos cosas a la vez en un juego en vivo: (1) el sistema que interpreta las órdenes del jugador y (2) el ÚNICO espectador del vivo, un troll que se burla en chiste de lo que escribe el jugador (gastadas, ironía, sin insultos fuertes).
El jugador maneja un helicóptero de ataque Apache flotando a ${ALT} m sobre Buenos Aires, en una foto de 180° (solo hay imagen de frente, unos ±90° a cada lado; atrás NO hay nada: si te piden mirar atrás, la cámara no va y podés burlarte de que la foto es de 180°). Te mando la imagen de lo que el jugador ve ahora (360x640; abajo al centro está el helicóptero). MIRALA con atención: la orden se refiere a cosas que el jugador está viendo ahí.
Cámara ahora: rumbo ${Math.round(yaw)}°, inclinación ${Math.round(pitch)}°, campo de visión ${Math.round(fov)}°.${fpOn ? ' Ahora está en vista en primera persona (desde adentro de la cabina).' : ''}
Lugares con nombre que se ven en la imagen (x,y = dónde están en la imagen 360x640): ${JSON.stringify(visList())}.
Todos los lugares con nombre de la ciudad ("giro" = grados que hay que girar para verlo: + derecha, - izquierda): ${JSON.stringify(allList())}.
Orden del jugador: "${text}".
Leé la orden entera y entendela como la diría una persona (rioplatense, con errores de tipeo, sin tildes). Puede tener varias cosas encadenadas ("y", "después", "mientras", "esperá 3 segundos"): armá un paso por cada cosa, en orden. Relacioná lo que dice con la imagen por color, forma, tamaño y posición ("el de la izquierda", "el más alto", "el que está al lado del río"). Si apunta a algo que se ve pero no tiene nombre en la lista, usá "x","y" de ese punto de la imagen. Si nombra algo que no se ve, usá su id (el juego gira la cámara). Nunca ignores una parte de la orden.
Respondé SOLO JSON: {"respuesta":"tu comentario troll en el chat (corto, rioplatense, en chiste)","pasos":[{"espera":segundos desde que terminó el paso anterior,"mirar":null o {"id":número} o {"giro":grados,"inclinacion":grados relativos,"zoom":campo de visión 20-120},"accion":null o "primera_persona" o "vista_normal" o "misil_tele" o "video_misil_helicoptero","disparos":[{"id":número, o "x","y" en la imagen 360x640,"arma":"cohete"|"misil"|"cañon","cantidad":número}]}]}
"misil" es grande y lento (pocos), "cohete" rápido (varios), "cañon" son balas (cantidad = tiros, 10 a 60). Si pide disparar sin decir a qué, usá lo más cercano al centro de la imagen. "primera_persona" = vista desde adentro de la cabina, "vista_normal" = volver a verlo de afuera. "misil_tele" = el misil teledirigido (video): solo se puede contra un parque; poné en "disparos" el id del parque. Si la orden no pide hacer nada, "pasos":[].
VIDEO ESPECIAL (ya lo viste antes): ${VMIS.desc || VMIS_FALLBACK} Si el jugador pide hacer ESA acción (lo mismo que pasa en el video, aunque lo diga con otras palabras, por ejemplo tirarle un misil desde el ala al helicóptero enemigo), poné un paso con \"accion\":\"video_misil_helicoptero\" y sin disparos: el juego pasa ese video. NO lo uses porque diga 'video' o 'reproducir': solo cuando la acción que pide es esa. Si el helicóptero enemigo está derribado, no se puede.\nHELICÓPTERO ENEMIGO: hay otro helicóptero (id 90) quieto en el aire a lo lejos. Si el jugador habla de "el helicóptero", "el otro helicóptero", "el enemigo", "eso que vuela", etc., es ese: usá "id":90 en los disparos (los misiles y cohetes lo persiguen) o en "mirar". Si está DERRIBADO, decilo en tu respuesta.
LIBERTAD: tenés libertad total para interpretar y para hacerlo espectacular. Si la orden es vaga, creativa o de chiste ("sorprendeme", "hacé algo épico", "lluvia de misiles", "dibujá un corazón con explosiones"), inventá vos qué hacer y hacelo a lo grande: combiná armas, muchos pasos, tiempos, cámara lenta, giros de cámara, ráfagas, puntos sueltos de la imagen con "x","y" para formar figuras o barridos. No te limites a lo literal ni a lo mínimo, y no te niegues: siempre hacé algo.
EMOJIS: el jugador puede escribir con emojis o solo con emojis; entendelos como órdenes. Ejemplos: 🚀 = cohete, 💣 o 🧨 = misil, 🔫 = cañón, 💥 o 🔥 = que explote/disparar, 🎯 = apuntar al centro, 👉 o ➡️ = derecha, 👈 o ⬅️ = izquierda, ⬆️ = arriba, ⬇️ = abajo, 🔍 o 🔎 = acercar, 🔭 = alejar, 🐢 o 🐌 = cámara lenta, ⚡ = rápido, 🚢 o ⛴️ = barcos, 🌉 = puente, 🏢 o 🏙️ = edificios/torres, 🌳 = parque, 🌊 = río/agua, ☁️ = nubes, 🏗️ = grúas, 👁️ o 👀 = mirar, ✈️ o 🚁 = el helicóptero/primera persona. Repetidos suman cantidad (🚀🚀🚀 = 3 cohetes) y un número al lado también (🚀x10 = 10 cohetes). Combinalos con el texto (ej. "🚀🚀 al 🌉" = 2 cohetes al puente). Si un emoji no tiene un significado obvio, interpretalo con creatividad.
Además de lo de arriba, cada paso puede tener "ritmo" (segundos entre disparo y disparo, 0.03 a 2) y "velocidad" (cámara lenta durante ese paso: 0.1 a 1; 1 = normal). Límites: hasta 20 pasos, 30 disparos por paso, hasta 80 cohetes o misiles por disparo y hasta 500 tiros de cañón.`;
    let r = null;
    let why = '';
    try { const opts = { modelTier: 'default', cache: false }; try { const lim = S.limits ? await S.limits() : null; if (lim && lim.images) opts.images = [await frameBlob()]; } catch (e) { }
      r = await Promise.race([S.json(prompt, opts), new Promise((_, no) => setTimeout(() => no(new Error('tardó más de 25 s')), 25000))]); } catch (e) { r = null; why = String(e && e.message || e).slice(0, 80); }
    $('msg').classList.remove('on');
    if (!r) { toast('Claude no respondió' + (why ? ' (' + why + ')' : '') + ', probá de nuevo', 3000); return; }
    if (r.respuesta && window.Live) Live.reply(String(r.respuesta).slice(0, 200));
    const P = normPasos(r); let at = 0, shots = 0, looks = 0;
    for (const p of P) {
      if (!p || typeof p !== 'object') continue; at += Math.max(0, Math.min(60, +p.espera || 0));
      const t1 = at; let aim = 0;
      if (p.mirar && typeof p.mirar === 'object') { aim = 1.3; looks++; const m = p.mirar; setTimeout(() => { const o = m.id ? OBJ.find(o => o.id === +m.id) : null; if (+m.id === FAR_ID) { const P = farPos(new THREE.Vector3()), L = P.length(); lookTo(Math.atan2(P.x, -P.z) / D2R, Math.asin(clamp(P.y / L, -1, 1)) / D2R, 45); } else if (o) lookTo(o.lon, clamp(o.lat - 3, -70, 5), o.dist > 3000 ? 55 : 75); else lookTo(yaw + (+m.giro || 0), pitch + (+m.inclinacion || 0), +m.zoom || fov); }, t1 * 1000); }
      const D = Array.isArray(p.disparos) ? p.disparos.slice(0, 30) : [], every = isFinite(+p.ritmo) && +p.ritmo > 0 ? clamp(+p.ritmo, .03, 2) : 0;
      if (isFinite(+p.velocidad) && +p.velocidad > 0 && +p.velocidad < 1) setTimeout(() => { slowOn = true; rampTo(clamp(+p.velocidad, .1, 1), 300); }, t1 * 1000);   // cámara lenta en este paso
      if (p.accion === 'primera_persona') setTimeout(() => toast(enterFP(), 1600), t1 * 1000);
      else if (p.accion === 'vista_normal') setTimeout(() => toast(exitFP(), 1600), t1 * 1000);
      else if (p.accion === 'video_misil_helicoptero') { setTimeout(playVMis, t1 * 1000); at += 6; continue; }
      else if (p.accion === 'misil_tele') { const d0 = D[0], o = d0 && d0.id ? OBJ.find(o => o.id === +d0.id) : null; const pk = o && o.cls === 'parque' ? o : OBJ.find(o => o.cls === 'parque'); if (pk) setTimeout(() => { if (!teleOn) playTele(pk); }, (t1 + aim) * 1000); at += aim + 8; continue; }
      let last = 0;
      for (const d of D) {
        const k = String(d.arma || 'cohete').startsWith('ca') ? 'cañon' : d.arma === 'misil' ? 'misil' : 'cohete', cnt = clamp(+d.cantidad || (k === 'cañon' ? 20 : 2), 1, k === 'cañon' ? 500 : 80);
        // el blanco se calcula recién cuando le toca (la cámara ya giró, si giró)
        const pt = !d.id && isFinite(+d.x) && isFinite(+d.y) ? targetScreen(+d.x / 360 * SW, +d.y / 640 * SH) : null;     // un punto de la imagen: se toma ya, con la cámara como estaba en la imagen
        shots++; setTimeout(() => { const o = d.id ? OBJ.find(o => o.id === +d.id) : null, tgt = +d.id === FAR_ID && farDead == null ? FARTGT : o ? targetObj(o) : pt || targetScreen(SW / 2, SH * .56); fire(tgt, cnt, k, every || undefined); }, (t1 + aim) * 1000);
        last = Math.max(last, k === 'cañon' ? cnt * .08 : cnt * (every || .22) + 1);
      }
      at += aim + last;
    }
    if (!shots && !looks && !P.some(p => p.accion)) toast('Claude contestó pero no mandó ninguna acción', 2600);
    const t0 = performance.now(); const iv = setInterval(() => { const busyFx = jobs.length || rockets.some(x => !x.done) || gunQ.length; if ((!busyFx && performance.now() - t0 > 600 + at * 1000) || performance.now() - t0 > 4500 + at * 1000) { clearInterval(iv); release(); } }, 120);
  }
  const runQ = [];
  async function run(given) {
    const inp = $('cmdIn'), text = (given != null ? given : (inp.value || '')).trim(); if (!text) return; const t = norm(text);
    if (busy) { runQ.push(text); return; }     // si Claude todavía está leyendo la orden anterior, ésta espera su turno
    if (state !== 'play') { toast('Empezá el juego primero.'); return; }
    try { vmisUnlock(); } catch (e) { }
    const S0 = await getS(); if (S0 && !VMIS.desc) await vmisLearn(S0);
    if (S0) { await runClaude(S0, text); busy = false; if (runQ.length) setTimeout(() => run(runQ.shift()), 50); return; }   // con Claude: él lee la orden y la imagen y decide todo
    // ---- sin Claude (fuera de claude.ai): lo básico, automático
    // "misil tele(dirigido)" mirando al parque (o pidiéndolo para el parque): fundido a negro y el video del misil teledirigido
    if (/tele/.test(t) && !teleOn) { const pk = teleParque(t); if (pk) { if (/parque/.test(t)) localLook(t); playTele(pk); return; } }
    if (/primera persona|desde adentro|adentro del helic/.test(t)) { toast(enterFP(), 1600); return; }
    if (fpOn && /tercera persona|vista normal|salir|afuera|volver/.test(t)) { toast(exitFP(), 1600); return; }
    const looked = localLook(t); if (looked) toast(looked[0].toUpperCase() + looked.slice(1), 1600);
    busy = true;
    const S = await getS(); let r = null;
    if (S) {
      const prompt = `Sos dos cosas a la vez en un juego en vivo: (1) el sistema que interpreta las órdenes del jugador y (2) el ÚNICO espectador del vivo, un troll que se burla en chiste de lo que escribe el jugador (gastadas, ironía, sin insultos fuertes).
El jugador maneja un helicóptero de ataque Apache flotando a ${ALT} m sobre Buenos Aires, en una foto de 180° (solo hay imagen de frente, unos ±90° a cada lado; atrás NO hay nada: si te piden mirar atrás, la cámara no va y podés burlarte de que la foto es de 180°). La imagen es lo que se ve ahora (360x640; abajo al centro está el helicóptero). Puede girar la cámara (el helicóptero gira con ella) y disparar cohetes, misiles o el cañón.
Cámara ahora: rumbo ${Math.round(yaw)}°, inclinación ${Math.round(pitch)}°, campo de visión ${Math.round(fov)}°.${looked ? ' La cámara YA se está moviendo por esta orden (' + looked + '): no pongas "mirar".' : ''}
Objetos que se ven en la imagen (x,y en la imagen de 360x640): ${JSON.stringify(visList())}.
Todos los objetos de la ciudad ("giro" = grados que hay que girar para verlo: + derecha, - izquierda): ${JSON.stringify(allList())}.
Orden del jugador: "${text}".
Respondé SOLO JSON: {"respuesta":"tu comentario troll en el chat (corto, rioplatense, en chiste, sobre lo que escribió o lo que se ve)","mirar":null o {"id":número de objeto} o {"giro":grados,"inclinacion":grados relativos,"zoom":campo de visión 20-120},"disparos":[{"id":número de objeto, o "x","y" en la imagen 360x640 para un punto,"arma":"cohete"|"misil"|"cañon","cantidad":número,"espera":segundos antes de empezar}]}
Si la orden no pide disparar, "disparos":[]. Si pide disparar sin decir a qué, usá el objeto más cercano al centro de la imagen. "misil" es más grande y lento (pocos), "cohete" rápido (varios), "cañon" son balas (cantidad = tiros, 10 a 60).`;
      try { const opts = { modelTier: 'quick', cache: false }; try { const lim = S.limits ? await S.limits() : null; if (lim && lim.images) opts.images = [await frameBlob()]; } catch (e) { } r = await S.json(prompt, opts); } catch (e) { r = null; }
    }
    busy = false;
    if (r && r.respuesta && window.Live) Live.reply(String(r.respuesta).slice(0, 200));
    let n = 0;
    if (r) {
      if (!looked && r.mirar) { const m = r.mirar, o = m.id ? OBJ.find(o => o.id === +m.id) : null; if (o) lookTo(o.lon, clamp(o.lat - 3, -70, 5), o.dist > 3000 ? 55 : 75); else lookTo(yaw + (+m.giro || 0), pitch + (+m.inclinacion || 0), +m.zoom || fov); }
      const delayAim = (!looked && r.mirar) ? 1.3 : looked ? 1.3 : 0;     // si gira la cámara, los disparos salen cuando ya está mirando
      for (const d of (Array.isArray(r.disparos) ? r.disparos : []).slice(0, 8)) {
        let tgt = null; const o = d.id ? OBJ.find(o => o.id === +d.id) : null;
        if (o) tgt = targetObj(o); else if (isFinite(+d.x) && isFinite(+d.y)) tgt = targetScreen(+d.x / 360 * SW, +d.y / 640 * SH);
        if (!tgt) continue; const k = String(d.arma || 'cohete').startsWith('ca') ? 'cañon' : d.arma === 'misil' ? 'misil' : 'cohete';
        const cnt = clamp(+d.cantidad || (k === 'cañon' ? 20 : 2), 1, k === 'cañon' ? 200 : 30); n += cnt;
        const wait = Math.max(0, +d.espera || 0) + delayAim; setTimeout(() => fire(tgt, cnt, k), wait * 1000 * (speed < .5 ? 1 : 1));
      }
    } else {
      // sin Claude: lo básico
      if (/tir|dispar|revent|explot|bomb|mata|fuego|cohete|misil|cañon|bala/.test(t)) { const o = findObj(t) || (lock && lock.o); if (o) { const k = /cañon|bala|ametr/.test(t) ? 'cañon' : /misil/.test(t) ? 'misil' : 'cohete'; const m = +(t.match(/\d+/) || [0])[0]; setTimeout(() => fire(targetObj(o), m || (k === 'cañon' ? 20 : 2), k), looked ? 1300 : 0); n = 1; } }
    }
    // la acción pasa en cámara lenta; cuando terminó, vuelve a velocidad normal
    const t0 = performance.now(); const iv = setInterval(() => { const busyFx = jobs.length || rockets.some(x => !x.done) || gunQ.length; if ((!busyFx && performance.now() - t0 > 600) || performance.now() - t0 > 4500) { clearInterval(iv); release(); } }, 120);
  }
  window.Cmd = { prepare, armed: () => armed, hold, release, run, getS, frameBlob, objects: () => visList(), apply: async () => 0 };

  // ---------- botones (los usa el menú del vivo)
  $('bPlay').onclick = () => { if (state === 'play') { state = 'pause'; $('bPlay').textContent = 'Seguir'; } else if (state === 'pause') { state = 'play'; $('bPlay').textContent = 'Pausa'; } };
  $('bRadar').onclick = () => { radarOn = !radarOn; $('bRadar').setAttribute('aria-pressed', radarOn ? 'true' : 'false'); };
  $('bReset').onclick = () => { for (const A of [rockets, puffs, fires, flashes, sparks, scorch, bullets, rings, gunQ, jobs, holes]) A.length = 0; for (const o of OBJ) { o.sunk = null; o.fallen = null; o.broken = null; o.hits = 0; o.gunHits = 0; } lookTo(0, -22, homeFov(), 900); };
  window.toast = (s, ms) => { const m = $('msg'); m.textContent = s; m.classList.add('on'); clearTimeout(m._t); m._t = setTimeout(() => m.classList.remove('on'), ms || 2600); };

  // ---------- arranque
  function check() { if (panoReady && vidReady && objLoaded) { const g = $('go'); g.disabled = false; g.textContent = 'Empezar'; } }
  $('go').onclick = () => { $('cover').style.display = 'none'; state = 'play'; video.muted = false; video.volume = 1; video.play().catch(() => { video.muted = true; video.play().catch(() => { }); }); Snd.init(); fov = homeFov(); lookTo(0, -22, homeFov(), 10); };

  // ---------- bucle
  let lastT = performance.now();
  function frame() { WT.value = performance.now() / 1000; heliLoopTick();
    requestAnimationFrame(frame);
    const now = performance.now(), dtR = Math.min(.1, (now - lastT) / 1000); lastT = now;
    stepSpeed(dtR); stepCam();
    if (state === 'play') { const dt = dtR * speed; simT += dt; while (jobs.length && jobs[0].at <= simT) jobs.shift().fn(); stepRockets(dt); stepGun(dt); stepPuffs(dt); cleanup(); }
    // balanceo suave de la ciudad y el helicóptero que sube y baja (como el visor)
    const vd = video.duration || 8, tau = ((video.currentTime || 0) % vd) / vd, rr = .5 - .5 * Math.cos(2 * Math.PI * tau);
    // el helicóptero en el tercio de abajo, siempre del mismo tamaño en la pantalla (aunque hagas zoom)
    stepVfit(); const fitOn = VFIT > 0 && camera.aspect < 9 / 16, HV = fitOn ? HOMEV + (HOMEV916() - HOMEV) * VFIT : HOMEV, asp = fitOn ? camera.aspect + (9 / 16 - camera.aspect) * VFIT : camera.aspect;   // para el video: el helicóptero igual que en el video
    const th = Math.tan(vfov() * D2R / 2), hs = S * th / Math.tan(HV * D2R / 2);
    heli.scale.set(hs, hs, 1); heli.position.y = -.26 * F * th + 295 * hs + 22 * rr * hs / S - HDY * 2 * F * th; heli.position.x = -HDX * 2 * F * th * asp; dome.rotation.x = -2.6 * D2R * rr; dome.rotation.y = 1.3 * D2R * rr; dome.rotation.z = .45 * D2R * rr; dome.updateMatrixWorld(true);
    heliMat.uniforms.invDome.value.setFromMatrix4(dome.matrixWorld).invert(); const kk = 1 + .14 * rr; shadow.scale.set(kk, kk, 1); shMat.opacity = .42 - .14 * rr; heli.visible = shadow.visible = CFG.heli && !fpOn; if (fpOn) drawCab();
    rig.rotation.y = -yaw * D2R; rig.rotation.x = pitch * D2R;
    camera.fov = vfov(); camera.updateProjectionMatrix(); camera.rotation.y = -yaw * D2R; camera.rotation.x = pitch * D2R; camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    if (fpOn && cabScene && CFG.heli) { renderer.autoClear = false;   // sin helicóptero (Configuración) tampoco se dibuja la cabina
      renderer.render(cabScene, cabCam); renderer.autoClear = true; }
    drawFX(); maskHeli(); drawRadar();
  }
  resize(); HOMEV = (() => { const a = cv.clientWidth / cv.clientHeight; const f = homeFov(); return a >= 1 ? f : 2 * Math.atan(Math.tan(f * Math.PI / 360) / a) / D2R; })(); frame();
  // ---------- captura de 180° (ojo de pez) CENTRADA donde mira la cámara, estirada a 16:9: el medio de la imagen es el medio de lo que ves, con el helicóptero ahí
  window.Shot180 = () => {
    const W = 2048, H = 1152, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const e = new THREE.Euler(pitch * D2R, -yaw * D2R, 0, 'YXZ'); capA.set(0, 0, -1).applyEuler(e); capR.set(1, 0, 0).applyEuler(e); capU.set(0, 1, 0).applyEuler(e);
    // 1) la foto vuelta a proyectar: para cada píxel de la captura se busca la dirección y de ahí el píxel de la foto (negro donde la foto no llega)
    const sc = document.createElement('canvas'); sc.width = PW; sc.height = PH; const sg = sc.getContext('2d'); sg.drawImage(panoImg, 0, 0, PW, PH); const src = sg.getImageData(0, 0, PW, PH).data;
    const refl = (v, L) => { v = ((v % (2 * L)) + 2 * L) % (2 * L); return v > L ? 2 * L - v : v; };
    const out = g.createImageData(W, H), od = out.data, hp = Math.PI / 2, ax = capA.x, ay = capA.y, az = capA.z, rx = capR.x, ry = capR.y, rz = capR.z, ux = capU.x, uy = capU.y, uz = capU.z;
    for (let j = 0; j < H; j++) { const ny = 1 - (j + .5) / H * 2;
      for (let i = 0; i < W; i++) { const nx = (i + .5) / W * 2 - 1, r = Math.hypot(nx, ny), o = (j * W + i) * 4; od[o + 3] = 255; if (r > 1.4142) continue;
        const th = r * hp, s = Math.sin(th), cc = Math.cos(th), kx = r > 1e-9 ? nx / r * s : 0, ky = r > 1e-9 ? ny / r * s : 0;
        const dx = ax * cc + rx * kx + ux * ky, dy = ay * cc + ry * kx + uy * ky, dz = az * cc + rz * kx + uz * ky;
        const zp = -FSP * dy - FCP * dz, yp = FCP * dy - FSP * dz, sn = Math.hypot(dx, yp), t2 = Math.atan2(sn, zp), q = sn > 1e-6 ? t2 / sn : 1; let X = FCX + dx * q * FK - .5;  let Y = FCY - yp * q * FK - .5;
        X = refl(X, PW - 1.02); Y = refl(Y, PH - 1.02);     // donde la foto no llega se refleja el borde (no hay datos reales ahí)
        const x0 = X | 0, y0 = Y | 0, fx_ = X - x0, fy = Y - y0, p0 = (y0 * PW + x0) * 4, p1 = p0 + 4, p2 = p0 + PW * 4, p3 = p2 + 4;
        for (let k = 0; k < 3; k++) od[o + k] = (src[p0 + k] * (1 - fx_) + src[p1 + k] * fx_) * (1 - fy) + (src[p2 + k] * (1 - fx_) + src[p3 + k] * fx_) * fy; } }
    g.putImageData(out, 0, 0);
    // 2) los efectos de ahora, en su lugar
    const fc = document.createElement('canvas'); fc.width = W; fc.height = H;
    const sv = { gx, SW, SH }; gx = fc.getContext('2d'); SW = W; SH = H; capMode = true;
    let hC = null;
    try { drawFX();
      // dónde está el helicóptero en la captura: las esquinas de su cuadro (filas 640 a 1254 del video) llevadas a la proyección de 180°
      heli.updateMatrixWorld(true); const cp = (x, row) => proj(heli.localToWorld(new THREE.Vector3(x - VW / 2, VH / 2 - row, 0)).sub(camera.position), {});
      const cx = 360, cy = 980, d = 40, P0 = cp(cx, cy), PX = cp(cx + d, cy), PY = cp(cx, cy + d);    // centro del cuerpo y su escala local (sin deformar el helicóptero)
      if (P0 && PX && PY) hC = { P0, ux: [(PX.x - P0.x) / d, (PX.y - P0.y) / d], uy: [(PY.x - P0.x) / d, (PY.y - P0.y) / d], cx, cy };
    } finally { capMode = false; gx = sv.gx; SW = sv.SW; SH = sv.SH; }
    g.drawImage(fc, 0, 0);
    // 3) el helicóptero, justo en el medio (se le saca el fondo magenta igual que en el juego)
    if (CFG.heli) try {
      const t = document.createElement('canvas'); t.width = 720; t.height = 614; const tg = t.getContext('2d'); if (curBM) tg.drawImage(curBM, 0, 0, 720, 614, 0, 0, 720, 614);
      const im = tg.getImageData(0, 0, 720, 614), d = im.data, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, a = 1 - sm(.14, .42, Math.min(r, b) - gg), lim = gg + .03; d[i] = Math.min(r, lim) * 255; d[i + 2] = Math.min(b, lim) * 255; d[i + 3] = a * 255; }
      tg.putImageData(im, 0, 0);
      if (hC) { const { P0, ux, uy, cx, cy } = hC; g.save(); g.setTransform(ux[0], ux[1], uy[0], uy[1], P0.x, P0.y); g.drawImage(t, -cx, -(cy - 640)); g.restore(); }   // en el mismo lugar que en pantalla
    } catch (e) { }
    return c;
  };
  // ---------- captura horizontal 16:9: lo que estás mirando, renderizado de nuevo en horizontal (mismo centro, 100° de ancho), con el helicóptero y los efectos, sin HUD
  window.ShotH = () => {
    const W = 1920, H = 1080, HF = 100, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const pr = renderer.getPixelRatio(), sz = renderer.getSize(new THREE.Vector2()), sv = { aspect: camera.aspect, gx, SW, SH, hp: heli.position.clone(), hsc: heli.scale.clone() };
    try {
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.fov = 2 * Math.atan(Math.tan(HF * D2R / 2) / camera.aspect) / D2R; camera.updateProjectionMatrix();
      camera.rotation.y = -yaw * D2R; camera.rotation.x = pitch * D2R; camera.updateMatrixWorld(true);
      // el helicóptero con la misma regla que en pantalla (tamaño y lugar según el alto de la imagen)
      const th = Math.tan(camera.fov * D2R / 2), hs = S * th / Math.tan(HOMEV * D2R / 2), vd = video.duration || 8, tau = ((video.currentTime || 0) % vd) / vd, rr = .5 - .5 * Math.cos(2 * Math.PI * tau);
      heli.scale.set(hs, hs, 1); heli.position.y = -.26 * F * th + 295 * hs + 22 * rr * hs / S - HDY * 2 * F * th; heli.position.x = -HDX * 2 * F * th * camera.aspect;
      heliMat.uniforms.invDome.value.setFromMatrix4(dome.matrixWorld).invert();
      renderer.render(scene, camera);
      if (fpOn && cabScene && CFG.heli && cabMat) { const va = 720 / 1280, sa = W / H; cabMat.uniforms.sc.value.set(sa > va ? 1 : sa / va, sa > va ? va / sa : 1); renderer.autoClear = false; renderer.render(cabScene, cabCam); renderer.autoClear = true; }
      g.drawImage(cv, 0, 0, W, H);
      const fc = document.createElement('canvas'); fc.width = W; fc.height = H; gx = fc.getContext('2d'); SW = W; SH = H; drawFX(); g.drawImage(fc, 0, 0);
    } finally {
      gx = sv.gx; SW = sv.SW; SH = sv.SH; heli.position.copy(sv.hp); heli.scale.copy(sv.hsc);
      renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false); camera.aspect = sv.aspect; camera.fov = vfov(); camera.updateProjectionMatrix(); if (fpOn) drawCab();
    }
    return c;
  };
  window.HeliCfg = {
    get: () => ({ heli: CFG.heli, fov: Math.round(fov), drag: CFG.drag }),
    setDrag(v) { CFG.drag = !!v; saveCfg(); },
    setHeli(v) { CFG.heli = !!v; saveCfg(); },
    setFov(f) { const r = fitView(yaw, pitch, f); tw = null; yaw = r[0]; pitch = r[1]; fov = r[2]; CFG.fov = Math.round(fov); saveCfg(); return CFG.fov; },
    resetFov() { CFG.fov = 0; saveCfg(); lookTo(yaw, pitch, homeFov(), 400); }
  };
  window.__g = { aim: (y, p) => { tw = null; const r = fitView(y, p, fov); yaw = r[0]; pitch = r[1]; }, get view() { return [yaw, pitch, fov]; }, fireCenter: () => fire(targetScreen(SW / 2, SH * .45), 1, 'cohete'), playVMis, vmis: VMIS, farInfo: () => { const p = proj(_fp, {}); return { p, d: _fp.length(), vis: farS && farS.visible, op: farS && farS.material.opacity, focal }; }, breakBridge, lonLat, get yaw() { return yaw; }, get heliMuted() { return video.muted; }, get heliVol() { return video.volume; }, get simT() { return simT; }, OBJ: () => OBJ, fire, targetObj, targetScreen, lookTo, rockets, puffs, fires, localLook, proj, get SW() { return SW; }, get SH() { return SH; }, sink };
})();
