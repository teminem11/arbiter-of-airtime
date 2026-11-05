// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { DEMO_CFG } from './examples.js';
export function createSession() {
  const session = {};
  
  session.wake = null;
  session.PREFIX = "arbiter-efira-";
  session.HP = new URLSearchParams(location.hash.slice(1));
  session.roomFromHash = session.HP.get("r");
  session.ROLE = session.roomFromHash ? "guest" : "host";
  session.MODE = "combo"; // host: 'combo' (host is speaker 1) or 'mod' (host only moderates)
  session.ME = session.ROLE === "guest" ? (session.HP.get("s") === "1" ? 0 : 1) : 0; // speaker index of this device; -1 = pure moderator
  session.cfg = JSON.parse(JSON.stringify(DEMO_CFG));
  try {
    const s = localStorage.getItem("arbiter.online.cfg");
    if (s) session.cfg = JSON.parse(s);
  } catch (e) {}
  session.modName = "Модератор";
  session.eng = null;
  session.running = false;
  session.snap = null;
  session.logCache = [];
  session.peer = null;
  session.selfMute = false;
  session.lastAllowed = true;


  return session;
}
