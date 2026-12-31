# Directive: visual system

**Goal:** every screen reads as one product. The idea is a forensic light table: a document over a lamp, with a
glass sheet lifted off it for each check. Tokens live in `src/app/globals.css`.

## 8 point grid
- Spaces and sizes are multiples of 8px. In Tailwind that means even numbers: `p-2`, `gap-4`, `mb-6`, `h-10`.
- 4px (`1`) is the only half step, for tight pairs such as a title and its caption.
- Do not use `3`, `5`, `7`, `9` or half values. 1px and 2px lines are not spacing.

## Type scale
- One family, Anek, drawn for Latin and Devanagari. Use `text-xs` to `text-7xl` only, never `text-[13px]`.
- Every line height is a multiple of 8px, so do not add `leading-*`.
- `type-display` is for page titles and the verdict. Hindi gets a looser line height automatically.

## Visual hierarchy
- One thing leads each screen: the headline, the upload area, or the verdict. It gets the largest type.
- Then reasons, then evidence, then metadata, each a step smaller or quieter.
- Size and weight show rank. Colour shows status only, apart from the saffron primary button.

## Layered glass
- `glass-1` rests on the page, `glass-2` sits on `glass-1`, `glass-3` floats (bars). Do not go deeper than two.
- Nested glass does not blur again. `prefers-reduced-transparency` gets solid panels.

## Ambient light
- `AmbientLight` is rendered once, in the root layout. Pages must not add their own glows or opaque backgrounds.
- `--lamp-power` is at its limit: small text on glass is about 4.5:1 at the brightest point. Recheck contrast before
  raising it.
- `useVerdictLight` tints it with the result. The verdict is always written in words as well.

## One accent
- Saffron (`accent`, `orange-*`) marks the primary action, the current page and the edited area. Nothing else.
- Red, amber and green are for verdicts and check results only. Teal is part of the neutral background.
- One saffron-filled button per screen.

## Hero
- `components/hero/` draws the ID in plain WebGL 2, with no 3D library. The pointer is the lamp.
- It draws only while something moves and it is on screen. Without WebGL, `LightTableFallback` is shown.

## Motion
- Motion explains something: the scan line finds the edit, the marker slides to the current page.
- `Reveal` and `RevealItem` stagger a group once. Use them on groups, not on every element.
- Scroll-linked values come from `useScroll`. Add `press` to anything clickable.
- Every effect needs a still version for `prefers-reduced-motion`.

## Edge cases learned
- `prefers-reduced-motion` in CSS does not stop scroll-linked values, so use `useStill` as well. Do not
  use framer-motion's `useReducedMotion`: it differs from the server's HTML and makes React rebuild the page.
- The PDF fonts are Latin only. `lib/report.ts` replaces other characters.
- Rules in `globals.css` are outside Tailwind's layers, so `glass-*` borders and shadows beat utilities.
- `stone-50` to `stone-200` are translucent. Use `bg-solid` for anything that must hide what is behind it.
- Check both themes, 375px width, and Hindi, whose headlines wrap differently.
