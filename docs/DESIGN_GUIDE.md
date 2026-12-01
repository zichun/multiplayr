# Multiplayr Design Language & Style Guide

This guide defines how games on Multiplayr look, move, sound and behave. Read it before writing any view or stylesheet, and check your work against the [review checklist](#14-review-checklist) before you call it done.

The bar is set by the recent games. Copy their structure, not the older ones':

| Look at | For |
| :--- | :--- |
| **Jaipur**, **Cockroach Poker** (`src/rules/jaipur`, `src/rules/cockroach`) | The default flat skin, file layout, icon sets, action bar, move ticker |
| **Hooky**, **Jibber Jabble** (`src/rules/hooky`, `src/rules/jibberjabble`) | Motion and sound driven by prop diffs, playful flat art with an ink outline, host options in the lobby |
| **Décorum**, **Critter Kitchen** (`src/rules/decorum`, `src/rules/critterkitchen`) | Flat scene art, sheets and modals, player identity in running text |
| **SplendorDuel** (`src/rules/splendorduel`) | Faithful card faces with `card-renderer` |
| **Hanabi** (`src/rules/hanabi`) | Flat pastel skin built on the shared kit (§13) |
| **Chinatown** (`src/rules/chinatown`) | The neo-brutalist skin, done the current way |

> [!WARNING]
> Several older games predate this guide (emoji icons, toasts for every move, unscoped CSS, hand-rolled player chips). An existing example of something this guide forbids is **not** permission to do it again.

### The rules that get broken most often

1. **No emoji. Anywhere.** (§7)
2. **Players are shown by their lobby name, colour and icon**, not a hand-rolled dot or an initial. (§12)
3. **Flat minimalist is the default skin.** Neo-brutalist is allowed as a deliberate choice. (§4)
4. **Icons come from `card-renderer`'s icon engine**, one set per game, used everywhere. (§10)
5. **Motion and sound explain what happened.** Both are short, tasteful and optional. (§6)
6. **Don't use toasts for game events.** Show them on the board and in a ticker. (§6.4)
7. **Scope every CSS class** with the game's prefix, and support `prefers-reduced-motion`. (§4.5, §6.1)

---

## 1. Aesthetic Philosophy

Games should feel like well-made physical board games: calm, legible and tactile.

- **Geometric**: compose from circles, triangles, squares and simple curves. Art is flat vector shapes, with depth from a darker side face rather than gradients or blur.
- **Quiet chrome, expressive content**: panels, borders and backgrounds recede. Colour is spent on the things players act on: cards, tokens, pieces and players.
- **Grid and symmetry**: align things, repeat sizes, keep one spacing scale (4 / 8 / 12 / 16).
- **Negative space** groups things before a border does.
- **Show, then tell**: an icon with a number beats a sentence. If the interface needs a paragraph to explain the current step, the layout is wrong.

---

## 2. Colour

### 2.1 Build a small palette per game
Declare it once at the top of the stylesheet as SCSS variables (and once in `<Game>Assets.ts` if icons need it): an ink, a muted ink, a hairline, a ground, a panel, one or two house colours, plus the game's own suits or resources. Don't use browser default colours, and don't use pure black on pure white for body text.

A typical flat palette (Jaipur):
```scss
$ink: #3a2a33;  $muted: #8a7480;  $line: #efe4da;   // text and hairlines
$panel: #fff;   $soft: #f8f1e9;   $sand: #fdf6ec;   // surfaces
$plum: #7c2f4f; $gold: #f0b429;                     // house colours
```

### 2.2 Soft pastels
Pastel fills are the default for large coloured areas (card faces, tiles, zones). Pair every pastel with a **dark ink of the same hue** for its text and glyph, never white:
```scss
$coral: #f4a9a4;  $coral-ink: #7a2723;
$mint:  #abdcbb;  $mint-ink:  #1d5a38;
```

### 2.3 Functional colour
Keep these consistent within a game: good/confirm (green), attention/your turn (warm amber), danger/penalty (red), information (blue). Never let one of them double as a suit colour in the same view.

### 2.4 Colour is never the only signal
Every suit, resource and owner also has a **shape**: a suit glyph, a resource icon, a player's lobby icon. Check the game is still playable in greyscale.

### 2.5 Player colours are reserved
A player's lobby accent marks that player and nothing else (§12). Don't choose a house colour that fights the fifteen lobby accents.

---

## 3. Typography & Text

- Use `'Outfit', 'Inter', sans-serif`. A second, characterful face is fine for titles or flavour if the theme earns it (Hooky's handwriting).
- **Sentence case** for headings, labels and buttons. The old all-caps, letter-spaced, thick-underlined headings are retired. A tiny uppercase eyebrow label is fine; a screen of them is not.
- Hierarchy comes from size and weight (400 / 600 / 800), not from boxes and rules.
- Numbers that change or line up use `font-variant-numeric: tabular-nums`.
- Body text is at least 14px on a phone, secondary text at least 12px.
- Use real punctuation (`&rsquo;`, `&mdash;`, `&times;`), and write short: "Your turn", "Pick 2 more", "Waiting for Ana".
- **Buttons say what will happen**, including the numbers: `Sell 3 cloth`, `Keep these 4`, `Tell Ben: 2 blue`. A disabled button's label or hint says what is missing.

---

## 4. Skins

Pick **one** skin per game and apply it to every surface: board, cards, panels, buttons, lobby, rules, settings and game over. A half-converted screen looks broken.

### 4.1 Flat minimalist (the default)
- White or lightly tinted panels, `1px` hairline border, 12–16px radius, **no** offset shadow.
- Pill or softly rounded buttons. The primary button has a solid house colour; others are tinted or ghost.
- Selection is a **ring** (`box-shadow: 0 0 0 3px #fff, 0 0 0 6px $gold`), so nothing shifts when it toggles.
- The player's accent appears as a thin bar, ring or avatar, not as a panel background.
- A single soft, low shadow is acceptable on something that truly floats (a sheet, a dragged card). Nowhere else.

```scss
.xx-panel { background: #fff; border: 1px solid $line; border-radius: 16px; padding: 14px; }

.xx-btn {
    font: 700 15px 'Outfit', 'Inter', sans-serif;
    min-height: 44px; padding: 10px 18px;
    border: 0; border-radius: 999px; background: $soft; color: $ink;
    transition: transform .15s, background .2s, opacity .2s;
    &:hover:not(:disabled) { transform: translateY(-1px); }
    &:active:not(:disabled) { transform: translateY(1px) scale(.98); }
    &:focus-visible { outline: 3px solid rgba($gold, .7); outline-offset: 2px; }
    &:disabled { opacity: .4; cursor: default; }
    &.primary { background: $house; color: #fff; }
}
```

### 4.2 Flat with an ink outline (a variant)
For playful, chunky themes (Hooky, Jibber Jabble): pastel fills, a `2–3px` outline in a **tinted dark ink** (not black), 10–16px radius, and a short vertical edge (`box-shadow: 0 4px 0 $ink`) that buttons press into.

### 4.3 Neo-brutalist (opt-in)
Allowed when the theme wants it: bold, graphic, loud. State the choice in the stylesheet's header comment. Chinatown is the reference.
- `2–3px` ink outlines and hard, unblurred offset shadows (`4px 4px 0 $ink`). Buttons press into the shadow on `:active`.
- **Reserve the heavy treatment** for things you can act on and the few outermost containers. Nested boxes get a `1.5–2px` line or a tint and no shadow; if everything shouts, nothing does.
- A small radius (6–10px) and a warm paper ground read better than sharp black boxes on white.
- Everything else in this guide still applies: sentence case, vector icons, lobby identity, motion, sound, no emoji.

### 4.4 Never
Glossy gradients, glassmorphism, blurred coloured shadows, velvet/wood/felt photo textures, or a dark theme the game doesn't call for.

### 4.5 Scope your CSS
All games share one page, so **every** class carries the game's prefix (`.jp-*`, `.hb-*`). No bare `.card`, `.waiting`, `.primary-btn`, no styles on element selectors outside a prefixed root. Overrides of `card-renderer` classes live under the game's own wrapper class.

---

## 5. Layout & the Game Shell

`gameshell` gives every game its header, tabs and connection status. Wrap every view, lobby included, in `mp.getPluginView('gameshell', 'HostShell-Main', { ... })`.

### 5.1 Tabs
Everything needed to take a turn lives on `home`. Reference material goes in other tabs.

| Key | Contents |
| :--- | :--- |
| `home` | The table. Name it for the game (`Market`, `Street`, `Class`). |
| game-specific | Player boards, notes, discards, history or scores |
| `rules` | An icon-led rules reference that renders the game's real components (§13.4) |
| `settings` | Sound switch for everyone; restart and back-to-lobby for the host |

```typescript
const links: any = {
    'home': { 'icon': 'gamepad', 'label': 'Market', 'view': <ArenaView {...this.props} /> },
    'rules': { 'icon': 'book', 'label': 'Rules', 'view': <RulesView /> },
    'settings': { 'icon': 'cogs', 'label': 'Settings', 'view': <SettingsView isHost={this.props.isHost} MP={mp} /> }
};
return mp.getPluginView('gameshell', 'HostShell-Main', {
    'links': links,
    'gameName': 'Jaipur',
    'topBarContent': <span className="jp-topbar"><Icon id="rupee" size={16} />{rupees}<MuteToggle synth={synth} /></span>,
    'roomClassName': isMyTurn ? 'attention-bg' : ''
});
```
Tab icons are FontAwesome names. An icon must be registered in `src/rules/fontawesome.ts` or it renders blank.

`requestView: { view, id }` asks the shell to switch tab once per new `id`, for a button on one tab that leads to another. Use it in answer to a tap. Don't yank players between tabs on their behalf.

### 5.2 The top bar
One line: the one or two numbers a player always wants (icon + value) and the sound switch.

### 5.3 "It's your turn"
Make it unmissable without a toast:
1. `roomClassName: 'attention-bg'` whenever **this client** has something to do, including simultaneous phases and incoming offers.
2. A turn cue in the view itself: an active ring on the acting seat and a plain line by the action area ("Your turn. Tap a card to play it.").
3. A soft two-note chime (`sfx.turn()`), played after the previous move's animation has finished.

### 5.4 One action area
Put the controls for the current step in **one** stable place near the player's own cards. It should name the move being built, preview its consequence (cost, gain, "ends the round") and hold a single primary button. Infer the move from what is selected rather than making players choose a mode first (Jaipur's pure `planMove`). When it isn't their turn, the same area says who everyone is waiting for.

### 5.5 Hierarchy on the table
From top to bottom on a phone: shared status, the shared board, what just happened (ticker), opponents, then your own area and the action bar within thumb reach. Opponents are compact; your own cards are larger.

---

## 6. Motion, Sound & Feedback

Every state change should be **seen**, and the important ones **heard**. A player who looks up should be able to tell what just happened from the table itself.

### 6.1 Motion
- **Animate the thing that changed**, in a way that explains the change: a taken card leaves towards whoever took it, a placed tile drops in, a spent token fades to a socket, a total bumps.
- **Timing**: 120–250 ms for taps and toggles, 300–600 ms for moves, up to ~1 s for a reveal. Stagger groups by 60–120 ms. Ease out, with a slight overshoot (`cubic-bezier(.2, .9, .3, 1.3)`) for things that land.
- Animate `transform`, `opacity` and `box-shadow`. Don't animate layout properties.
- **Ambient loops** are for calls to action only (a legal target, the acting player). Keep them slow and subtle.
- Reserve celebration (confetti, bursts) for ends of games and rare feats.
- **Always** support reduced motion:
  ```scss
  @media (prefers-reduced-motion: reduce) {
      .xx-root *, .xx-root *::before, .xx-root *::after { animation: none !important; transition: none !important; }
  }
  ```

Mechanics that work here:
- **Key by event.** Give the changing node a `key` from the host's sequence number or the piece's id (`<Ticker key={lastMove.id}>`), so React remounts it and the entrance plays.
- **Play entrances once** with `fresh(clientId, key)` from `client/lib/game-kit`. Without it they replay on every tab switch. Include a game id if ids repeat between games.
- **Keep list positions stable.** If the engine refills a market slot in place, the old card can fly off while the new one turns over.
- **Never let an entrance animation be the only thing that makes UI visible.** Phones occasionally don't start it, leaving a `both`-filled node at `opacity: 0`. Start entrances visible (animate `transform` from a nearby position, not from `opacity: 0`). Overlays that must fade add a `settled` class after ~450 ms that sets `animation: none` (Décorum's `useSettled`).
- **Portal overlays** (modals, sheets, confetti) to `document.body` with `z-index` above `9999`, or they open behind the host page's game container.
- **Don't mutate props.** The host is also a player and receives view props **by reference**. If the rule passes engine arrays straight through, `prev` and `this.props` are the same object, and nothing animates or sounds on the host's device. Copy arrays and objects when building props.

