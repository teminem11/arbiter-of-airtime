# Existing behaviors and future work

These observations were not silently fixed in the structural refactor. Some may be deliberate protocol or prototype choices; changes require separate review.

- `Engine.finish()` reads `cur.ph` before checking whether `cur` exists. Calling it after completion throws. Existing application controls guard calls.
- A tick is clipped at a phase boundary and its remaining time is discarded. Background timer throttling can therefore affect accounting. No catch-up logic was added.
- The Z countdown transition blocks the opponent for the whole transition tick but charges no Z time for it. Fractional Z durations can affect balances without their terms appearing in the displayed formula when both are at most 0.5 seconds.
- Final time logs use but does not reduce AccFee. Partial T.add uses elapsed time even if the recipient is silent.
- Interruption means allowed speech during the opponent's block, including speech while the owner is silent.
- Stored configuration is parsed but not structurally validated. Malformed yet valid JSON can break startup or settings. The engine also assumes a valid configuration and nonnegative elapsed increments.
- A valid new connection to an already assigned speaker slot replaces its previous connection. The busy response rejects invalid roles, rather than enforcing exclusive authenticated ownership of an occupied slot.
- Incoming media calls are associated by peer identity, and pending calls can remain in memory. There is no application-level authentication or room access control beyond invitation codes.
- The microphone analysis track is cloned and remains active during transmission mute. No stream/audio-context teardown is present. The wake-release helper exists but has no original call site.
- Reconnection preserves the original retry/watchdog implementation. Session storage retains a host room code for up to 12 hours; reloading the host does not restore a running debate's engine state.
- Share, clipboard, wake lock, vibration, autoplay and media permission behavior depend on the browser and secure context. VAD is a simple adaptive energy threshold, with a 350 ms hold; it is not speaker recognition.
- The application relies on an external PeerJS CDN and default signaling configuration; this refactor adds no relay configuration. NAT/firewall behavior and mobile background operation remain unverified.
- The original HTML omits a doctype and uses quirks mode. That mode and all inline style attributes are preserved to avoid layout changes. Modernizing markup is separate work.

Real-device acceptance testing remains necessary for both moderator modes, audio/video in both directions, independent speaker-to-speaker media, local mute and camera toggles, VAD under noise/echo, lock requests, live logs, clipboard/share, network loss, watchdog pauses, reload/rejoin, occupied room IDs and mobile visibility changes.
