# Client architecture

The layout borrows the useful boundaries of Unity and Godot without reproducing their editor-specific folders.

- `main.ts`: composition entry point only.
- `game/`: game lifetime and top-level orchestration.
- `core/`: generic engine services such as time, events and lifecycle.
- `scenes/`: scene composition; a scene wires systems but does not contain their rules.
- `features/`: gameplay modules grouped by domain (`combat`, `movement`, `multiplayer`, `world`, `debug`).
- `rendering/`: reusable Three.js rendering infrastructure.
- `ui/`: DOM HUD, menus and styles.
- `assets/`: runtime models, textures, audio and fonts.

Dependencies should point inward: feature code may use `core` and `rendering`; `core` must not import gameplay features. Network messages and deterministic rules belong in `shared`, never in Three.js modules.

New functionality should normally receive its own feature folder with its state, system, rendering adapter and tests colocated. Avoid adding further behavior directly to `GameClient.ts`; it is a migration shell and should shrink as systems are extracted.