### 6.2 Sound
- **Synthesize cues** with `createSynth` from `client/lib/game-kit`. No audio files, nothing to load, consistent loudness. Put them in `<Game>Sound.ts` as a named `sfx` map (`sfx.take()`, `sfx.coins(n)`, `sfx.turn()`).
- **Fire cues from prop diffs** in the main page's `componentDidUpdate`, comparing the host's sequence number or last move, so every client hears what happened, not only whoever tapped. Local taps may play a faint `sfx.tap()`.
- Keep them short (< 400 ms), quiet, and themed to the object: paper, wood, coins, bells. Pitch or count can carry meaning (one chink per coin).
- **Positive** is bright and rising, **negative** is low and falling, and **your turn** is always the same gentle chime.
- Delay the your-turn chime until after the move's own sound. Clear pending timers in `componentWillUnmount`.
- **Every game has a mute switch** (`<MuteToggle synth={synth} />` in the top bar), remembered per browser.

### 6.3 The ticker
Show the last move as a structured line on the table: who (avatar and name) did what (the game's own icons), with the result.
- The engine records a structured `lastMove` (`id`, `type`, `playerId`, the cards or amounts). The view renders it. Don't build English sentences on the host and print them.
- Key it by the move's id so it animates in, and mark it `aria-live="polite"`.
- The full history goes in a log tab, rendered with the same component.

### 6.4 Toasts are discouraged
`gameshell` still accepts `toastNotification`, but a toast covers the header, repeats what the table already shows, and interrupts everyone for routine moves. **New games should not use it for moves, turns, scores or phase changes.**

| Instead of a toast for… | Use |
| :--- | :--- |
| what an opponent did | the ticker, plus motion on the pieces that changed |
| "your turn" | §5.3 |
| an offer or request aimed at you | a highlighted card at the top of the action area, `attention-bg`, a cue |
| an illegal move | a disabled control with the reason beside it |
| a phase or round change | a banner in the view that animates in |
| a private result | a modal or an inline note the player dismisses |

The one remaining use is an event that truly matters *while the player is on another tab* and can't wait for them to come back. If you use one: one short sentence, no sound of its own (the game's `sfx` already covers it), only to the players it concerns, with an `id` that changes per event.

