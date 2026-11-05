// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine, fmt } from './engine.js';
export function createAudio(session, dependencies) {
  const { audio, ui, network, wake, config, actions } = dependencies;
  /* ---------- sound ---------- */
  let actx = null;
  function ac() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    return actx;
  }
  function beep(f = 880, d = 0.15) {
    try {
      const c = ac(),
        o = c.createOscillator(),
        g = c.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + d);
    } catch (e) {}
    if (navigator.vibrate)
      try {
        navigator.vibrate(120);
      } catch (e) {}
  }

  /* ---------- microphone, camera, voice activity ---------- */
  session.MIC = {
    stream: null,
    track: null,
    vtrack: null,
    an: null,
    buf: new Float32Array(2048),
    hist: [],
    floor: -70,
    hang: 0,
    on: false,
    lv: 0,
  };
  session.camOn = () => !!(session.MIC.vtrack && session.MIC.vtrack.enabled);
  async function openMic() {
    const A = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    const wantCam = (session.ROLE === "host" ? $("camH") : $("camG")).checked;
    let st = null;
    if (wantCam) {
      try {
        st = await navigator.mediaDevices.getUserMedia({
          audio: A,
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 15, max: 20 },
          },
        });
      } catch (e) {
        st = null;
      }
    }
    if (!st) st = await navigator.mediaDevices.getUserMedia({ audio: A });
    session.MIC.stream = st;
    session.MIC.track = st.getAudioTracks()[0];
    session.MIC.vtrack = st.getVideoTracks()[0] || null;
    if (session.MIC.vtrack) {
      $("localVideo").srcObject = new MediaStream([session.MIC.vtrack]);
      $("localVideo")
        .play()
        .catch(() => {});
      $("bCam").hidden = false;
    } else $("localVideo").hidden = true;
    const c = ac();
    try {
      await c.resume();
    } catch (_) {}
    const ana = new MediaStream([session.MIC.track.clone()]); // analysis copy keeps listening while the sent track is muted
    const src = c.createMediaStreamSource(ana);
    session.MIC.an = c.createAnalyser();
    session.MIC.an.fftSize = 2048;
    session.MIC.an.smoothingTimeConstant = 0;
    src.connect(session.MIC.an);
  }
  function vad() {
    if (!session.MIC.an) return false;
    session.MIC.an.getFloatTimeDomainData(session.MIC.buf);
    let s = 0;
    for (let i = 0; i < session.MIC.buf.length; i++) s += session.MIC.buf[i] * session.MIC.buf[i];
    const db = 10 * Math.log10(s / session.MIC.buf.length + 1e-12);
    session.MIC.hist.push(db);
    if (session.MIC.hist.length > 160) session.MIC.hist.shift();
    if (session.MIC.hist.length >= 10) {
      const a = session.MIC.hist.slice().sort((x, y) => x - y);
      session.MIC.floor = a[Math.floor(a.length * 0.05)];
    }
    const sens = +$("sens").value || 10,
      now = performance.now(),
      over = db - session.MIC.floor;
    if (over > sens) session.MIC.hang = now;
    session.MIC.on = now - session.MIC.hang < 350;
    session.MIC.lv = Math.max(0, Math.min(100, over * 3));
    return session.MIC.on;
  }
  function setMyMic(allowed) {
    session.lastAllowed = allowed;
    const en = allowed && !session.selfMute;
    if (session.MIC.track && session.MIC.track.enabled !== en) session.MIC.track.enabled = en;
  }
  $("bCam").onclick = () => {
    if (!session.MIC.vtrack) return;
    session.MIC.vtrack.enabled = !session.MIC.vtrack.enabled;
    $("bCam").textContent = session.MIC.vtrack.enabled
      ? "Выключить камеру"
      : "Включить камеру";
    $("localVideo").style.visibility = session.MIC.vtrack.enabled
      ? "visible"
      : "hidden";
  };
  $("bMute").onclick = () => {
    session.selfMute = !session.selfMute;
    $("bMute").setAttribute("aria-pressed", session.selfMute);
    $("bMute").textContent = session.selfMute
      ? "Включить мой микрофон"
      : "Выключить мой микрофон";
    setMyMic(session.lastAllowed);
  };


  return { ac, beep, openMic, vad, setMyMic };
}
