// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
// ENGINE START
  function fmt(sec) {
    const s = Math.round(sec);
    const a = Math.abs(s);
    return (
      (s < 0 ? "−" : "") +
      Math.floor(a / 60) +
      ":" +
      String(a % 60).padStart(2, "0")
    );
  }
  function buildPlan(cfg) {
    const q = [];
    cfg.pairs.forEach((p, n) => {
      q.push({ type: "block", n, owner: 0, dur: p.t });
      q.push({ type: "block", n, owner: 1, dur: p.t });
      q.push({ type: "check", src: "pair", n });
      if (p.k) {
        q.push({ type: "k", n, dur: p.kt });
        q.push({ type: "check", src: "k", n });
      }
    });
    q.push({ type: "final" });
    return q;
  }
  class Engine {
    constructor(cfg) {
      this.cfg = cfg;
      this.A = 0;
      this.q = buildPlan(cfg);
      this.i = -1;
      this.log = [];
      this.pair = {};
      this.kres = {};
      this.cur = null;
      this.done = false;
      this.advance();
    }
    nm(s) {
      return this.cfg.names[s];
    }
    L(text, cls) {
      this.log.push({ text, cls: cls || "" });
    }
    zt() {
      return this.cfg.zt ?? 5;
    }
    zfee() {
      return this.cfg.zfee ?? 2;
    }
    allowed(ph, s) {
      if (ph.type === "block") {
        if (s === ph.owner) return true;
        if (this.cfg.pairs[ph.n].int !== 1) return false;
        return !(
          this.cur &&
          this.cur.ph === ph &&
          this.cur.lock.state === "on"
        ); // Z: the owner has shut the opponent out
      }
      if (ph.type === "k") return true;
      return s === ph.who;
    }
    lockAvailable() {
      const c = this.cur;
      return !!(c && c.ph.type === "block" && this.cfg.pairs[c.ph.n].int === 1);
    }
    lockStart() {
      const c = this.cur;
      if (!this.lockAvailable() || c.lock.state !== "off") return false;
      c.lock.uses++;
      const t = this.zt();
      if (t <= 0) {
        c.lock.state = "on";
        c.lock.left = 0;
      } else {
        c.lock.state = "count";
        c.lock.left = t;
      }
      return true;
    }
    lockStop() {
      const c = this.cur;
      if (!c || c.lock.state === "off") return false;
      c.lock.state = "off";
      c.lock.left = 0;
      return true;
    }
    advance() {
      this.i++;
      while (this.i < this.q.length) {
        const ph = this.q[this.i];
        if (ph.type === "check") {
          this.runCheck(ph);
          this.i++;
          continue;
        }
        if (ph.type === "final") {
          if (Math.abs(this.A) < 0.5) {
            this.L(
              "Все блоки исчерпаны, AccFee = 0: заключительное слово не требуется.",
              "g",
            );
            this.i++;
            continue;
          }
          ph.who = this.A > 0 ? 1 : 0;
          ph.dur = Math.abs(this.A);
          this.L(
            `Все блоки исчерпаны. Отрицательный AccFee у участника «${this.nm(ph.who)}» → заключительное слово ${fmt(ph.dur)}.`,
            "g",
          );
        }
        this.cur = {
          ph,
          elapsed: 0,
          talk: [0, 0],
          blocked: [0, 0],
          lock: { state: "off", left: 0, time: 0, uses: 0 },
        };
        return;
      }
      this.cur = null;
      this.done = true;
      this.L("Дебаты завершены.", "h");
    }
    tick(dt, act) {
      const c = this.cur;
      if (!c) return false;
      const step = Math.min(dt, c.ph.dur - c.elapsed);
      c.elapsed += step;
      const L = c.lock;
      if (L.state === "count") {
        L.left -= step;
        if (L.left <= 0) {
          L.left = 0;
          L.state = "on";
        }
      } else if (L.state === "on") L.time += step;
      for (const s of [0, 1])
        if (act[s]) {
          if (this.allowed(c.ph, s)) c.talk[s] += step;
          else c.blocked[s] += step;
        }
      if (c.elapsed >= c.ph.dur - 1e-9) {
        this.finish();
        return true;
      }
      return false;
    }
    finish() {
      const c = this.cur,
        ph = c.ph;
      if (!c) return;
      if (ph.type === "block") {
        const o = 1 - ph.owner,
          p = this.pair[ph.n] || (this.pair[ph.n] = { int: [0, 0], z: [0, 0] });
        p.int[o] = c.talk[o];
        p.z[ph.owner] = c.lock.time;
        if (ph.owner === 0) this.L(`Пара ${ph.n + 1}`, "h");
        let t = `Блок «${this.nm(ph.owner)}» (${fmt(c.elapsed)}): говорил ${fmt(c.talk[ph.owner])}; «${this.nm(o)}» перебивал ${fmt(c.talk[o])}.`;
        if (c.lock.uses > 0)
          t += ` Запрещал(а) перебивать ${c.lock.uses} раз(а): у «${this.nm(o)}» был выключен микрофон ${fmt(c.lock.time)} (Z.fee ×${this.zfee()}).`;
        if (c.blocked[o] > 0.5)
          t += ` Речь при выключенном микрофоне (${fmt(c.blocked[o])}) не учитывается.`;
        this.L(t);
      } else if (ph.type === "k") {
        this.kres[ph.n] = [c.talk[0], c.talk[1]];
        this.L(`Период K.${ph.n + 1}`, "h");
        this.L(
          `Равный эфир ${fmt(c.elapsed)}: «${this.nm(0)}» ${fmt(c.talk[0])}, «${this.nm(1)}» ${fmt(c.talk[1])}.`,
        );
      } else if (ph.type === "add") {
        const fact = Math.min(c.elapsed, ph.dur),
          prev = this.A;
        this.A += ph.pen === 0 ? -fact : fact;
        const pi = ph.pen + 1,
          pv = ph.pen === 0 ? prev : -prev,
          nv = ph.pen === 0 ? this.A : -this.A;
        this.L(
          `T.add.${ph.who + 1}: использовано ${fmt(fact)} из ${fmt(ph.dur)}.`,
        );
        this.L(
          `AccFee.${pi} = ${fmt(pv)} − ${fmt(fact)} = ${fmt(nv)};  AccFee.${ph.who + 1} = ${fmt(-nv)}`,
          "f",
        );
      } else if (ph.type === "final") {
        this.L(
          `Заключительное слово «${this.nm(ph.who)}»: использовано ${fmt(Math.min(c.elapsed, ph.dur))} из ${fmt(ph.dur)}.`,
        );
      }
      this.advance();
    }
    runCheck(ph) {
      const prev = this.A,
        n = ph.n;
      if (ph.src === "pair") {
        const p = this.cfg.pairs[n],
          fee = p.int ? p.fee : 0,
          T = this.pair[n] ? this.pair[n].int : [0, 0],
          Z = (this.pair[n] && this.pair[n].z) || [0, 0],
          zf = this.zfee();
        this.A = prev + T[0] * fee - T[1] * fee + Z[0] * zf - Z[1] * zf;
        const zs =
          Z[0] > 0.5 || Z[1] > 0.5
            ? ` + ${fmt(Z[0])}×${zf} − ${fmt(Z[1])}×${zf}`
            : "";
        this.L(
          `AccFee.1 = ${fmt(prev)} + ${fmt(T[0])}×${fee} − ${fmt(T[1])}×${fee}${zs} + 0 = ${fmt(this.A)};  AccFee.2 = ${fmt(-this.A)}`,
          "f",
        );
      } else {
        const k = this.kres[n] || [0, 0];
        this.A = prev + k[0] - k[1];
        this.L(
          `AccFee.1 = ${fmt(prev)} + 0 − 0 + (${fmt(k[0])} − ${fmt(k[1])}) = ${fmt(this.A)};  AccFee.2 = ${fmt(-this.A)}`,
          "f",
        );
      }
      const last = !this.q
        .slice(this.i + 1)
        .some((x) => x.type === "block" || x.type === "k");
      if (last) return;
      const lim = this.cfg.lim;
      if (this.A >= lim - 1e-6) {
        this.q.splice(this.i + 1, 0, {
          type: "add",
          who: 1,
          pen: 0,
          dur: this.A,
        });
        this.L(
          `AccFee.1 ≥ Lim.fee (${fmt(lim)}) → «${this.nm(1)}» получает T.add = ${fmt(this.A)} без перебиваний.`,
          "w",
        );
      } else if (-this.A >= lim - 1e-6) {
        this.q.splice(this.i + 1, 0, {
          type: "add",
          who: 0,
          pen: 1,
          dur: -this.A,
        });
        this.L(
          `AccFee.2 ≥ Lim.fee (${fmt(lim)}) → «${this.nm(0)}» получает T.add = ${fmt(-this.A)} без перебиваний.`,
          "w",
        );
      } else
        this.L(
          `Lim.fee (${fmt(lim)}) не преодолён, впереди ещё блоки → T.add не даётся.`,
        );
    }
  }
  function replay(cfg, script) {
    const e = new Engine(cfg);
    for (const it of script) {
      if (!e.cur) break;
      const c = e.cur;
      c.elapsed = it.elapsed ?? c.ph.dur;
      c.talk = it.talk || [0, 0];
      e.finish();
    }
    return e;
  }

export { fmt, buildPlan, Engine, replay };
