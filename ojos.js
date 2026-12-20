// ---------- OJOS POR CÁMARA (solo en la página web, no en el artefacto): la cámara del juego mira a donde mirás y un parpadeo dispara un cohete
(() => {
  const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const css = document.createElement('style');
  css.textContent = `#ojosBtn{position:fixed;right:10px;top:38%;z-index:60;width:52px;height:52px;border-radius:26px;border:0;background:rgba(20,22,26,.72);color:#fff;font:600 13px system-ui;box-shadow:0 2px 8px rgba(0,0,0,.4)}
#ojosBtn.on{background:#d33a2c}
#ojosBox{position:fixed;right:10px;top:calc(38% + 60px);z-index:59;width:96px;height:128px;border-radius:10px;overflow:hidden;display:none;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.5);background:#000}
#ojosBox video,#ojosBox canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
#ojosMsg{position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:61;background:rgba(20,22,26,.85);color:#fff;font:15px system-ui;padding:9px 14px;border-radius:10px;display:none;max-width:84%;text-align:center}
#ojosDot{position:fixed;z-index:58;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:7px;border:2px solid #fff;box-shadow:0 0 4px #000;display:none;pointer-events:none}`;
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'ojosBtn'; btn.textContent = 'Ojos';
  const box = document.createElement('div'); box.id = 'ojosBox'; box.innerHTML = '<video playsinline muted></video><canvas width="96" height="128"></canvas>';
  const msg = document.createElement('div'); msg.id = 'ojosMsg';
  const dot = document.createElement('div'); dot.id = 'ojosDot';
  document.body.append(btn, box, msg, dot);
  const vid = box.querySelector('video'), cvs = box.querySelector('canvas'), g = cvs.getContext('2d');
  const say = (t, ms) => { msg.textContent = t; msg.style.display = 'block'; clearTimeout(say.t); if (ms) say.t = setTimeout(() => msg.style.display = 'none', ms); };
  let on = false, fl = null, stream = null, raf = 0, lastT = -1;
  let base = null, calib = null, view0 = null, sh = 0, sv = 0, closedAt = 0, lastShot = 0, wasClosed = false;
  const RANGE_H = 45, RANGE_V = 22;   // cuánto gira la cámara del juego al mirar a un borde (grados)

  async function start() {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('El celular no deja usar la cámara acá. Abrí el juego desde su link https:// (GitHub Pages).', 7000); return; }
    say('Prendiendo la cámara…');
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (e) { say('No pude usar la cámara: ' + (e && e.name === 'NotAllowedError' ? 'no diste permiso' : (e && e.message || e)), 6000); return; }
    vid.srcObject = stream; await vid.play().catch(() => { });
    if (!fl) {
      say('Cargando el detector de ojos (necesita internet)…');
      try {
        const V = await import(MP + '/vision_bundle.mjs');
        const fs = await V.FilesetResolver.forVisionTasks(MP + '/wasm');
        const o = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
        try { fl = await V.FaceLandmarker.createFromOptions(fs, o('GPU')); } catch (e) { fl = await V.FaceLandmarker.createFromOptions(fs, o('CPU')); }
      } catch (e) { say('No pude cargar el detector de ojos: ' + (e && e.message || e), 7000); stop(); return; }
    }
    on = true; btn.classList.add('on'); box.style.display = 'block';
    base = null; calib = { n: 0, h: 0, v: 0, t0: performance.now() }; sh = 0; sv = 0;
    const G = window.__g; view0 = G && G.view ? G.view.slice() : [0, -22, 82];
    say('Mirá al centro de la pantalla y quedate quieto…');
    loop();
  }
  function stop() {
    on = false; btn.classList.remove('on'); box.style.display = 'none'; dot.style.display = 'none'; cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
  }
  // hacia dónde mira: posición del iris dentro del ojo + giro de la cabeza (en la imagen de la cámara, que no está espejada)
  const P = (L, i) => L[i];
  function gaze(L) {
    const ratio = (iris, a, b) => { const ax = L[a].x, bx = L[b].x, ay = (L[a].y + L[b].y) / 2; return [(L[iris].x - Math.min(ax, bx)) / Math.max(1e-4, Math.abs(bx - ax)), L[iris].y - ay]; };
    const r1 = ratio(468, 33, 133), r2 = ratio(473, 362, 263);   // iris de cada ojo entre sus dos esquinas
    const eyeW = Math.abs(L[133].x - L[33].x) + Math.abs(L[263].x - L[362].x);
    const irisH = (r1[0] + r2[0]) / 2, irisV = (r1[1] + r2[1]) / Math.max(1e-4, eyeW);
    const fw = Math.max(1e-4, Math.abs(L[454].x - L[234].x)), headH = (L[1].x - (L[234].x + L[454].x) / 2) / fw;   // nariz respecto del centro de la cara
    const fh = Math.max(1e-4, Math.abs(L[152].y - L[10].y)), headV = (L[1].y - (L[10].y + L[152].y) / 2) / fh;
    // + = mirás a TU derecha / hacia ARRIBA (la imagen sale como un espejo al revés: tu derecha queda a la izquierda)
    return [-(irisH * 1.6 + headH * 2.2), -(irisV * 2.5 + headV * 2.4)];
  }
  function loop() {
    if (!on) return; raf = requestAnimationFrame(loop);
    if (!fl || vid.readyState < 2 || vid.currentTime === lastT) return; lastT = vid.currentTime;
    let res; try { res = fl.detectForVideo(vid, performance.now()); } catch (e) { return; }
    g.clearRect(0, 0, cvs.width, cvs.height);
    const L = res && res.faceLandmarks && res.faceLandmarks[0]; if (!L) { dot.style.display = 'none'; return; }
    const bs = {}; ((res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories) || []).forEach(c => bs[c.categoryName] = c.score);
    const blink = Math.min(bs.eyeBlinkLeft || 0, bs.eyeBlinkRight || 0), closed = blink > .5, now = performance.now();
    // vista previa: los ojos
    g.fillStyle = closed ? '#ff4a3a' : '#5cf';
    for (const i of [468, 473, 33, 133, 362, 263]) { const p = L[i]; g.beginPath(); g.arc(p.x * cvs.width, p.y * cvs.height, i >= 468 ? 3 : 1.5, 0, 6.3); g.fill(); }
    // PARPADEO = cohete (los dos ojos cerrados un ratito y abiertos de nuevo)
    if (closed && !wasClosed) closedAt = now;
    if (!closed && wasClosed) { const d = now - closedAt; if (d > 60 && d < 700 && now - lastShot > 300 && base) { lastShot = now; const G = window.__g; if (G && G.fireCenter) G.fireCenter(); } }
    wasClosed = closed; if (closed) return;   // con los ojos cerrados no se sabe a dónde mirás
    const [h, v] = gaze(L);
    if (!base) {   // calibración: 1,5 s mirando al centro
      calib.n++; calib.h += h; calib.v += v;
      if (now - calib.t0 > 1500 && calib.n > 8) { base = [calib.h / calib.n, calib.v / calib.n]; say('Listo: mirá a donde quieras y pestañeá para disparar', 3000); }
      return;
    }
    sh += (clamp1((h - base[0]) * 2.2) - sh) * .25; sv += (clamp1((v - base[1]) * 2.2) - sv) * .25;   // suavizado
    const G = window.__g; if (G && G.aim) G.aim(view0[0] + sh * RANGE_H, view0[1] + sv * RANGE_V);
    dot.style.display = 'block'; dot.style.left = (innerWidth / 2) + 'px'; dot.style.top = (innerHeight * .45) + 'px';   // mira: ahí va el cohete
  }
  const clamp1 = x => Math.max(-1, Math.min(1, x));
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.addEventListener('click', e => { e.stopPropagation(); on ? stop() : start(); });
})();
