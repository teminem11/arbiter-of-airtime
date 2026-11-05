# Current mathematical protocol

Author of the idea and fair discussion protocol: **Leonid V. Postnov**.

This document describes the executable v10 behavior; it does not redefine the protocol. Internal speaker indexes are 0 and 1; displayed speaker numbers are 1 and 2. All engine durations and balances are in seconds. Display formatting rounds seconds; the engine retains floating-point values.

## Schedule and state

For each configured pair N, the queue contains Speaker 1's block, Speaker 2's block, a pair accounting check, and optionally an equal-access period K followed by a K accounting check. A final placeholder follows all pairs. Checks execute automatically when advancing and are not timed phases. Each active phase has elapsed time, two allowed-speech totals, two blocked-speech totals and a lock state.

The engine stores one signed balance `A`. The interface and log represent:

```text
AccFee.1 = A
AccFee.2 = −A
```

This single stored balance preserves the equal-and-opposite representation. A positive A identifies Speaker 1 as the penalized participant and Speaker 2 as the participant entitled to compensation; a negative A reverses those roles.

## Speaking and interruptions

The owner of a block may always speak. With `Int = 0`, the opponent is blocked. With `Int = 1`, the opponent may speak unless an active Z lock forbids it. Opponent speech is counted as interruption time whenever detected and allowed, even if the owner is silent. There is no overlap requirement. In K, both may speak and simultaneous speech counts toward both totals. In additional and final time, only the designated participant may speak.

The application supplies two voice-activity flags. For each tick:

```text
step = min(dt, phase.duration − phase.elapsed)
phase.elapsed += step
```

The lock is updated first, then each active flag adds `step` to allowed speech or blocked speech according to microphone permission. A phase finishes at `elapsed >= duration − 1e−9`. Unused dt is not carried to the next phase. Pausing stops engine ticks; the application permits both speaker microphones while paused. The independent moderator is excluded from engine speech totals and is permitted to speak independently of speaker phase restrictions.

## Pair fees

At the end of both blocks, let T1 be Speaker 1's allowed opponent-block speech and T2 Speaker 2's allowed opponent-block speech. Let Z1 and Z2 be the active lock durations requested by the respective block owners. The pair accounting check applies:

```text
fee = Int ? configuredFee : 0
Anew = Aprevious + T1 × fee − T2 × fee + Z1 × Z.fee − Z2 × Z.fee
```

Blocked speech does not enter T1 or T2. The settings form rounds ordinary fee to an integer of at least 1; Z.fee may be fractional or zero. The engine itself assumes the provided configuration rather than validating it.

## Equal-access period K

At a K check, K1 and K2 are the recorded allowed speaking totals for the two participants:

```text
Anew = Aprevious + K1 − K2
```

Thus speaking more in shared time increases that participant's signed balance. Equal simultaneous totals cancel.

## Lim.fee and T.add

After a pair or K check, the engine first determines whether any later block or K remains. If none remains, it skips the threshold decision and proceeds toward final time.

Otherwise, if `A >= Lim.fee − 1e−6`, it inserts uninterrupted additional time for Speaker 2, of duration A. If `−A >= Lim.fee − 1e−6`, it inserts additional time for Speaker 1, of duration −A. Below threshold, no additional phase is inserted.

At the end of T.add, `fact = min(elapsed, scheduledDuration)`. The positive penalized participant's balance is reduced by fact: A decreases for Speaker 1's penalty, or increases for Speaker 2's penalty. This uses elapsed time, including silence, rather than detected speech. An early phase finish therefore leaves the unused balance.

## Final time

At the final placeholder, `abs(A) < 0.5` skips the final phase. Otherwise, the participant with negative AccFee receives uninterrupted final time of duration `abs(A)`, irrespective of Lim.fee. Ending final time records elapsed use in the log and completes the debate. It does **not** modify A in the original implementation.

## Prevent interruptions: Z.t and Z.fee

Only an owner of an `Int = 1` block can start Z. The application additionally requires the engine to be running and the requester to own the block. Starting increments the use counter and either enters `count` with Z.t seconds remaining or enters `on` immediately if Z.t is zero or negative. Default Z.t is 5; default Z.fee is 2 when absent from configuration.

During `count`, ticks reduce the countdown. The tick that reaches zero changes the state to `on` before speech permission is checked, so the opponent is blocked for that entire tick. That transition tick contributes no active lock time. Only ticks that start in `on` add to the lock duration. Lock duration accrues even during silence. The owner can stop a countdown or active lock, then restart it; accumulated active time remains until the block ends. A new phase resets lock state.

Z1 × Z.fee increases Speaker 1's balance, while Z2 × Z.fee decreases A. This is the airtime cost of excluding the opponent. The countdown is not charged as active lock time. The log includes the Z formula terms only if either stored duration exceeds 0.5 seconds, although smaller durations still affect the calculation.

## Original calculation example

The unchanged `DEMO_CFG` and `DEMO_SCRIPT` are in `js/examples.js`. Their results are:

| Completed stage | AccFee.1 (seconds) |
| --- | ---: |
| First non-interruption pair | 0 |
| First K: 360 − 180 | 180 |
| Speaker 2 uses 120 of 180 seconds T.add | 60 |
| Second pair: 60×2 − 120×2 | −60 |
| Second K: 300 − 300 | −60 |
| Speaker 1's final 60 seconds | −60 |

AccFee.2 is the opposite throughout. The automated comparison checks the complete queue, engine state and calculation log against execution of the original HTML's engine, not only this final value. The replay helper directly assigns scripted talk/elapsed totals; it does not simulate voice detection.
