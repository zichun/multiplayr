# Chinatown — Rules Spec & Digital Design

> Source: Z-Man Games *Chinatown* rulebook (Karsten Hartwig, 2014 ed.). Distilled for use as LLM context when implementing the game.
> Sections marked **[DIGITAL]** are implementation guidance, not official rules. Sections marked **[DECIDED]** are gaps in the rulebook and the decision this implementation takes.
> Implementation: `src/rules/chinatown/` (engine `ChinatownGameState.ts`, data/scoring `ChinatownData.ts`), tests in `src/tests/chinatown/`.

### Decisions summary

| Rulebook gap | Decision |
|---|---|
| First player | **None.** Every phase is simultaneous, so seat order never matters. |
| Multi-party trades | **2 players per trade.** Bigger deals are done as a series of 2-player trades. |
| Cash in a trade | **Net cash flows one way.** An offer can ask the other player to pay you ("negative cash") or offer to pay them, but not both. |
| Groups ≥ 2× the complete size | Split into `floor(N / M)` complete businesses + one business of the remaining `N mod M` tiles. |
| Tie on money *and* shops on board | **Shared victory.** |

---

## 1. Game at a Glance

- **Players:** 3–5.
- **Length:** exactly 6 rounds (years 1965 → 1970).
- **Goal:** have the most money after the 6th round's income.
- **Core loop:** get buildings (from cards) + get shop tiles (from bag) → **trade freely** to make orthogonally adjacent groups of the same shop type → place tiles → earn income based on group size.
- **Hidden information:** only each player's **money** is secret (plus, briefly, the building cards dealt to you before you choose which to keep). Everything else (board, owned buildings, shop tiles in hand after reveal) is public.
- **Key constraint:** once a shop tile is on the board it **never moves or leaves**. Only its *owner* can change (via trade).

---

## 2. Components and Their Digital Representation

### 2.1 Board — 85 buildings in 6 districts

Buildings are numbered 1–85. Each district is a small grid. **Adjacency is orthogonal only (up/down/left/right), never diagonal, and never across districts** (streets separate districts). `.` = no building (not playable, breaks adjacency).

Grids below are `[row][col]`, row 0 at the top (north, Canal St.).

**District 1** (15 buildings, 5×4)
```
 .   1   2   .
 .   3   4   5
 6   7   8   9
10  11  12   .
13  14  15   .
```

**District 2** (12 buildings, 5×3)
```
16  17  18
19  20  21
22  23   .
24  25   .
26  27   .
```

**District 3** (15 buildings, 5×4)
```
28  29  30   .
31  32  33   .
34  35  36   .
 .  37  38  39
 .  40  41  42
```

**District 4** (16 buildings, 5×4)
```
43  44  45  46
47  48  49  50
51  52  53  54
 .   .  55  56
 .   .  57  58
```

**District 5** (12 buildings, 5×3) — south side, left of center
```
59  60   .
61  62   .
63  64  65
66  67  68
 .  69  70
```

**District 6** (15 buildings, 4×4) — south side, right
```
71  72  73  74
75  76  77  78
79  80  81  82
83  84  85   .
```

Physical layout on the board (for UI placement): top row left→right = D1, D2, D3, D4; bottom row = park (no buildings), D5, D6, then the Chinese calendar (year track).

> Grid derived from the rulebook's board image and cross-checked against its examples (e.g. 16/17/19 form an adjacent L; 53 and 56 are joined via 55; 80-81-85 are connected).

**[DIGITAL] Data model**
```ts
interface Building {
  id: number;            // 1..85
  district: 1..6;
  row: number; col: number;
  owner: PlayerId | null;
  shop: ShopType | null; // null = vacant
}
// Precompute static adjacency once:
const ADJ: Record<number, number[]>; // neighbours within same district grid, orthogonal only
```
Store the board as a static `id → {district,row,col}` table plus a mutable `id → {owner, shop}` map. Compute `ADJ` from the grids above (same district, |Δrow|+|Δcol| = 1, both cells non-empty).