---

## 7. No Emoji

**Emoji are not allowed** in any view, label, button, log line, tooltip, data table, CSS `content` or code comment that could be copied into one. That includes "functional" uses the old guide permitted (a heart for lives, a coin for gold) and emoji-like symbols (stars, check marks, crosses, warning signs) used as icons.

They render differently on every platform, can't follow a palette, don't align with text, and look wrong beside vector art.

| Instead of | Use |
| :--- | :--- |
| a coin, heart, trophy or bulb emoji | an icon from the game's icon set (§10) |
| a check or cross character | a `check` / `cross` icon |
| arrow characters as button labels | a chevron icon with an `aria-label` |
| an emoji per resource or suit in a data table | an icon id; the data module stays free of presentation |
| an emoji in a tab or the top bar | a FontAwesome name, or a `Glyph` |

Ordinary typography is fine: `×`, `·`, `–`, `…`, and `→` inside a sentence.

The `icon` field in `src/rules/rules.ts` is a legacy fallback used only by the debug page. Give a new game a vector `glyph` in `src/rules/host-icons.ts` and leave `icon` out. When you touch an older game that still has emoji, replace them.

---

## 8. Multi-Device Responsiveness & Touch Controls

Since Multiplayr is played on personal client devices (e.g. mobile phones, tablets, laptops), the UI must be designed to adapt cleanly across diverse displays and input interfaces.

