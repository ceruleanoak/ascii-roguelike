# Feature Inbox

Quick-capture list for feature/content ideas noticed during play/dev, before they've been triaged. Add a line, no format friction.

**This is a work queue, not a ledger.** It holds only unimplemented ideas — nothing else. The moment an idea is built (or deliberately dropped), delete its line — don't mark it, don't archive it here. If it needs a durable record instead, that's `docs/adr/` (architecturally significant decisions) or a `claudedocs/*.md` design doc — this file must not duplicate either.

Just one idea per line below, plain text.
Eye vision blocked by clouds: smoke, dust, pollen and mist between a Sentry Eye (or Watcher Eye) and the player hide the player, so any hero can slip a watched Hero Cache by laying a cloud. Hook: WatcherEye.sees() line-of-sight. The cloud is the cross-hero exception, the way the Bombable Wall opens Yellow's sealed pocket to a bomb (Hero Caches, da9eb14).
Food speed boost: eating food gives a short move-speed boost, so any hero can win a timed Hero Cache's Race Button run without the Ranger's slide; this is the cross-hero exception for Green's cache (Hero Caches, da9eb14; clock = RACE_CELLS/RACE_SPEED in dungeonHeroCaches.js).
Green Ranger dash dodge: while the Ranger's slide is active, a passive 10% chance to dodge a hit outright, since the slide has no i-frames (characters.js rollInvulnerable false; bench finding in pinboard #26).