Each building has three visual states: **unowned**, **owned-vacant** (player-colour marker), **owned-with-shop** (shop tile + player-colour marker).

### 2.2 Building cards — 85 cards (one per building)
- Each card = the right to claim building #N. Deck shuffled face-down at setup.
- Once kept and claimed, the card is **removed from the game** (the building is now tracked by the ownership marker).
- Discarded (not kept) cards are **shuffled back into the deck** for future rounds.

**[DIGITAL]** Model as a shuffled array of ids `deck: number[]`. No need to track kept cards after claim — ownership lives on the board. Deck size check (it never runs out):

| Players | Total kept over 6 rounds | Worst-case draw in round 6 vs. deck size |
|---|---|---|
| 3 | 3 × 25 = 75 | needs 18, deck has 22 |
| 4 | 4 × 19 = 76 | needs 20, deck has 21 |
| 5 | 5 × 15 = 75 | needs 20, deck has **exactly 20** |

### 2.3 Shop tiles — 90 tiles, 12 types
Each tile shows a type and a number **M = max (complete) business size**. There are **M + 3 tiles of each type**.

| Max size M | Types | Tiles per type | Subtotal |
|---|---|---|---|
| 3 | Photo, Tea House, Seafood | 6 | 18 |
| 4 | Jewellery, Tropical Fish, Florist | 7 | 21 |
| 5 | Take Out, Laundry, Dim Sum | 8 | 24 |
| 6 | Antiques, Factory, Restaurant | 9 | 27 |
| | | | **90** |

- All tiles start in a bag (random draw without replacement).
- Tiles in a player's hand are **public** once revealed (see Phase 2) and **persist between rounds** if not placed.
- (The box also has 15 blank tiles for custom shop types; a custom type must replace an existing type with the same M. **[DIGITAL]** ignore, or support as a cosmetic re-skin.)

**[DIGITAL]**
```ts
type ShopType = 'photo'|'teahouse'|'seafood'|'jewellery'|'tropicalfish'|'florist'
              |'takeout'|'laundry'|'dimsum'|'antiques'|'factory'|'restaurant';
const MAX_SIZE: Record<ShopType, 3|4|5|6>;
bag: ShopType[];               // shuffled, 90 entries
hand: Record<PlayerId, ShopType[]>; // or counts per type: Record<ShopType, number>
```
Using **counts per type** for hands is simpler for trading UI and validation than individual tile ids.

### 2.4 Money — 80 cards
- Denominations: $10,000 / $50,000 / $100,000 / $200,000 (exact split not given; bank is effectively unlimited).
- Every player starts with **$50,000**.
- All amounts in the game are multiples of $10,000.

**[DIGITAL]** Represent money as a single integer per player, ideally in units of $1,000 or $10,000 (e.g. `money: 5` = $50,000). No physical denominations or change-making needed. Bank is infinite. **A player's balance is visible only to that player** (server must not broadcast it to others).

### 2.5 Ownership markers — 30 per colour, 5 colours
Colours: red, yellow, green, white, purple. A marker on a building = owned by that player.
**[DIGITAL]** Just `building.owner`. The 30-marker limit is never reached in practice (max ~25 buildings claimed per player) — ignore it.

### 2.6 Year marker & calendar
Tracks the round: 1965 (Snake), 1966 (Horse), 1967 (Goat), 1968 (Monkey), 1969 (Rooster), 1970 (Dog). **[DIGITAL]** `round: 1..6`; display year = 1964 + round.

### 2.7 First Player card
Determines who starts the clockwise phases (2 and 4). Chosen arbitrarily at setup (rulebook: "last to visit a Chinatown").
**[DECIDED]** Not used. The rulebook never says the card passes, and since phases 2 and 4 run simultaneously (see §4) there is no first player in the digital game.

### 2.8 Player Aid cards
Reference for Table 1 and Table 2 (below). **[DIGITAL]** Show as an in-app info sheet.

---

## 3. Setup

1. Each player picks a colour.
2. Each player gets **$50,000**.
3. All 90 shop tiles into the bag (shuffle).
4. Shuffle the 85 building cards into a deck.
5. Round = 1 (1965).
6. (Physical game: choose a first player. Not used digitally — see §2.7.)