### 8.1 Desktop and Mobile Orientation Support
All game UIs must be functional and fully optimized for:
- **Desktop Browsers** (Wide viewports with landscape-locked layout).
- **Mobile Browsers (Portrait)**: The standard layout for pass-and-play or individual client views.
- **Mobile Browsers (Landscape)**: Supported dynamically when clients rotate their device.

### 8.2 Input Adaptation (Mouse vs. Touch)
- **Touch Targets**: Ensure buttons, selector cards, and navigation links have a minimum target size of `44px x 44px` with sufficient margins. This avoids accidental misclicks on small touchscreens.
- **Hover Dependency**: Never hide vital actions or data behind mouse hover effects. While desktop mouse hovers are great for micro-animations (like card-raising offsets), touch inputs do not have hovers. All gameplay actions must be fully visible and accessible via a single tap.

### 8.3 Screen Density and Scrolling Rules
- **Viewport Fit**: Design client views to fit within the viewport height (`100vh`) without requiring extensive vertical or horizontal scrolling.
- **Compact Layouts**: On small mobile devices, condense margins, reduce padding, and dynamically scale card sizes (e.g. using CSS grid or flexbox with dynamic units).
- **Tabbed Segregation**: Move non-essential metrics (like historical logs or full rules) into secondary Game Shell tabs (`links`) so the home page remains compact and focuses entirely on active player controls.

### 8.4 Robust Scroll Lists & Container-Based Wrapping
To ensure the user interface is completely robust across simulated environments (such as the side-by-side Multiplayr debug emulator or split-screen views) and actual mobile devices, developers must adhere to these CSS patterns:

- **Container-Aware Stacking**:
  Avoid using window-width media queries (e.g., `@media (max-width: 768px)`) to stack columns vertically. If a game is loaded inside an iframe or split-pane, the window is wide but the game container is narrow, leading to squished, unplayable columns. Instead, use a wrapping Flexbox layout with a minimum flex basis:
  ```scss
  .board-middle-row {
      display: flex;
      flex-wrap: wrap;
      gap: 15px;

      & > div {
          flex: 1 1 320px; // Wrap vertically once space is under ~640px
          min-width: 0;    // Allow the child columns to shrink inside grid contexts
      }
  }
  ```
- **Dynamic List Wrapping**:
  For grids containing uniform components (such as small badges or token stacks), use wrapping flex containers rather than hardcoded columns:
  ```scss
  .tokens-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      .token-stack-card {
          flex: 1 1 130px; // Wrap to 1 column on narrow spaces, stretch to 2 or 3 when space is wider
      }
  }
  ```
- **Prevent Boundary Clipping in Scroll lists**:
  Horizontal scroll containers (like card hands, herds, or market displays) must define vertical and horizontal padding (e.g., `padding: 12px 16px;`). This provides breathing room so that:
  1. The first and last items do not collide with container borders.
  2. Selected cards using `transform: translateY(...)` offsets or large `box-shadow` styles do not have their shadows/borders clipped by the container's scroll boundary.
- **Safe Center Alignment**:
  Never use a standard `justify-content: center` on horizontal scrolling containers. If the items overflow, centering clips the start (left side) of the list, rendering the first items permanently unreachable by scroll controls. Use `justify-content: safe center` to center items when space permits, while falling back to start alignment upon overflow.

---

## 9. Rendering Playing Cards using `card-renderer`

Multiplayr provides a dedicated, geometric minimalist playing card rendering library (`card-renderer`) to layout and render cards with high precision. For a detailed API reference and configuration schemas, see the comprehensive [card-renderer README.md](../src/client/lib/card-renderer/README.md). When utilizing this library, developers must adhere to the following guidelines:

