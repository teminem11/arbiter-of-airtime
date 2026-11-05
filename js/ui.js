// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine, fmt } from './engine.js';
export function createUi(session, dependencies) {
  const { audio, ui, network, wake, config, actions } = dependencies;
  /* ---------- tabs ---------- */
  session.hostCode = null;
  document.querySelectorAll("nav button").forEach(
    (b) =>
      (b.onclick = () => {
        document
          .querySelectorAll("nav button")
          .forEach((x) => x.setAttribute("aria-selected", x === b));
        ["run", "cfg", "log"].forEach(
          (t) => ($("tab-" + t).hidden = t !== b.dataset.tab),
        );
        if (session.ROLE === "host" && !session.hostCode) {
          $("tab-run").hidden = true;
          $("lobbyHost").hidden = b.dataset.tab !== "run";
        }
        if (session.ROLE === "host" && session.hostCode)
          $("invite").hidden = b.dataset.tab !== "run";
        if (b.dataset.tab === "log") renderLog();
      }),
  );


  /* ---------- video tiles ---------- */
  session.tiles = {};
  function tile(key) {
    if (session.tiles[key]) return session.tiles[key];
    const w = document.createElement("div");
    w.className = "tile";
    const v = document.createElement("video");
    v.autoplay = true;
    v.playsInline = true;
    v.setAttribute("playsinline", "");
    const nc = document.createElement("div");
    nc.className = "nocam";
    const lb = document.createElement("div");
    lb.className = "tlabel";
    w.append(v, nc, lb);
    $("tiles").appendChild(w);
    return (session.tiles[key] = { w, v, nc, lb });
  }
  function attach(key, stream) {
    const t = tile(key);
    t.v.srcObject = stream;
    t.v.play().catch(() => {});
  }
  function dropTile(key) {
    const t = session.tiles[key];
    if (t) {
      t.v.srcObject = null;
      t.w.remove();
      delete session.tiles[key];
    }
  }

  /* ---------- phase descriptions ---------- */
  function describe(ph, N) {
    if (ph.type === "block") {
      const p = session.eng.cfg.pairs[ph.n],
        o = 1 - ph.owner;
      return {
        title: `Пара ${ph.n + 1} · выступает ${N[ph.owner]}`,
        chips: p.int
          ? [["fee", `Перебивать можно · штраф ×${p.fee}`]]
          : [["lock", `Микрофон ${N[o]} выключен`]],
        owner: ph.owner,
        fee: p.int ? p.fee : 0,
      };
    }
    if (ph.type === "k")
      return {
        title: `K.${ph.n + 1} · равный доступ к эфиру`,
        chips: [["free", "Свободный спор, говорят оба"]],
      };
    if (ph.type === "add")
      return {
        title: `Доп. время · ${N[ph.who]}`,
        chips: [
          ["lock", "Перебивать нельзя"],
          ["c" + (ph.who + 1), `Компенсация за перебор ${N[ph.pen]}`],
        ],
        owner: ph.who,
      };
    return {
      title: `Заключительное слово · ${N[ph.who]}`,
      chips: [["lock", "Перебивать нельзя"]],
      owner: ph.who,
    };
  }
  function planLabel(ph, N) {
    if (ph.type === "block") return `Пара ${ph.n + 1}: ${N[ph.owner]}`;
    if (ph.type === "k") return `K.${ph.n + 1}: равный эфир`;
    if (ph.type === "add") return `T.add: ${N[ph.who]}`;
    return "Заключительное слово";
  }


  function makeSnap(sp, myOn) {
    const N = session.eng.cfg.names,
      c = session.eng.cur;
    const phases = session.eng.q.filter(
      (x) =>
        x.type !== "check" &&
        !(x.type === "final" && x.dur === undefined && session.eng.done),
    );
    const curIdx = c ? phases.indexOf(c.ph) : phases.length;
    const pres = network.speakersPresent();
    const gv = (i) => (session.G[i] ? session.G[i].vad : { m: false, c: false });
    const s = {
      names: N,
      lim: session.eng.cfg.lim,
      A: session.eng.A,
      running: session.running,
      done: session.eng.done,
      mode: session.MODE,
      modName: session.modName,
      conn: pres,
      connected: pres[0] && pres[1],
      speaking: sp,
      selfMuted: [
        session.MODE === "combo" ? session.selfMute : session.slotOpen(0) && gv(0).m,
        session.slotOpen(1) && gv(1).m,
      ],
      cam: [
        session.MODE === "combo" ? session.camOn() : session.slotOpen(0) && gv(0).c,
        session.slotOpen(1) && gv(1).c,
      ],
      modCam: session.camOn(),
      modSpeaking: session.MODE === "mod" && myOn && !session.selfMute,
      plan: phases.map((ph, i) => ({
        l: planLabel(ph, N),
        d: ph.dur,
        st: i < curIdx ? "done" : i === curIdx ? "now" : "",
      })),
      ph: null,
      allowed: [true, true],
    };
    if (c) {
      const d = describe(c.ph, N);
      const Lk = c.lock,
        zf = session.eng.zfee();
      s.lock = {
        state: Lk.state,
        left: Lk.left,
        time: Lk.time,
        avail: session.eng.lockAvailable(),
        owner: c.ph.type === "block" ? c.ph.owner : null,
        zfee: zf,
      };
      if (Lk.state === "count")
        d.chips = d.chips.concat([
          ["lock", `Запрет перебивать через ${Math.ceil(Lk.left)} с`],
        ]);
      else if (Lk.state === "on")
        d.chips = d.chips.concat([
          ["lock", `Перебивать запрещено · ${fmt(Lk.time)} × ${zf}`],
        ]);
      s.ph = {
        idx: curIdx,
        total: phases.length,
        title: d.title,
        chips: d.chips,
        dur: c.ph.dur,
        elapsed: c.elapsed,
        talk: c.talk,
        owner: d.owner,
        fee: d.fee || 0,
        type: c.ph.type,
      };
      if (session.running) s.allowed = [session.eng.allowed(c.ph, 0), session.eng.allowed(c.ph, 1)];
    }
    return s;
  }

  /* ---------- render (all devices) ---------- */
  function viewerIndex(s) {
    return session.ROLE === "host" ? (s.mode === "combo" ? 0 : -1) : session.ME;
  }
  function render(s) {
    if (!s) return;
    const N = s.names,
      me = viewerIndex(s);
    $("nm0").textContent = $("bn0").textContent = N[0];
    $("nm1").textContent = $("bn1").textContent = N[1];
    renderTiles(s);
    const b = $("myBanner");
    let cls = "",
      txt = "";
    const nConn = (s.conn[0] ? 1 : 0) + (s.conn[1] ? 1 : 0);
    if (session.ROLE === "guest" && !session.guestLinked) {
      txt = "Связь с модератором потеряна. Переподключаемся…";
      cls = "lock";
    } else if (me === -1) {
      if (!s.connected) {
        txt = `Ждём спикеров: подключено ${nConn} из 2`;
        cls = "idle";
      } else if (s.done) {
        txt = "Дебаты завершены";
        cls = "idle";
      } else {
        txt = session.selfMute
          ? "Вы модератор. Ваш микрофон выключен вами"
          : "Вы модератор: вас слышат всегда, ваша речь не учитывается";
        cls = session.selfMute ? "lock" : "free";
      }
    } else if (!s.connected) {
      txt =
        session.ROLE === "host"
          ? "Собеседник ещё не подключился"
          : "Ждём второго участника";
      cls = "idle";
    } else if (s.done) {
      txt = "Дебаты завершены";
      cls = "idle";
    } else if (!s.running) {
      txt = "Пауза: микрофоны спикеров включены";
      cls = "idle";
    } else if (!s.allowed[me]) {
      txt =
        s.lock && s.lock.state === "on" && s.lock.owner !== me
          ? "Оппонент запретил перебивать: ваш микрофон выключен"
          : "Ваш микрофон выключен";
      cls = "lock";
    } else if (session.selfMute) {
      txt = "Вы выключили свой микрофон: речь не учитывается";
      cls = "lock";
    } else if (s.ph.type === "k") {
      txt = "Свободный спор: говорите оба";
      cls = "free";
    } else if (s.ph.owner === me && s.lock && s.lock.state === "count") {
      txt = `Оппонент не сможет вас перебивать через ${Math.ceil(s.lock.left)} с`;
      cls = "mine";
    } else if (s.ph.owner === me && s.lock && s.lock.state === "on") {
      txt = `Оппонент не может вас перебивать · вам в штраф ${fmt(s.lock.time)} × ${s.lock.zfee}`;
      cls = "mine";
    } else if (
      s.ph.owner !== undefined &&
      s.ph.owner !== me &&
      s.lock &&
      s.lock.state === "count"
    ) {
      txt = `Оппонент запретил перебивать: микрофон выключится через ${Math.ceil(s.lock.left)} с`;
      cls = "lock";
    } else if (s.ph.owner === me) {
      txt =
        s.ph.type === "block"
          ? "Ваше время"
          : s.ph.type === "add"
            ? "Ваше дополнительное время"
            : "Ваше заключительное слово";
      cls = "mine";
    } else {
      txt = `Перебивать можно, но секунда идёт за ${s.ph.fee}`;
      cls = "fee";
    }
    b.textContent = txt;
    b.className = "banner " + cls;
    const lb = $("bLock"),
      canLock =
        me >= 0 &&
        s.running &&
        s.connected &&
        s.lock &&
        s.lock.avail &&
        s.lock.owner === me;
    lb.hidden = !canLock;
    if (canLock) {
      const off = s.lock.state === "off";
      lb.textContent = off ? "Запретить перебивать" : "Разрешить перебивать";
      lb.setAttribute("aria-pressed", !off);
    }
    const ls = s.lock ? s.lock.state : "off";
    if (ls !== lastLockSeen) {
      if (ls === "count") audio.beep(520, 0.2);
      else if (ls === "on") audio.beep(400, 0.3);
      lastLockSeen = ls;
    }
    if (s.ph) {
      $("phStep").textContent =
        `Фаза ${s.ph.idx + 1} из ${s.ph.total}${s.running ? "" : " · пауза"}`;
      $("phDur").textContent = fmt(s.ph.dur);
      $("phTitle").textContent = s.ph.title;
      $("clock").textContent = fmt(
        Math.max(0, Math.ceil(s.ph.dur - s.ph.elapsed)),
      );
      $("bar").style.width = (100 * s.ph.elapsed) / s.ph.dur + "%";
      $("chips").innerHTML = "";
      s.ph.chips.forEach(([k, t]) => {
        const x = document.createElement("span");
        x.className = "chip " + k;
        x.textContent = t;
        $("chips").appendChild(x);
      });
      for (const i of [0, 1]) {
        $("talk" + i).textContent = fmt(s.ph.talk[i]);
        const sm = s.selfMuted && s.selfMuted[i];
        $("sub" + i).textContent = !s.conn[i]
          ? "не подключён"
          : sm
            ? "выключил(а) микрофон"
            : !s.allowed[i]
              ? "микрофон выключен"
              : s.ph.owner === undefined
                ? "в этом споре"
                : s.ph.owner === i
                  ? "своё время"
                  : "перебивал";
      }
    } else {
      $("phStep").textContent = "Готово";
      $("phTitle").textContent = "Итоги во вкладке «Журнал»";
      $("clock").textContent = "0:00";
      $("bar").style.width = "100%";
      $("chips").innerHTML = "";
      $("phDur").textContent = "";
    }
    for (const i of [0, 1]) {
      $("pad" + i).classList.toggle("on", !!s.speaking[i]);
      $("pad" + i).classList.toggle("muted", !s.allowed[i] || !s.conn[i]);
      $("pad" + i).classList.toggle("me", i === me);
    }
    const A = s.A,
      lim = s.lim,
      span = Math.max(lim * 2, Math.abs(A) * 1.2, 60);
    $("acc0").textContent = fmt(A);
    $("acc1").textContent = fmt(-A);
    $("limTxt").textContent = "Lim.fee " + fmt(lim);
    $("limL").style.left = 50 - (50 * lim) / span + "%";
    $("limR").style.left = 50 + (50 * lim) / span + "%";
    $("mark").style.left = 50 - (50 * A) / span + "%";
    const ol = $("plan");
    ol.innerHTML = "";
    s.plan.forEach((p) => {
      const li = document.createElement("li");
      li.className = p.st;
      const a = document.createElement("span");
      a.textContent = p.l;
      const c = document.createElement("span");
      c.className = "num";
      c.textContent = p.d !== undefined ? fmt(p.d) : "по итогу";
      li.append(a, c);
      ol.appendChild(li);
    });
    if (session.ROLE === "host") {
      $("bStart").textContent = s.done
        ? "Завершено"
        : session.running
          ? "Пауза"
          : s.ph && s.ph.elapsed > 0
            ? "Продолжить"
            : "Старт";
      $("bStart").disabled = s.done;
      $("bEnd").disabled = !s.ph;
    }
    $("myLv").style.width = session.MIC.lv + "%";
    $("myMicTxt").textContent = !session.MIC.track
      ? "нет доступа"
      : session.selfMute
        ? "выключен вами"
        : session.MIC.track.enabled
          ? session.MIC.on
            ? "говорите"
            : "слышу"
          : "выключен";
  }
  let lastLockSeen = "off";
  function renderTiles(s) {
    const items = [];
    if (session.ROLE === "host") {
      for (const i of [0, 1])
        if (session.tiles["g" + i])
          items.push([
            "g" + i,
            s.names[i],
            s.speaking[i],
            s.cam[i],
            String(i),
            !s.allowed[i],
          ]);
    } else {
      if (session.tiles.host) {
        if (s.mode === "combo")
          items.push([
            "host",
            s.names[0],
            s.speaking[0],
            s.cam[0],
            "0",
            !s.allowed[0],
          ]);
        else
          items.push([
            "host",
            s.modName + " · модератор",
            s.modSpeaking,
            s.modCam,
            "m",
            false,
          ]);
      }
      if (session.tiles.peer) {
        const o = 1 - session.ME;
        items.push([
          "peer",
          s.names[o],
          s.speaking[o],
          s.cam[o],
          String(o),
          !s.allowed[o],
        ]);
      }
    }
    for (const [k, name, spk, cam, ds, mut] of items) {
      const t = session.tiles[k];
      t.w.dataset.s = ds;
      t.w.classList.toggle("talk", !!spk);
      t.nc.hidden = !!cam;
      t.nc.textContent = name + ": без видео";
      t.lb.textContent = name + (mut ? " · без звука" : "");
    }
    $("tilesEmpty").hidden = items.length > 0;
    $("tiles").dataset.n = items.length;
  }
  function renderLog() {
    const box = $("log");
    box.innerHTML = "";
    const items = session.ROLE === "host" ? (session.eng ? session.eng.log : []) : session.logCache;
    if (!items.length) {
      const d = document.createElement("div");
      d.className = "hint";
      d.textContent = "Записи появятся после первой завершённой фазы.";
      box.appendChild(d);
      return;
    }
    items.forEach((it) => {
      const d = document.createElement("div");
      d.className = it.cls;
      d.textContent = it.text;
      box.appendChild(d);
    });
  }


  return { tile, attach, dropTile, describe, planLabel, makeSnap, viewerIndex, render, renderTiles, renderLog };
}