---

## 4. Round Structure (6 rounds, each with 6 phases)

### Table 1 — Cards dealt / kept / tiles drawn per player

| Round | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| **3 players** | deal 7, keep 5, tiles **7** | 6 / 4 / **4** | 6 / 4 / **4** | 6 / 4 / **4** | 6 / 4 / **4** | 6 / 4 / **4** |
| **4 players** | 6 / 4 / **6** | 5 / 3 / **3** | 5 / 3 / **3** | 5 / 3 / **3** | 5 / 3 / **3** | 5 / 3 / **3** |
| **5 players** | 5 / 3 / **5** | 5 / 3 / **3** | 5 / 3 / **3** | 4 / 2 / **2** | 4 / 2 / **2** | 4 / 2 / **2** |

Format: *building cards dealt / building cards kept / shop tiles drawn.*
Rule of thumb from the printed table (red number): **round 1 → tiles drawn = cards dealt; rounds 2–6 → tiles drawn = cards kept.**

```ts
const TABLE1 = { // [dealt, kept, tiles] per round index 0..5
  3: [[7,5,7],[6,4,4],[6,4,4],[6,4,4],[6,4,4],[6,4,4]],
  4: [[6,4,6],[5,3,3],[5,3,3],[5,3,3],[5,3,3],[5,3,3]],
  5: [[5,3,5],[5,3,3],[5,3,3],[4,2,2],[4,2,2],[4,2,2]],
};
```
Bag check — total tiles drawn: 3p = 81, 4p = 84, 5p = 85 (all ≤ 90, bag never empties).

### Phase 1 — Deal Building Cards *(simultaneous)*
1. Deal each player `dealt` cards from the building deck (private to that player).
2. Each player secretly chooses exactly `kept` cards to keep.
3. Unkept cards go back into the deck; reshuffle.
4. All players reveal kept cards simultaneously; each kept building gets that player's ownership marker. Kept cards leave the game.

**[DIGITAL]** Show the dealt numbers highlighted on the board map so players can see where they are (this choice is spatial — highlighting candidates on the mini-map is essential on mobile). Wait for all players to lock in, then reveal together (animate markers appearing).

### Phase 2 — Draw Shop Tiles *(simultaneous)*
1. Each player draws `tiles` tiles from the bag, face-down.
2. When everyone has drawn, **all reveal simultaneously**. Tiles in hand are now public.

**[DIGITAL]** Draw order is irrelevant to outcome (random draw, simultaneous reveal) — server draws for all at once and reveals in one state update.

### Phase 3 — Trades *(simultaneous, free-form)*
- **Anything can be traded, in any combination and quantity, between any players:**
  - Buildings — vacant **or with a shop tile on it** (the tile stays where it is; only ownership changes).
  - Shop tiles from hand.
  - Money.
  - (Physically, also promises/future deals — these are non-binding; see digital note.)
- Multiple players can be in a trade at once (e.g. 3-way deals). Any player can interject in any negotiation.
  - **[DECIDED]** Digitally, each trade is between **exactly 2 players**. All open offers are visible to everyone so others can still "interject" with their own offers.
  - **[DECIDED]** Cash nets to **one direction** per trade: an offer can include you paying, or the other player paying you (negative cash in the offer builder), never both.
- A traded building's ownership marker is swapped to the new owner.
- Phase ends **only when all players agree to move on**.

**[DIGITAL] — this is the hardest part of the implementation.** Recommended design:
- **Trade proposal object:**
  ```ts
  interface TradeOffer {
    id: string;
    from: PlayerId;
    // per-participant "gives" (exactly 2 participants; money > 0 on at most one side)
    gives: Record<PlayerId, { buildings: number[]; tiles: Partial<Record<ShopType, number>>; money: number }>;
    accepted: Set<PlayerId>;   // must contain all participants to execute
    status: 'open'|'executed'|'cancelled'|'invalid';
  }
  ```
