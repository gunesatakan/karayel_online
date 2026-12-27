# Resource economy and worker assignment

One kind of worker (owner's request, 2026-11-24: logistics took more time than defending). There is no specialization and no product choice; a worker's job comes only from where it is assigned (`WorkerPostKind`, `getWorkerJob` in `packages/shared/src/resource-economy.ts`):

- **resource node:** gathers it and carries it to the nearest depot with room for its load (energy building for energy crystals, Material Warehouse for everything else), counting the loads other workers will drop there before it arrives (those closer to the depot): a depot that is full, or will be filled by them, is skipped for the next depot with room (owner's request, 2026-12-06). With no depot that fits the whole load it goes to the nearest one with any room left;
- **Material Warehouse (`warehouse-1`):** carries every raw material in it to every place that needs it: armories (the input of their selected recipe) and Repair Depots (iron);
- **energy building:** carries energy to every non-energy structure that needs it (towers, armories, Repair Depots);
- **armory:** carries whatever ammunition it has in stock to towers of that ammo type with deliveries on (also from armories without a hauler of their own, see below);
- **Repair Depot:** becomes a repairer;
- **nothing:** idle.

Every trip starts with the neediest receiver: fill ratio, the tower's logistics priority and how long it has waited (`deliveryScore`), minus cargo already promised to it: loads being carried there and loads a hauler has planned for it while still walking to its post to pick them up (`plannedCargo`). A receiver that already has cargo promised is being served and gives up its waiting priority (20+ seconds of waiting otherwise outranks everything), so idle haulers spread over the waiting towers instead of all walking to the same one (owner's report, 2026-12-06; measured in bot matches: at most ~1.6 haulers on one tower instead of ~3). A plan also claims its share of the post's stock: a hauler only plans what is left after the claims of haulers that will reach the post before it (closer to it), so the same stock is never promised twice. A hauler whose post is unreachable publishes no plan, and a hauler already holding cargo ignores other haulers' plans when it picks a receiver: real cargo goes before a planned trip. Cargo whose receiver is gone goes to the next receiver, otherwise back to a store with room, so a worker never gets stuck holding cargo. If the assigned building is sold or destroyed, the worker serves the nearest building of the same kind. The drone's wire `mode` mirrors the job (`getWorkerJobMode`), so looks, the worker tree and older clients keep reading it. The starting four workers keep their old defaults: two gatherers on the nearest energy and gunpowder nodes, one hauler on the nearest energy building and one on the nearest armory.

## Production chains

- Energy crystal nodes -> worker on the node -> energy building -> worker on the energy building -> buildings.
- Gunpowder -> worker on the node -> warehouse -> worker on the warehouse -> ammunition factory + energy -> bullets -> worker on the factory -> compatible towers.
- Mystic essence from purple portals -> warehouse -> worker on the warehouse -> factory + energy -> aura/psychic ammunition.
- Power crystals from plasma deposits -> warehouse -> worker on the warehouse -> factory + energy -> power ammunition.
- Iron -> worker on the node -> warehouse -> worker on the warehouse -> repair depot + energy -> repair parts -> worker on the repair depot -> damaged structure.

Energy buildings and armories store 20/115/210/305/400 by level 1-5 (owner's decision, 2026-12-06: level 1 unchanged, level 5 twice the old 200, linear in between; `getResourceProviderCapacity`): the energy building its energy, an armory its finished ammunition, each raw material and its production energy. The Repair Depot keeps its own curve (`getRepairDepotCapacity`, below).

The first armory, raw material warehouse and Repair Depot of a match cost their normal price; every later one costs 5000 gold, also when it replaces a destroyed or sold building (owner's decision, 2026-12-27; `getNextBuildCost`), so the player has to protect the first set. Taking the first one back during setup restores the normal price. Repairs and levels are still priced from the normal cost; selling a 5000 gold building returns half of it. Energy buildings are not affected.

One ammunition costs one matching raw material and 0.25 energy. Armories split the ammunition types among themselves (owner's request, 2026-12-27; `planAmmoFactories` in `packages/shared/src/ammo-production.ts`): one armory makes the types in turn, five at a time; a second armory gets one type reserved, made only there; with three, each makes one fixed type. In turns, types no tower of the player fires are skipped, a type without raw material gives up its turn, and each type owns an equal share of the storage (in automatic mode stock above its share makes room for the others; a type now made elsewhere that towers still fire may keep half the storage). The type most towers fire stays in the oldest armory, where a hauler already works; a reserved type does not move while some tower fires it. The player can still fix any armory to one type in its panel ("Automatic" returns it), and automatic armories share the remaining types. A hauler not posted to a particular armory serves all of them; one posted to an armory also serves the armories that have no posted hauler of their own. An armory it cannot reach is ignored. Raw material left behind by a type that moved away stays until the type returns. Checkpoints older than this rule load bullets as automatic and any other type as fixed. The whole level-dependent production budget goes to the current type. Finished ammunition types have separate stock counters and share the factory capacity. Fixing a type by hand preserves existing stock. Each raw material has its own level-dependent capacity. Psychic tower profiles use aura ammunition, including psychic projectile towers.

One repair part costs one iron and one energy and restores at most 10 HP. Repairers load parts physically at a depot and return when empty. Emergency Rebuild also consumes depot parts. The depot caps at level 5: rates 0.5/1/1.75/3/5 parts per game second, storage 20/65/110/155/200 and health 1/1.25/1.5/1.75/2 times the base. Production and repair use game time.

## Controls

Everything about workers lives in one bottom-bar drawer, **Worker** (TR "İşçi"), with three sections switched from its header row: **Manage** (assignment), **Hire** and **Tree** (the worker development tree). The last section used is remembered for the match; the default is Manage when the player has workers in the field, otherwise Hire. Hiring no longer opens a full-screen sheet: the tier buttons and the hire button sit in the Hire section. The earlier floating "Workers" panel is gone.

Manage lists the player's workers: job (Gathering, Material/Energy/Ammo hauling, Repair, Idle), target, cargo and (for gatherers) the reserve left in the node. The row color and the map look follow the job (purple gatherer, amber hauler, green-plus repairer, grey idle). Targets are written in plain names, never internal ids: a resource kind with a per-kind ordinal ("Energy crystal 2", "Gunpowder deposit 1") or the localized building name. A worker that has not been assigned by hand shows "Automatic"; the server marks its default job with `autoAssigned` in the snapshot and sends a hand-made assignment without the flag, including one still queued behind cargo, so the choice is visible at once.

To assign: tap a worker (in Manage or on the map; a tap on a structure selects the structure instead), then tap a resource node or a Material Warehouse, energy building, armory or Repair Depot. A newly hired worker comes already selected, so hiring and posting take two taps. While a target is awaited the drawer collapses to an instruction strip so the map stays visible and tappable, and every valid spot is ringed in its job color. After assigning or cancelling, the drawer returns to Manage; opening another drawer also cancels. A depleted node is refused with a short notice, on the client before the request and on the server in `assignWorker` (`worker:rejected`, text key `worker.nodeDepleted`); a building that does not fit the job is refused with a notice too. Existing cargo is delivered before a queued assignment takes effect. Assignments are owner-validated, persist through respawn and move with reconnection. Delivery priorities and blocked-route rerouting remain in force.

The roster is drawn by the bottom bar's own render pipeline (`game-control-ui.ts`; logic in `worker-roster.ts`). Rows are rebuilt only when their structure changes, and never while a finger is down on the panel; cargo and remaining amounts are written in place. Checked at a 375 x 812 viewport in Turkish and English: Manage with five workers 332px (the drawer is capped at min(54vh, 380px), other drawers at 300px), Hire 229px, gatherer strip 54px, carrier strip 101px; no horizontal overflow. Worker research has three columns and resource-specific extraction/capacity/speed choices.

## Generated artwork

Created using built-in ImageGen with transparent backgrounds; runtime PNGs are 128 x 128 with alpha transparency. Level 1 repair depot is bronze/gunmetal with teal lights and a wrench motif. Level 5 is a much larger titanium/silver workshop with violet lights and robotic arms. The level 5 sprite replaces the base sprite at maximum level.

Art direction used for individual generations: overhead orthographic strategy-game sprite, centered complete silhouette, readable broad forms at small scale, polished painted science-fiction materials, actual transparent background, no text, no ground tile, no watermark.

Subjects: (1) basic mechanical repair workshop with teal lighting and wrench emblem; (2) advanced titanium repair workshop with purple core and robotic repair arms; (3) dark iron ore outcrop with silver exposed veins; (4) mysterious violet portal entrance with stone/metal ring and purple energy interior; (5) gunpowder/sulfur mineral deposit with amber accents; (6) bright cyan energy crystal cluster; (7) contained red-orange plasma/power crystal deposit.

Assets: `apps/web/public/images/towers/tower-supply-repair.png`, `tower-supply-repair-level-5.png`, and `apps/web/public/images/resources/resource-{energy,gunpowder,mystic,plasma,iron}.png`.

Original generated images remain in the Codex generated-images directory for this chat. Runtime assets are included in Git; no runtime dependency on the image generation service.

## Node placement

Nodes come in sets of seven with the same ids and kinds: `crystal-1..3` (energy), `ammo-source-1` (gunpowder), `ammo-source-2` (mystic essence), `ammo-source-3` (power crystal) and `iron-1`; further sets continue the numbering (`getMapResourceNodes`). The arena size sets how many sets a match has (`ARENA_SCALES` in `packages/shared/src/map.ts`): 1x is 16×24 tiles with two sets (14 nodes) and twice the base enemy count, 2x is 24×36 with four sets (28 nodes) and four times the enemies. Maps doubled on 2026-12-05 (owner's request): the new 1x is the old 2x, the new 2x the old 4x; the old 12×18 and 20×30 arenas are gone. Their **positions are rolled once per match on the server**, when the arena is built at match start (`rollResourceLayout` in `MatchRoom.ts`), and never change during the match. Nodes are shared by the whole team at every map scale; there are no per-player or mirrored copies.

The rules live in a pure shared function, `placeResourceNodes` (`packages/shared/src/resource-layout.ts`):

- at least one cell away from every map edge;
- never on or next to a spawn cell or a nexus cell (in the arena: rows 2 to `rows - 3`, columns 1 to `cols - 2`);
- any two nodes at Chebyshev distance 3 or more (two free cells between them); a map too small for that relaxes to 2, and a map too small for 2 falls back to the old fixed layout after 24 attempts per spacing step;
- never under a standing structure, and never in a region workers cannot reach from the base.

There is no regional fairness rule. The old "fair start" rule (one energy crystal and one gunpowder deposit in the lower 60% of the rows) belonged to the layout where enemies walked down to a nexus row; in base mode the player sees the map and places the base, so the owner removed it on 2026-12-06 without a replacement (`docs/us-duzeni.md`). Every free node is equally likely to land on any allowed cell.

Nodes block ground enemies (they path around them) but not workers, and they do not change tower placement. With the spacing rule they never touch, so they cannot wall anything off; the spawn-to-nexus route check only runs if a caller declares that nodes block.

Randomness: one `Math.random()` draw per room gives `resourceLayoutSeed`; every placement roll comes from a separate generator derived from it (`createResourceLayoutRandom`), so spawn and special-enemy rolls are not shifted by the layout. A fixed `Math.random` seed gives the same layout and the same match.

Clients have no layout constants. Every snapshot (full and delta frames alike) carries `crystalNodes` and `ammoNodes` with world coordinates, so a reconnecting or late-joining client draws the same positions. Before the arena exists (lobby, bare test rooms) the old fixed ratio layout is used.

A map may pin positions with the optional `resourceNodes: [{ id, col, row }]` field of `EditableMapData`. Pinned nodes stay exactly where the map says (projected proportionally if the map's grid differs from the arena's) and the rest are rolled around them; a map that pins all seven consumes no randomness. The map editor does not write this field today.

Starting gatherers default to the node of their kind nearest to their owner's base (distance to the nearest base cell, ties broken by distance to the worker's spawn cell; without bases, the nexus row) instead of the fixed `crystal-1` / `ammo-source-1`.

## Finite deposits

Each map resource node starts with 2,000 shared units. Extraction deducts only the loaded amount, clamps the last partial load to the reserve and never regenerates on a new wave or worker respawn. A new match starts with fresh reserves. Exhausted nodes remain visible at reduced opacity with a zero count; assigned gatherers deliver their remaining cargo and wait for reassignment. Node labels and the worker roster show the remaining amount. Resource sprites are 25% smaller than the original size (0.7125 of one cell).

## Warehouse and production selection

Hammadde Deposu is a shared non-firing tower available to every operator (80 gold at the current global cost multiplier; base cost 40, max level 5). Per-material storage is 200/400/700/1100/1600 at levels 1–5. It holds gunpowder, mystic essence, power crystals and iron; energy continues through reactors. Its crate icon is a repository-native SVG.

Select an ammunition factory and use the Ammunition production buttons (Projectile, Psychic/Aura, Plasma). All three finished stock counters remain visible even at zero. Each factory remembers its own selection (default Projectile).

In Worker › Manage, select a Carrier, choose Raw material, then tap the factory to supply. The worker automatically collects that factory's currently required raw material from an owned reachable warehouse. The same assignment can supply iron to a repair depot. Finished ammunition delivery remains a separate assignment on the same Carrier profession, using the existing ammo-type options. Input carriers reserve available destination capacity; recipe changes or a destroyed destination return their cargo to a warehouse. Resource ownership is checked by the server.
