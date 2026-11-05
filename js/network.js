// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine, fmt } from './engine.js';
export function createNetwork(session, dependencies) {
  const { audio, ui, network, wake, config, actions } = dependencies;
  /* ---------- host: guests by speaker slot ---------- */
  session.G = { 0: null, 1: null }; // {conn,call,vad,last,open,peerId}
  const pendingCalls = {};
  session.slotOpen = (i) => !!(session.G[i] && session.G[i].open);
  function speakersPresent() {
    return [session.MODE === "combo" ? true : session.slotOpen(0), session.slotOpen(1)];
  }


  /* ---------- host networking ---------- */
  function rid() {
    const a = "abcdefghjkmnpqrstuvwxyz23456789";
    let s = "";
    for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  let hostRetry = null;
  function savedCode() {
    try {
      const r = JSON.parse(
        sessionStorage.getItem("arbiter.online.room") || "null",
      );
      if (r && Date.now() - r.t < 12 * 3600e3) return r.code;
    } catch (e) {}
    return null;
  }
  function saveCode(c) {
    try {
      sessionStorage.setItem(
        "arbiter.online.room",
        JSON.stringify({ code: c, t: Date.now() }),
      );
    } catch (e) {}
  }
  function broadcast(obj) {
    for (const i of [0, 1])
      if (session.slotOpen(i))
        try {
          session.G[i].conn.send(obj);
        } catch (e) {}
  }
  function updateChips() {
    for (const i of [0, 1]) {
      const ch = $("slotChip" + i);
      const on = session.slotOpen(i);
      ch.textContent = on ? "на связи" : "не подключён";
      ch.className = "chip " + (on ? "free" : "idle");
    }
    const pres = speakersPresent(),
      n = (session.MODE === "combo" ? 0 : pres[0] ? 1 : 0) + (pres[1] ? 1 : 0),
      need = session.MODE === "combo" ? 1 : 2;
    $("connChip").textContent =
      n === need ? "все на связи" : `подключено ${n} из ${need}`;
    $("connChip").className = "chip " + (n === need ? "free" : "idle");
  }
  $("bCreate").onclick = async () => {
    $("hostErr").textContent = "";
    $("bCreate").disabled = true;
    session.MODE = $("roleMod").checked ? "mod" : "combo";
    session.ME = session.MODE === "combo" ? 0 : -1;
    try {
      await audio.openMic();
    } catch (e) {
      $("hostErr").textContent =
        "Нет доступа к микрофону. Разрешите его в настройках браузера для этого сайта и попробуйте снова.";
      $("bCreate").disabled = false;
      return;
    }
    if (typeof Peer === "undefined") {
      $("hostErr").textContent =
        "Не загрузился модуль связи. Проверьте интернет и обновите страницу.";
      $("bCreate").disabled = false;
      return;
    }
    const nm = $("myNameH").value.trim();
    if (session.MODE === "combo") {
      if (nm) session.cfg.names[0] = nm;
    } else {
      session.modName = nm || "Модератор";
    }
    $("n0lbl").textContent = session.MODE === "combo" ? "Спикер 1 (вы)" : "Спикер 1";
    session.hostCode = savedCode() || rid();
    saveCode(session.hostCode);
    session.eng = new Engine(session.cfg);
    config.fillCfg();
    const base = location.origin + location.pathname + "#r=" + session.hostCode;
    $("linkBox0").value = base + "&s=1";
    $("linkBox1").value = base + "&s=2";
    document
      .querySelectorAll("[data-share]")
      .forEach((x) => (x.hidden = !navigator.share));
    $("linkRow0").hidden = session.MODE === "combo";
    $("linkLbl1").textContent =
      session.MODE === "combo" ? "Ссылка для собеседника" : "Ссылка для Спикера 2";
    $("inviteTitle").textContent =
      session.MODE === "combo" ? "Приглашение" : "Приглашения спикерам";
    $("lobbyHost").hidden = true;
    $("invite").hidden = false;
    $("nav").hidden = false;
    $("tab-run").hidden = false;
    $("hostCtrls").hidden = false;
    updateChips();
    wake.grabWake();
    startHostPeer();
  };
  let hostFails = 0;
  function hostRetryIn(ms, why) {
    clearTimeout(hostRetry);
    $("connChip").textContent = why;
    $("connChip").className = "chip lock";
    hostRetry = setTimeout(startHostPeer, ms);
  }
  function startHostPeer() {
    clearTimeout(hostRetry);
    const old = session.peer;
    session.peer = null;
    try {
      old && !old.destroyed && old.destroy();
    } catch (_) {}
    $("connChip").textContent = "подключаемся к серверу…";
    $("connChip").className = "chip idle";
    const p = new Peer(session.PREFIX + session.hostCode, { debug: 1 });
    session.peer = p;
    const live = () => session.peer === p && !p.destroyed;
    p.on("open", () => {
      if (!live()) return;
      hostFails = 0;
      $("bNewLink").hidden = true;
      updateChips();
    });
    p.on("error", (e) => {
      if (!live()) return;
      if (e.type === "unavailable-id") {
        hostFails++;
        if (hostFails >= 3) $("bNewLink").hidden = false;
        hostRetryIn(
          5000,
          `адрес комнаты ещё занят старой сессией, ждём… (${hostFails})`,
        );
      } else if (
        ["network", "server-error", "socket-error", "socket-closed"].includes(
          e.type,
        )
      ) {
        hostRetryIn(4000, "нет связи с сервером комнат, повторяем…");
      }
    });
    p.on("disconnected", () => {
      if (!live()) return;
      $("connChip").textContent = "восстанавливаем связь…";
      $("connChip").className = "chip lock";
      setTimeout(() => {
        if (live() && p.disconnected)
          try {
            p.reconnect();
          } catch (_) {
            hostRetryIn(3000, "восстанавливаем комнату…");
          }
      }, 1000);
    });
    p.on("connection", (c) => {
      if (!live()) return;
      c.on("data", (d) => {
        if (d.t === "hello") {
          const slot = d.slot;
          if ((slot !== 0 && slot !== 1) || (session.MODE === "combo" && slot === 0)) {
            try {
              c.send({ t: "busy" });
            } catch (_) {}
            setTimeout(() => c.close(), 500);
            return;
          }
          const old = session.G[slot];
          if (old && old.conn !== c) {
            try {
              old.conn.close();
            } catch (_) {}
            try {
              old.call && old.call.close();
            } catch (_) {}
            ui.dropTile("g" + slot);
          }
          session.G[slot] = {
            conn: c,
            call: null,
            vad: { on: false, t: 0, m: false, c: false },
            last: performance.now(),
            open: true,
            peerId: c.peer,
          };
          c.slot = slot;
          if (d.name) {
            session.cfg.names[slot] = d.name;
            session.eng.cfg.names[slot] = d.name;
            $("n" + slot).value = d.name;
          }
          audio.beep(660, 0.2);
          try {
            c.send({ t: "log", log: session.eng.log });
          } catch (_) {}
          if (pendingCalls[c.peer]) {
            answerCall(slot, pendingCalls[c.peer]);
            delete pendingCalls[c.peer];
          }
          sendPeers();
          updateChips();
          return;
        }
        const slot = c.slot;
        if (slot === undefined || !session.G[slot] || session.G[slot].conn !== c) return;
        session.G[slot].last = performance.now();
        if (d.t === "vad")
          session.G[slot].vad = {
            on: !!d.on,
            t: performance.now(),
            m: !!d.m,
            c: !!d.c,
          };
        else if (d.t === "lock") actions.requestLock(slot, !!d.on);
      });
      c.on("close", () => {
        const slot = c.slot;
        if (slot !== undefined && session.G[slot] && session.G[slot].conn === c)
          guestGone(slot);
      });
    });
    p.on("call", (cl) => {
      if (!live()) return;
      const slot = [0, 1].find(
        (i) => session.G[i] && session.G[i].open && session.G[i].peerId === cl.peer,
      );
      if (slot === undefined) {
        pendingCalls[cl.peer] = cl;
        return;
      }
      answerCall(slot, cl);
    });
  }
  function answerCall(slot, cl) {
    const g = session.G[slot];
    if (g.call && g.call !== cl) {
      try {
        g.call.close();
      } catch (_) {}
    }
    g.call = cl;
    cl.answer(session.MIC.stream);
    cl.on("stream", (st) => ui.attach("g" + slot, st));
  }
  function sendPeers() {
    if (session.MODE !== "mod") return;
    for (const i of [0, 1]) {
      if (!session.slotOpen(i)) continue;
      const o = 1 - i;
      try {
        session.G[i].conn.send({ t: "peers", id: session.slotOpen(o) ? session.G[o].peerId : null });
      } catch (_) {}
    }
  }
  function guestGone(slot) {
    const g = session.G[slot];
    if (!g) return;
    g.open = false;
    try {
      g.call && g.call.close();
    } catch (_) {}
    g.call = null;
    ui.dropTile("g" + slot);
    session.running = false;
    sendPeers();
    updateChips();
    audio.beep(330, 0.3);
  }
  $("bNewLink").onclick = () => {
    session.hostCode = rid();
    saveCode(session.hostCode);
    hostFails = 0;
    const base = location.origin + location.pathname + "#r=" + session.hostCode;
    $("linkBox0").value = base + "&s=1";
    $("linkBox1").value = base + "&s=2";
    $("bNewLink").hidden = true;
    startHostPeer();
  };
  document.querySelectorAll("[data-copy]").forEach(
    (btn) =>
      (btn.onclick = () => {
        const v = $("linkBox" + btn.dataset.copy).value;
        navigator.clipboard
          ?.writeText(v)
          .then(() => {
            btn.textContent = "Скопировано";
            setTimeout(() => (btn.textContent = "Скопировать"), 1500);
          })
          .catch(() => {
            $("linkBox" + btn.dataset.copy).select();
          });
      }),
  );
  document.querySelectorAll("[data-share]").forEach(
    (btn) =>
      (btn.onclick = () => {
        navigator
          .share({
            title: "Дебаты в «Арбитре эфира»",
            url: $("linkBox" + btn.dataset.share).value,
          })
          .catch(() => {});
      }),
  );

  /* ---------- guest networking ---------- */
  let guestName = "";
  let guestTry = null;
  session.lastHostMsg = 0;
  session.joining = false;
  session.guestLinked = false;
  session.hostConn = null;
  let hostCall = null;
  let peerCall = null;
  let otherPeerId = null;
  if (session.ROLE === "guest")
    $("guestTitle").textContent = `Вас пригласили на дебаты: Спикер ${session.ME + 1}`;
  $("bJoin").onclick = async () => {
    $("guestErr").textContent = "";
    $("bJoin").disabled = true;
    if (!session.MIC.stream) {
      try {
        await audio.openMic();
      } catch (e) {
        $("guestErr").textContent =
          "Нет доступа к микрофону. Разрешите его в настройках браузера для этого сайта и попробуйте снова.";
        $("bJoin").disabled = false;
        return;
      }
    }
    if (typeof Peer === "undefined") {
      $("guestErr").textContent =
        "Не загрузился модуль связи. Проверьте интернет и обновите страницу.";
      $("bJoin").disabled = false;
      return;
    }
    guestName = $("myNameG").value.trim();
    session.joining = true;
    startGuestPeer();
  };
  function guestStatus(t) {
    $("guestErr").textContent = t;
  }
  function guestRetryIn(ms, msg, fresh) {
    clearTimeout(guestTry);
    if (msg) guestStatus(msg);
    guestTry = setTimeout(() => {
      if (fresh) {
        const o = session.peer;
        session.peer = null;
        try {
          o && o.destroy();
        } catch (_) {}
      }
      startGuestPeer();
    }, ms);
  }
  function startGuestPeer() {
    clearTimeout(guestTry);
    if (!session.joining) return;
    if (session.peer && !session.peer.destroyed && !session.peer.disconnected && session.peer.open) {
      connectGuest();
      return;
    }
    const old = session.peer;
    session.peer = null;
    try {
      old && old.destroy();
    } catch (_) {}
    guestStatus("Подключаемся…");
    $("bJoin").textContent = "Подключаемся…";
    const p = new Peer({ debug: 1 });
    session.peer = p;
    const live = () => session.peer === p && !p.destroyed;
    p.on("open", () => {
      if (live()) connectGuest();
    });
    p.on("error", (e) => {
      if (!live()) return;
      if (e.type === "peer-unavailable") {
        if (otherPeerId && String(e.message || "").includes(otherPeerId))
          return; // the other speaker left; the host will update us
        if (session.guestLinked) return;
        guestRetryIn(
          3000,
          "Ищем комнату… Модератор, держите страницу «Арбитра» открытой. Повтор через 3 с.",
          false,
        );
      } else if (
        [
          "network",
          "server-error",
          "socket-error",
          "socket-closed",
          "disconnected",
        ].includes(e.type)
      )
        guestRetryIn(3000, "Нет связи с сервером. Пробуем снова…", true);
    });
    p.on("disconnected", () => {
      if (!live()) return;
      setTimeout(() => {
        if (live() && p.disconnected)
          try {
            p.reconnect();
          } catch (_) {
            guestRetryIn(3000, null, true);
          }
      }, 1000);
    });
    p.on("call", (cl) => {
      // only the other speaker calls us
      if (!live()) return;
      if (peerCall && peerCall !== cl) {
        try {
          peerCall.close();
        } catch (_) {}
      }
      peerCall = cl;
      cl.answer(session.MIC.stream);
      cl.on("stream", (st) => ui.attach("peer", st));
      cl.on("close", () => {
        if (peerCall === cl) {
          peerCall = null;
          ui.dropTile("peer");
        }
      });
    });
  }
  function connectGuest() {
    const host = session.PREFIX + session.roomFromHash;
    try {
      session.hostConn && session.hostConn.close();
    } catch (_) {}
    try {
      hostCall && hostCall.close();
    } catch (_) {}
    const c = session.peer.connect(host, { reliable: true, serialization: "json" });
    session.hostConn = c;
    c.on("open", () => {
      session.guestLinked = true;
      session.lastHostMsg = performance.now();
      c.send({ t: "hello", name: guestName, slot: session.ME });
      $("lobbyGuest").hidden = true;
      $("nav").hidden = false;
      $("tab-run").hidden = false;
      $("guestHint").hidden = false;
      $("tabCfgBtn").hidden = true;
      hostCall = session.peer.call(host, session.MIC.stream);
      hostCall.on("stream", (st) => ui.attach("host", st));
      wake.grabWake();
      audio.beep(660, 0.2);
    });
    c.on("data", (d) => {
      session.lastHostMsg = performance.now();
      if (d.t === "state") {
        const prevNow = session.snap && session.snap.ph ? session.snap.ph.idx : null;
        session.snap = d.s;
        if (prevNow !== null && session.snap.ph && session.snap.ph.idx !== prevNow)
          audio.beep(660, 0.25);
      } else if (d.t === "log") {
        session.logCache = d.log;
        if (!$("tab-log").hidden) ui.renderLog();
      } else if (d.t === "peers") handlePeers(d.id);
      else if (d.t === "busy") {
        session.joining = false;
        session.guestLinked = false;
        guestStatus(
          "Это место уже занято или ссылка не для этой роли. Попросите у модератора правильную ссылку.",
        );
        $("bJoin").disabled = false;
        $("bJoin").textContent = "Войти";
        $("lobbyGuest").hidden = false;
        $("tab-run").hidden = true;
        $("nav").hidden = true;
      }
    });
    c.on("close", () => {
      if (session.hostConn === c) hostGone();
    });
  }
  function handlePeers(id) {
    if (!id) {
      if (peerCall) {
        try {
          peerCall.close();
        } catch (_) {}
        peerCall = null;
      }
      ui.dropTile("peer");
      otherPeerId = null;
      return;
    }
    if (id === otherPeerId && peerCall) return;
    otherPeerId = id;
    if (session.ME === 1) {
      // speaker 2 places the call so the pair does not dial each other twice
      if (peerCall) {
        try {
          peerCall.close();
        } catch (_) {}
      }
      const cl = session.peer.call(id, session.MIC.stream);
      peerCall = cl;
      cl.on("stream", (st) => ui.attach("peer", st));
      cl.on("close", () => {
        if (peerCall === cl) {
          peerCall = null;
          ui.dropTile("peer");
        }
      });
    }
  }
  function hostGone() {
    session.guestLinked = false;
    audio.setMyMic(true);
    try {
      hostCall && hostCall.close();
    } catch (_) {}
    hostCall = null;
    ui.dropTile("host");
    if (session.joining) guestTry = setTimeout(startGuestPeer, 2000);
  }


  return { speakersPresent, rid, savedCode, saveCode, broadcast, updateChips, hostRetryIn, startHostPeer, answerCall, sendPeers, guestGone, guestStatus, guestRetryIn, startGuestPeer, connectGuest, handlePeers, hostGone };
}