- Each participant must **accept**; executes atomically when the last one accepts.
- **Re-validate at execution time** (assets may have been traded away by another deal meanwhile): every building still owned by its giver, every tile still in giver's hand, every money amount ≤ giver's balance. If not → mark `invalid`.
- Any change to an offer (counter-offer) clears all acceptances.
- Money in an offer is visible to the participants of that offer (it changes hands openly), but balances remain private. Server must reject offers that exceed balance **without revealing** the balance to other players (only the giver gets the error; to others just show "cannot be completed").
- Gifts (one-sided trades) are legal.
- Non-binding promises ("I'll give you $20k next round") are not enforced — leave to chat, or optionally support "future" terms only as free text.
- **End of phase:** every player taps **"Done trading"**; any executed trade involving a player (or optionally any new offer to them) resets their Done flag. Advance when all are Done. Consider an optional host-configurable **timer** to prevent stalls.
- **Mobile UX:** list of open offers (incoming/outgoing) with badges; offer builder = pick counterparty → tap buildings on the map / tiles in hands / money stepper (in $10k increments) for each side. Tap a building on the map to see owner + quick "propose trade for this" action. Highlight on the map the buildings in an offer.
- Suggested "insight" UI: when building an offer, preview the income change for each party using the scoring function (§5) — this is a big quality-of-life gain over the physical game.

### Phase 4 — Place Shop Tiles *(simultaneous)*
- On your turn, place **any number (including zero)** of shop tiles from your hand onto **vacant buildings you own**, in any order.
- Placed tile is immediately marked as yours. It can **never be moved or removed** afterwards.
- Unplaced tiles stay in your hand for later rounds (they earn nothing).
- Owned buildings may stay vacant (earn nothing).

**[DIGITAL]** Because you can only place on your **own vacant** buildings, players never interfere with each other in this phase → run it **simultaneously**: each player places, can undo until they tap **"Confirm"**, then all placements apply together. Tap tile in hand → valid targets (own vacant buildings) highlight → tap building. Show live income projection.

### Phase 5 — Earn Income *(automatic)*
Each player receives income for each of their **businesses** (see §5) per Table 2. Unplaced tiles and vacant buildings earn nothing.

### Phase 6 — Advance Year
`round += 1`. If round 6 just finished, game ends (§6).

---

## 5. Businesses and Scoring

### 5.1 Definition of a business
- A **business** = a set of shop tiles that are **all the same type**, **all owned by the same player**, and **connected orthogonally** (within one district).
- Same-type tiles adjacent to each other but **owned by different players are separate businesses**. If one player later acquires the other's tile, they merge.
- Two same-type groups of the same owner that aren't connected are separate businesses (they can be joined later by placing a tile on a connecting building).
- **Overflow:** if a connected group has more tiles than the type's max size M, it is split: **one complete business of size M + one business of the remaining tiles.**
  - **[DECIDED]** Groups ≥ 2M (e.g. 6+ Photo tiles) split into as many businesses as possible: `floor(N / M)` complete businesses of size M + one business of size `N mod M` (if > 0). Max group possible for photo is 6 (only 6 tiles exist) → two complete businesses.

### Table 2 — Income per business (in $)

| Business size | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| **Incomplete** (size < M) | 10,000 | 20,000 | 40,000 | 60,000 | 80,000 | — |
| **Complete** (size = M) | — | — | 50,000 | 80,000 | 110,000 | 140,000 |

- "Complete" ⇔ size equals the type's M. E.g. Antiques size 6 = complete ($140k); Dim Sum size 4 = incomplete ($60k); Dim Sum 5 = complete ($110k).

