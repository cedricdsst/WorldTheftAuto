# Game assets

- `models/`: GLTF/GLB meshes and animation clips.
- `textures/`: source textures used by materials and terrain.
- `audio/`: music, ambience and sound effects.
- `fonts/`: locally hosted game fonts.

Keep raw source files outside the runtime bundle when they are not shipped. Runtime assets should use stable lowercase names and be loaded through a dedicated asset registry rather than directly from feature code.
