// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine, fmt } from './engine.js';
export function createConfig(session, dependencies) {
  const { audio, ui, network, wake, config, actions } = dependencies;
  /* ---------- settings ---------- */
  function fillCfg() {
    $("n0").value = session.cfg.names[0];
    $("n1").value = session.cfg.names[1];
    $("lim").value = +(session.cfg.lim / 60).toFixed(3);
    $("zt").value = session.cfg.zt ?? 5;
    $("zfee").value = session.cfg.zfee ?? 2;
    const tb = $("pairs");
    tb.innerHTML = "";
    session.cfg.pairs.forEach((p, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="num">${i + 1}</td><td><input type="number" id="pt${i}" min="0.1" step="any" value="${+(p.t / 60).toFixed(3)}"></td><td><select id="pi${i}"><option value="0">0</option><option value="1">1</option></select></td><td><input type="number" id="pf${i}" min="1" step="1" value="${p.fee}"></td><td><input type="checkbox" id="pk${i}" ${p.k ? "checked" : ""} aria-label="Период K после пары ${i + 1}"></td><td><input type="number" id="pkt${i}" min="0.1" step="any" value="${+(p.kt / 60).toFixed(3)}"></td><td><button class="btn" data-del="${i}" aria-label="Удалить пару ${i + 1}">×</button></td>`;
      tb.appendChild(tr);
      $("pi" + i).value = String(p.int);
    });
    tb.querySelectorAll("[data-del]").forEach(
      (b) =>
        (b.onclick = () => {
          readCfg();
          if (session.cfg.pairs.length > 1) {
            session.cfg.pairs.splice(+b.dataset.del, 1);
            fillCfg();
          }
        }),
    );
  }
  function readCfg() {
    const pairs = session.cfg.pairs.map((_, i) => ({
      t: Math.max(5, Math.round(60 * (+$("pt" + i).value || 1))),
      int: +$("pi" + i).value,
      fee: Math.max(1, Math.round(+$("pf" + i).value || 1)),
      k: $("pk" + i).checked,
      kt: Math.max(5, Math.round(60 * (+$("pkt" + i).value || 1))),
    }));
    session.cfg = {
      names: [
        $("n0").value.trim() || "Спикер 1",
        $("n1").value.trim() || "Спикер 2",
      ],
      lim: Math.max(5, Math.round(60 * (+$("lim").value || 3))),
      zt: Math.max(0, Math.round(+$("zt").value || 0)),
      zfee: Math.max(0, +$("zfee").value || 0),
      pairs,
    };
  }
  $("bAdd").onclick = () => {
    readCfg();
    session.cfg.pairs.push({ t: 300, int: 1, fee: 1, k: true, kt: 300 });
    fillCfg();
  };
  $("bApply").onclick = () => {
    readCfg();
    try {
      localStorage.setItem("arbiter.online.cfg", JSON.stringify(session.cfg));
    } catch (e) {}
    session.eng = new Engine(session.cfg);
    session.running = false;
    session.lastPhaseObj = session.eng.cur;
    session.lastLogLen = -1;
    document.querySelector('nav button[data-tab="run"]').click();
  };


  return { fillCfg, readCfg };
}