### 5.2 Scoring algorithm **[DIGITAL]**
```ts
const INCOMPLETE = [0, 10, 20, 40, 60, 80];        // index = size, $1000s
const COMPLETE   = [0, 0, 0, 50, 80, 110, 140];

function incomeFor(player): number {
  let total = 0;
  const seen = new Set<number>();
  for (const b of buildings) {
    if (b.owner !== player || !b.shop || seen.has(b.id)) continue;
    // flood-fill over ADJ: same owner AND same shop type
    const n = floodFillSize(b, seen);
    const M = MAX_SIZE[b.shop];
    const full = Math.floor(n / M), rem = n % M;
    total += full * COMPLETE[M] + (rem ? INCOMPLETE[rem] : 0);
  }
  return total;
}
```
Worked rulebook example (end of round 3, Simon): Seafood ×3 (M=3) complete = 50k; Laundry ×3 (M=5) = 40k; Factory ×2 at 52-53 = 20k, Factory ×1 at 56 = 10k → total $120k. Placing Factory on 55 would merge into a size-4 Factory (60k).

---

## 6. End of Game
- After round 6's income (year marker on 1970), the game ends.
- **Winner:** most money.
- **Tie-break:** most shop tiles on the board (owned).
- **[DECIDED]** Still tied → shared victory.
- **[DIGITAL]** Reveal all balances only at game end, with a per-round income breakdown.

---

## 7. Turn Order Summary (for the state machine)

```
SETUP
for round in 1..6:
  P1 DEAL_BUILDINGS   simultaneous: choose `kept` of `dealt` → reveal together → place markers
  P2 DRAW_TILES       automatic → reveal together
  P3 TRADE            simultaneous, free-form; ends when ALL players "Done"
  P4 PLACE_TILES      simultaneous → each confirms (undo allowed until confirmed)
  P5 INCOME           automatic
  P6 ADVANCE_YEAR     automatic (players tap Continue on the income summary)
GAME_OVER            reveal money, rank, tie-break on tiles on board
```

Only phases 1, 3 and 4 need player input. All of them can be implemented as **"everyone acts, then everyone confirms"** — no strict turn-taking is required anywhere, which suits asynchronous mobile play well.

---

## 8. State Visibility (server → client)

| Data | Visible to |
|---|---|
| Board (owners, placed shops) | everyone |
| Building cards dealt this round (before keep) | owner only |
| Kept cards / new markers | everyone, at simultaneous reveal |
| Shop tiles in hand | owner only until Phase 2 reveal; then everyone |
| Money balance | **owner only** (until game end) |
| Income earned this round | **[DIGITAL] choice** — physically it's paid by a banker openly, but balances are secret. Recommend: owner only (others can compute it from the board anyway) |
| Trade offers | participants (optionally everyone, to allow "interjecting", minus money amounts) |
| Round, phase, Done flags | everyone |

---

## 9. Digital Implementation Insights

1. **Trading is the game.** Invest most UX effort here: fast offer builder, push notifications for incoming offers, a visible "who's still trading" indicator, and an in-game chat for negotiation.
2. **Income previews** (current projected income, and delta for a proposed trade/placement) dramatically lower the learning curve. Note that this partially reveals information players would otherwise have to compute — acceptable because the board is public.
3. **Mobile board:** 85 small cells won't fit legibly at phone width — use a pinch-zoom/pan board, or show districts as six compact grids stacked 2×3 / 3×2. Colour = owner, icon = shop type, number visible on vacant buildings.
4. **Filters on the map:** "my buildings", "vacant buildings I own", "where could tile X extend a business", "buildings adjacent to my groups" — these replace scanning a physical board.
5. **Atomic, server-validated actions** for every trade and placement; clients just send intents. Re-validate trades at execution because of simultaneous play.
6. **Stalling:** the "all players agree" rule can deadlock online. Add an optional trade timer and/or host "force advance".
7. **Bots/AI:** hidden info is minimal, so an AI can evaluate trades by marginal income over remaining rounds (income × rounds left), which also makes a good "fair value" hint.
8. **Reconnects:** since phases are simultaneous and confirm-based, a disconnected player only blocks Done/Confirm; allow host to auto-confirm (keep nothing placed / random keep) after timeout.
9. **Randomness:** seedable shuffle for deck and bag simplifies replays/tests.
10. **Tests to write:** adjacency table (85 entries, especially district edges and the `.` gaps), overflow splitting, merge-on-trade, Table 1 lookups per player count, deck/bag never empty.
