// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import { $ } from './dom.js';
import { Engine, fmt } from './engine.js';
export function createWake(session, dependencies) {
  const { audio, ui, network, wake, config, actions } = dependencies;
  /* ---------- watchdogs and wake ---------- */
  async function grabWake() {
    try {
      session.wake = await navigator.wakeLock?.request("screen");
      session.wake &&
        session.wake.addEventListener("release", () => {
          session.wake = null;
        });
    } catch (e) {
      session.wake = null;
    }
  }
  function releaseWake() {
    try {
      session.wake && session.wake.release();
    } catch (e) {}
    session.wake = null;
  }
  setInterval(() => {
    const now = performance.now();
    if (session.ROLE === "host")
      for (const i of [0, 1])
        if (session.slotOpen(i) && now - session.G[i].last > 6000) {
          try {
            session.G[i].conn.close();
          } catch (_) {}
          network.guestGone(i);
        }
    if (session.ROLE === "guest" && session.guestLinked && now - session.lastHostMsg > 6000) {
      try {
        session.hostConn && session.hostConn.close();
      } catch (_) {}
      network.hostGone();
    }
  }, 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (session.wake === null && (session.hostCode || session.joining)) grabWake();
    if (session.ROLE === "host" && session.hostCode && (!session.peer || session.peer.destroyed))
      network.startHostPeer();
    if (
      session.ROLE === "guest" &&
      session.joining &&
      !session.guestLinked &&
      (!session.peer || session.peer.destroyed)
    )
      network.startGuestPeer();
  });


  return { grabWake, releaseWake };
}