### 9.1 Color Scheme Alignment
The card's `palette` configuration must align with the specific visual theme of the game being implemented. Avoid generic palettes if the game has a custom style guide; instead, pass a curated `Palette` object that reflects the exact color palette of the board game.

### 9.2 Flat Card Aesthetic (Borderless by Default)
By default, cards and their internal layout components (such as frames, cost grids, headers, and footers) should be **borderless** (i.e. `borderWidth: 0` on the card, and `showBorder: false` on overlays/components). This maintains a clean, modern, flat vector card design feel and prevents visual clutter. Outer borders should only be enabled under bespoke gameplay states (such as highlighting a selected card, indicating active cards, or showing draft status).

### 9.3 Card Dimensions
A width of **`80px`** (`width="80px"`) is a good default. Size cards from the space they have: measure the row (Jaipur's `useWidth`) and pick a width so a full hand fits on one line of a 360px phone, down to about 44px. Use larger cards for the player's own hand than for opponents.

### 9.4 Interaction States
Prefer the built-in props of `<PlayingCard>`: `hoverable`, `selectable`, `selected`. When the game's skin needs its own treatment (a ring in the house colour, a fan that lifts, an entrance animation), put it on a **wrapper element** you own (`.jp-card.is-sel`), not on `.playing-card-*`.

> [!NOTE]
> Reproducing a specific card face (header bands, cost columns, bespoke gems) needs custom icons and scoped layout overrides. See **Section 10** for the patterns and gotchas. `SplendorDuel` is the reference implementation.

### 9.5 When not to use `PlayingCard`
If a piece is simple, fluid, or carries live state on its face (Hanabi's clue notes, Hooky's student cards), a small DOM component with icon-engine glyphs is better. Give it `container-type: inline-size` and size its contents in `cqw` so it scales as one piece. Still use the icon engine for the art.

---

## 10. Custom Card Layouts & Vector Iconography (Advanced)

When the default card path (Section 9.3–9.4) isn't enough — i.e. you are recreating a real game's cards, tokens, and player boards with a specific look — build on the three layers below. `SplendorDuel` is the worked example; these are the hard-won learnings from it.

### 10.1 The three layers of a custom card
1. **Palette + definition builder** (`<Game>Assets.ts`): pure functions returning `CardDefinition` objects — choose icon IDs, header/data/footer content, dimensions, palette.
2. **Custom icons** (`IconObject` map in the same file, passed via `customIcons={…}`): your geometric vector glyphs.
3. **Scoped layout overrides** (`<game>.scss`): CSS under a wrapper class you add on the card (`.jewel-card`, `.royal-card`, …). Never restyle `.playing-card-*` globally — always scope under the wrapper so other games are unaffected.

### 10.2 Vector iconography with the IconEngine
- An icon is a list of primitive layers drawn in a **0–100 viewBox**. Each primitive renders centered at the origin (`circle` r=25, `rectangle` 50×50, `triangle`, `arch`) and is then transformed by `x`/`y` (translate within 0–100), `scaleX`/`scaleY`, and `rotation`.
- A disc that fills a coin/token cell = `circle` at `x:50, y:50` with `scaleX/scaleY ≈ 1.9` (r ≈ 47.5, ~95% of the box).
- **Fills**: palette keys (`'primary'`, `'background'`, `'border'`, `'accent'`…) resolve against the card's palette and follow it; **literal hex** (`'#2f93c2'`) stays fixed regardless of palette. Use literals for brand gem colors that must never shift; use keys when the shape should follow the band/card color.
- `fill: 'none'` + `stroke` + `strokeWidth` draws rings/outlines.
- Complex outlines (e.g. a 5-point star) use `type: 'bezier'` with a `customPath` authored directly in 0–100 space, with the layer at `x:0, y:0, scale:1`.
- **Author with `authoring.ts`** (`path`, `line`, `dot`, `box`, `oval`, `makeIcon`) instead of copying layer helpers into each game. It also handles the shear trap below.
- **Gotchas**: palette keys are lower-cased before lookup, so `panelBg` never resolves inside an icon. A rotated primitive with unequal `scaleX`/`scaleY` shears (the helpers emit an exact path instead). `ref` layers nest an `<svg>` at their top-left, so scale layers directly. Overlay chips paint the whole icon in one colour, so design chip glyphs as silhouettes.
- Render icons in views with `Glyph` from `client/lib/game-kit`. Use `'primary'` for parts that follow the text colour and `'background'` for knock-outs.
- **What deserves an icon**: every suit, resource, card type, action, phase marker, token and score in the game. Spelling a resource out in text on the table is a sign that its icon is missing.
- Boolean `subtract` exists but **nested booleans are fragile** (operand-consumption tracking). Prefer stacking solid shapes over boolean ops.

### 10.3 The "coin / negative-space" pattern (flat + legible)

> [!TIP]
> This pattern is now built into the library: use `coinIcon(id, discColor, glyphLayers)` from `card-renderer/presets.ts` instead of hand-assembling the disc. Common glyphs (`star`, `crown`, `lock`, `scroll`) also ship in `PRESET_ICONS` — don't redraw them per game.

The most reusable idea: a **solid colored disc with the glyph knocked out**. Render the *same glyph geometry* three ways to keep a game visually unified:
- **Coin** (card costs, board tokens, panel counts): colored disc + glyph in **white** (or `'background'`) → on a white card the glyph reads as a punched hole. Bold and legible.
- **On-band bonus** (header over a colored band): **white disc** + glyph filled `'primary'` (the band color) → the band shows through the glyph.
- **Watermark** (decoration only): faint disc (`opacity ≈ 0.2`) + white glyph. **Never** use this for information the player must read — white-on-light is nearly invisible. (This was the royal-card bug: the ability art used the faint watermark and disappeared.)
- **Contrast beats habit**: a dark glyph on a mid/gold disc (`#4a3608` on `#d9a520`) reads far better than white-on-gold. Choose glyph color for contrast against its disc, not by reflex.

### 10.4 SVG sizing in regions — now guarded by the library
`ExpressiveIcon` renders an `<svg>` with **no intrinsic pixel size**. Historically, in a growable flex child (the default art region is `flex: 1`) the browser sized the flex item to the SVG's ~150px fallback and the card ballooned past its box (royal medallions once rendered ~2.5× oversized).

This is now fixed in the core: `.card-art-region` sets `min-height: 0; min-width: 0;` and the icon is clamped to `max-width/height: 100%`. **The default stacked layout is safe at any size — you no longer need per-game CSS just to avoid this.**

You still absolutely-position regions when you want a **bespoke layout** (a coloured header band, a cost column pinned left, art pinned right), because the default is a simple vertical stack. To do that, scope overrides under a wrapper class exactly like `.jewel-card`/`.royal-card`:
```scss
.my-card {
  .playing-card-face.face-front { display: block !important; position: relative; padding: 0 !important; }
  .card-header-region { position: absolute; top: 0; left: 0; width: 100%; height: 2.7em; }
  .card-art-region    { position: absolute; top: 2.7em; bottom: 2.7em; left: .3em; right: .3em; overflow: hidden; }
  .card-footer-region { position: absolute; bottom: 0; left: 0; width: 100%; height: 2.7em; }
}
```
This clamps the art to a fixed box. **Never leave a custom-icon art region as a growable flex item.**

### 10.5 Text size & the em-compounding trap
- The card base font is roughly `1em ≈ widthMm * 0.052`, scaled by the pixel `width`. At `width="88px"`, `1em ≈ 4.6px` — small.
- **Region font-sizes compound.** The footer region renders at `0.9 * footer.size em`, and `.card-footer-text` is another `em` on top of that. A footer `size: 1.0` with `.card-footer-text { font-size: 0.92em }` ends up ≈ 0.83em of the card base — frequently illegible. Boost the definition's footer `size` (e.g. `1.3`), keep labels **short** (`PRIVILEGE`, not `TAKE PRIVILEGE`), and set `white-space: normal` so they wrap instead of clipping.
- **Minimum legibility**: keep primary numbers ≳ 1.5em and body labels effectively ≳ 1.1em of the card base. If text won't fit, enlarge the card slightly or shorten the text — never ship 4px labels.
- Let icons carry meaning: a clear medallion + a one-word label beats a cramped sentence.

### 10.6 Inline styles beat CSS — pick one source of truth
An inline `style={{ width, height }}` on an element **wins over any stylesheet rule**. If you size an icon span inline, your per-context `.scss` sizes are silently ignored. Choose one: either size icons via a class in SCSS (set **no** inline size), or size inline and don't fight it in CSS. (In SplendorDuel we moved all panel-icon sizing into SCSS by dropping the inline width/height.)

### 10.7 Pixel-scaled mode (`width="Npx"`)
- Adds `.is-pixel-scaled`, which **disables** the compact-mode container query (the one that hides header/data/footer under 150px). Your regions stay visible even on small cards.
- Rendered height comes from `heightMm/widthMm × width`; the `height` **prop is ignored**. Set card *shape* (portrait vs landscape) via `widthMm`/`heightMm`, set *size* via the `width` prop, and match the wrapper `<div>` CSS to the computed size.

### 10.8 Alignment & spacing
- Use the absolutely-positioned regions from 10.4 for pixel control: a fixed-`em` header band, a cost column pinned left, a watermark pinned right, a footer pinned bottom.
- A **bolder color accent = a taller header band** (as a proportion of the card). Keep dark title text legible on it.
- Tighten dense lists: small `gap`, row-height ≈ icon size, and hairline (or no) separators.
- Match placeholder/empty-slot sizes to the real card size so grids don't jump.
- **Encode tiers/variants** with icon variants + CSS level classes: e.g. `castle_1/2/3` (tower count = tier) plus `.level-N .card-header-region::after` for a per-tier skyline. **Connect sub-shapes** (towers overlapping the wall base) so nothing floats with random gaps.

### 10.9 Consistency across the whole game
Reuse **one** icon set everywhere — cards, board tokens, and player-panel counts should render the *same* coin icons and the *same* palette. In SplendorDuel the board cells and panel token counts render the exact `gem_${color}_coin` used on card costs, so shape and color are identical platform-wide. Emoji are never a substitute (§7).

### 10.10 Flat vs Neo-Brutalist — choose one skin per game
The default is **Flat Minimalist**; Neo-Brutalist is opt-in. Both recipes are in [§4](#4-skins). Apply the chosen skin **consistently** to cards, board and player panels: a flat board with brutalist panels looks broken.

### 10.11 Verify at true rendered size
Card styling can't be trusted from code alone. **Start with the built-in terminal inspector** (`npm run inspect`, see §11) — it's the cheapest loop and needs no browser or webpack. For a final pixel check, open the generated `.svg` sheet, or run the game. The em-compounding (10.5) and SVG-inflation (10.4) traps are caught statically by `npm run inspect card …`; use a true-size render only to confirm. Always run `tsc --noEmit` and compile the `.scss` (`sass <file>`) after asset/style edits; the webpack build fails on TS/lint/Sass errors.

---

## 11. Inspecting Cards & Icons from the Terminal (`npm run inspect`)

Icons and card faces are authored as raw numbers — 0–100 viewBox geometry and em-based text — so they **cannot be trusted from source alone**. Rather than spin up webpack + a browser + a screenshot (slow, and token-heavy for an agent), use the built-in headless inspector. It renders the *real* `card-renderer` components, so its output never drifts from what ships.

```bash
npm run inspect -- icons                       # ASCII preview of every PRESET_ICON
npm run inspect -- icons <module> [exportName] # ASCII of a game's icon map(s)
npm run inspect -- icon  <module> <iconId>     # ASCII of one icon (+ available ids)
npm run inspect -- card  <module> <export>     # lint a CardDefinition / array / builder fn
npm run inspect -- sheet <module> [exportName] # write a faithful .svg grid to build/inspect/
```

`<module>` is a path under `src/` (extension optional), e.g. `rules/skull/SkullAssets` or `client/lib/card-renderer/presets`. Use `presets` as a shortcut for the library's own presets.

### 11.1 ASCII icon preview (the token-cheap default)
`icon` / `icons` rasterises an `IconObject` to a monochrome grid — one glyph per resolved colour, with a legend — so you can **read the shape directly in the terminal** without rendering. Negative-space discs (§10.3), boolean subtracts, and `ref` icons are all honoured, and faint (low-opacity) fills are flagged in the legend — which instantly exposes the "invisible watermark" bug (§10.3). Example (`npm run inspect -- icon rules/skull/SkullAssets disc_skull`): the disc body prints as one glyph and the knocked-out eyes/nose/teeth as another, so a wrong coordinate or a vanished glyph is obvious at a glance.

### 11.2 Card legibility & structure lint (catches the §10.5 trap)
`card` statically computes each text element's **effective rendered px** at a given width (`1em ≈ width_px × 0.052`) and warns when it drops below the ~4px "never ship 4px labels" floor, folding merely-small text into one advisory line. It also flags dangling icon references and unknown palette ids. Pass a builder function's args inline (JSON), and set the target width via `INSPECT_WIDTH`:

```bash
npm run inspect -- card rules/trio/TrioAssets getTrioCardDefinition 7
INSPECT_WIDTH=120 npm run inspect -- card presets
```

### 11.3 Faithful SVG sheet (for the final human/pixel check)
`sheet` renders every icon in a module through the actual `ExpressiveIcon` component into a single self-contained `build/inspect/<name>.svg` (git-ignored). Open that file to verify colour and geometry at true fidelity. Reserve this for the final confirmation — the ASCII preview and lint resolve most questions first, far more cheaply.

### 11.4 Extending the inspector from a scratch script
The rendering-free helpers live in `src/client/lib/card-renderer/inspect.ts` and are pure (no React/DOM), so a throwaway check is three lines:

```typescript
import { iconToAscii, lintCardDefinition } from './src/client/lib/card-renderer/inspect';
console.log(iconToAscii(myIcon, myPalette, { savedIcons }));
console.log(lintCardDefinition(myCardDef, { widthPx: 90, customIcons }));
```

---

## 12. Player Identity

Players choose a **name, colour and icon** in the lobby, and everyone learns "Ben is the green frog". Use all three, everywhere a player appears. This is what makes a game feel like part of the platform.

### 12.1 What to use
| Where | Use |
| :--- | :--- |
| A free-standing tag: seat headers, score rows, "waiting for…" | `mp.getPluginView('lobby', 'player-tag', { clientId })` (options: `size: 'medium'`, `border: false`, `invertColors: true`) |
| Plain text | `mp.getPluginView('lobby', 'player-name', { clientId })` |
| Dense, animated or inline spots: tickers, board markers, lists, log lines | `PlayerAvatar`, `PlayerInline`, `PeopleText` from `src/rules/lobby/players.tsx` |
| Colouring a seat, ring, bar or piece | the `accent` from `lobbyPeople` |

```typescript
// rule: onDataChange
mp.setViewProps(clientId, 'people', lobbyPeople(mp, state.playerIds));

// view
<PlayerAvatar p={people[id]} size={28} />
<PlayerInline p={people[id]} me={id === myId} />
<PeopleText text={entry.text} people={people} me={myId} />   // "{id} made an offer to {id}"
```

### 12.2 Rules
- **Never** print a raw client id, draw a bare coloured dot, or fall back to the player's initial.
- **Ownership on a board** is colour **and** icon, so it survives colour blindness and similar accents.
- Store player **ids** in engine text (`{playerId}`) and resolve them in the view. Names baked into the log can't carry the icon and go stale on a rename.
- `lobbyPeople` guarantees distinct colours. Don't keep a per-game fallback list.
- Choose text colour over an accent with `inkOn(accent)`.
- Say "You" for the viewer in sentences, but keep their avatar.
- Robots and neutral seats get a FontAwesome icon of their own (`robot`) and a grey accent.

---

## 13. Structure of a Modern Game

### 13.1 File layout
```
src/rules/<game>/
  <game>.tsx              rule: plugins, onDataChange, props
  <Game>GameState.ts      pure engine (no React, no names, no presentation)
  <Game>Methods.ts        RPC entry points
  <Game>Data.ts           static data
  <Game>Assets.ts         palette, icon set, card builders
  <Game>Sound.ts          sfx map over createSynth
  <game>.scss             one skin, one prefix
  views/<Game>Bits.tsx    small visual pieces: Icon, Card, Token, Ticker
  views/<Game>Views.tsx   lobby, table, main page
  views/<Game>Rules.tsx   icon-led rules
```

### 13.2 Shared kit: use it before writing your own
| Need | Import |
| :--- | :--- |
| Sound synth, mute switch, play-once entrances, icon component | `src/client/lib/game-kit` (`createSynth`, `MuteToggle`, `fresh`, `Glyph`) |
| Writing icons by hand | `src/client/lib/card-renderer/authoring.ts` (`path`, `line`, `dot`, `box`, `oval`, `makeIcon`) |
| Cards | `src/client/lib/card-renderer` (§9, §10) |
| Dice and their rolls | `src/client/lib/dice-roller` |
| Polyomino boards | `src/client/lib/polyomino` |
| Player identity | `src/rules/lobby/players.tsx` (§12) |

### 13.3 Engine support for good UI
- A structured `lastMove` / `lastAction` with a fresh `id` per move (drives ticker, motion and sound).
- A `gameId` set when a game starts, so client-side bookkeeping (`fresh`, saved notes) doesn't carry over to a rematch.
- Pure helpers for legality and previews, shared by engine and view, with a property test that they agree.
- Secrets never leave the host: build a per-viewer projection. Watch for **ids that encode a secret** (cards numbered in sorted order before the shuffle).

### 13.4 Every game ships
- A **lobby** with `SetNameWithLobby`, a small hero using the game's art, player-count guidance, and any variants as clear option cards that clients can see too.
- A **rules tab** built from the game's own components, so icons in the rules match the table.
- A **game-over screen**: the result, the ranking with player tags, what decided it, and "Play again" / "Back to lobby" for the host.
- Empty, waiting and disabled states that say something useful.

### 13.5 Common mistakes
- Emoji as suits or resources (§7), a toast per move (§6.4).
- Coloured dots for players (§12).
- Everything boxed, capitalised and shadowed at the same weight (§4.3).
- Mode buttons ("Sell mode") instead of inferring from the selection (§5.4).
- Animations that replay on a tab switch, or never play for the host (§6.1).
- `mp.playersCount()` in a client view (it exists only on the host's MP).
- Global class names that leak into other games (§4.5).
- Information available only on hover (§8.2), or text under 12px on a phone.

---

## 14. Review Checklist

**Identity & icons**
- [ ] No emoji or emoji-like characters (search the game's folder for them)
- [ ] Players always shown with lobby name, colour and icon; ownership is colour + icon
- [ ] One icon set, from the icon engine, used on cards, tokens, rules, ticker and top bar
- [ ] Still playable in greyscale

**Skin**
- [ ] One skin throughout, named in the stylesheet's header comment
- [ ] Sentence case; buttons say what they will do
- [ ] All classes prefixed; nothing global

**Feedback**
- [ ] Every move is visible on the table, animates once, and appears in the ticker
- [ ] Cues fire from prop diffs for every client; mute switch present
- [ ] No toast for moves, turns or phases
- [ ] Your turn: attention background, in-view cue, chime
- [ ] `prefers-reduced-motion` handled

**Devices**
- [ ] 360px wide: no sideways page scroll, targets at least 44px, text at least 12px
- [ ] Desktop: space used, not just a stretched phone column
- [ ] Narrow container on a wide window (debug page) still stacks correctly

**Proof**
- [ ] `npx tsc --noEmit`, `npm test`, `npx sass` on the stylesheet
- [ ] `npm run inspect` on new icons
- [ ] Played through on `/debug?game=<name>`, including game over, as host **and** client
