// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine } from './engine.js';
import { createSession } from './session.js';
import { createAudio } from './audio.js';
import { createUi } from './ui.js';
import { createNetwork } from './network.js';
import { createWake } from './wake.js';
import { createConfig } from './config.js';
const session = createSession();
const dependencies = { audio: {}, ui: {}, network: {}, wake: {}, config: {}, actions: {} };
const { audio, ui, network, wake, config, actions } = dependencies;
Object.assign(audio, createAudio(session, dependencies));
Object.assign(ui, createUi(session, dependencies));
Object.assign(config, createConfig(session, dependencies));
Object.assign(network, createNetwork(session, dependencies));
Object.assign(wake, createWake(session, dependencies));
Object.assign(actions, { requestLock });
  /* ---------- main loop ---------- */
  let lastT = performance.now();
  let tickN = 0;
  session.lastPhaseObj = null;
  session.lastLogLen = 0;
  setInterval(() => {
    const now = performance.now(),
      dt = (now - lastT) / 1000;
    lastT = now;
    tickN++;
    const myOn = audio.vad() && !session.selfMute;
    if (session.ROLE === "host" && session.eng) {
      const fresh = (i) =>
        session.slotOpen(i) && session.G[i].vad.on && now - session.G[i].vad.t < 1000;
      const sp = [session.MODE === "combo" ? myOn : fresh(0), fresh(1)];
      if (session.running && session.eng.cur) {
        session.eng.tick(dt, sp);
        if (session.eng.done) {
          session.running = false;
        }
      }
      if (session.eng.cur !== session.lastPhaseObj) {
        if (session.lastPhaseObj) audio.beep(session.eng.cur ? 660 : 440, 0.25);
        session.lastPhaseObj = session.eng.cur;
      }
      const s = ui.makeSnap(sp, myOn);
      session.snap = s;
      audio.setMyMic(session.MODE === "combo" ? s.allowed[0] : true);
      for (const i of [0, 1])
        if (session.tiles["g" + i]) session.tiles["g" + i].v.muted = !s.allowed[i];
      if (tickN % 2 === 0) network.broadcast({ t: "state", s });
      if (session.eng.log.length !== session.lastLogLen) {
        session.lastLogLen = session.eng.log.length;
        network.broadcast({ t: "log", log: session.eng.log });
        if (!$("tab-log").hidden) ui.renderLog();
      }
      ui.render(s);
    } else if (session.ROLE === "guest") {
      if (tickN % 2 === 0 && session.hostConn && session.hostConn.open)
        try {
          session.hostConn.send({ t: "vad", on: myOn, m: session.selfMute, c: session.camOn() });
        } catch (_) {}
      if (session.snap) {
        session.snap.speaking = session.snap.speaking || [false, false];
        session.snap.speaking[session.ME] = myOn;
        session.snap.selfMuted = session.snap.selfMuted || [false, false];
        session.snap.selfMuted[session.ME] = session.selfMute;
        session.snap.cam = session.snap.cam || [false, false];
        session.snap.cam[session.ME] = session.camOn();
        audio.setMyMic(session.guestLinked ? session.snap.allowed[session.ME] : true);
        if (session.tiles.peer) session.tiles.peer.v.muted = !session.snap.allowed[1 - session.ME];
        if (session.tiles.host)
          session.tiles.host.v.muted = session.snap.mode === "combo" ? !session.snap.allowed[0] : false;
        ui.render(session.snap);
      } else $("myLv").style.width = session.MIC.lv + "%";
    }
  }, 50);

  /* ---------- Z: "do not interrupt" requested by the speaker who holds the floor ---------- */
  function requestLock(who, on) {
    if (!session.eng || !session.running || !session.eng.cur) return;
    const ph = session.eng.cur.ph;
    if (ph.type !== "block" || ph.owner !== who) return;
    if (on) session.eng.lockStart();
    else session.eng.lockStop();
  }
  $("bLock").onclick = () => {
    const s = session.snap;
    if (!s || !s.lock) return;
    const want = s.lock.state === "off";
    if (session.ROLE === "host") requestLock(0, want);
    else if (session.hostConn && session.hostConn.open)
      try {
        session.hostConn.send({ t: "lock", on: want });
      } catch (_) {}
  };

  /* ---------- host controls ---------- */
  $("bStart").onclick = () => {
    if (!session.eng || session.eng.done) return;
    session.running = !session.running;
    lastT = performance.now();
    if (session.running) audio.beep(880, 0.12);
  };
  $("bEnd").onclick = () => {
    if (session.eng && session.eng.cur) {
      session.eng.finish();
      if (session.eng.done) session.running = false;
    }
  };
  $("bReset").onclick = () => {
    session.eng = new Engine(session.cfg);
    session.running = false;
    session.lastPhaseObj = session.eng.cur;
    session.lastLogLen = -1;
    ui.renderLog();
  };


  /* ---------- start ---------- */
  if (session.ROLE === "host") {
    $("lobbyHost").hidden = false;
    $("nav").hidden = false;
    config.fillCfg();
    $("myNameH").value = session.cfg.names[0] === "Спикер 1" ? "" : session.cfg.names[0];
  } else $("lobbyGuest").hidden = false;
