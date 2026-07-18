import * as THREE from "three";
import {
  GAME_CONFIG,
  cellCoordinatesToId,
  worldPositionToCell,
  type PlayerState,
  type ServerMessage,
  type WorldSnapshot,
} from "@mmo/shared";
import { LaserRenderer } from "../features/combat/LaserRenderer";
import { InventoryController } from "../features/inventory/InventoryController";
import { EquippedWeaponRenderer } from "../features/inventory/EquippedWeaponRenderer";
import { CAMERA_PITCH_MAX, CAMERA_PITCH_MIN, SpringArmCamera } from "../rendering/camera/SpringArmCamera";
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07110e);
scene.fog = new THREE.FogExp2(0x07110e, 0.006);
const camera = new THREE.PerspectiveCamera(
  65,
  innerWidth / innerHeight,
  0.1,
  700,
);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xa9ffe0, 0x183225, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(80, 130, 50);
scene.add(sun);
const playerGeometry = new THREE.CapsuleGeometry(
    GAME_CONFIG.playerRadius,
    GAME_CONFIG.playerHeight - GAME_CONFIG.playerRadius * 2,
    5,
    10,
  ),
  localMaterial = new THREE.MeshStandardMaterial({
    color: 0x75f0ba,
    roughness: 0.45,
  }),
  remoteMaterial = new THREE.MeshStandardMaterial({
    color: 0xffbd66,
    roughness: 0.45,
  });
const localMesh = new THREE.Mesh(playerGeometry, localMaterial);
localMesh.position.set(2500, GAME_CONFIG.playerCenterHeight, 2500);
const localServerTarget = new THREE.Vector3(2500, GAME_CONFIG.playerCenterHeight, 2500),
  localServerVelocity = new THREE.Vector3();
const frameClock = new THREE.Clock();
scene.add(localMesh);
type Remote = {
  mesh: THREE.Mesh;
  samples: { time: number; state: PlayerState }[];
};
const remotes = new Map<string, Remote>();
const chunks = new Map<string, THREE.Group>();
let socket: WebSocket | undefined,
  myId = "",
  name = "",
  serverId = "-",
  latest: WorldSnapshot | undefined,
  ping = 0,
  sequence = 0,
  yaw = 0,
  pitch = 0.4,
  debug = true,
  lastChunk = "",
  selectedQuickSlot = 0,
  attackQueued = false,
  mouseAttackHeld = false,
  keyboardAttackHeld = false;
const keys = new Set<string>();
const laserRenderer = new LaserRenderer(scene, (entityId) =>
  entityId === myId ? localMesh : remotes.get(entityId)?.mesh,
);
const inventoryController = new InventoryController((slot) => {
  selectedQuickSlot = slot;
});
const equippedWeaponRenderer = new EquippedWeaponRenderer();
const springArmCamera = new SpringArmCamera(camera);
function terrainHeight(x: number, z: number) {
  return (
    Math.sin(((x + GAME_CONFIG.worldSeed) % 311) * 0.018) * 0.35 +
    Math.cos(((z - GAME_CONFIG.worldSeed) % 277) * 0.016) * 0.3
  );
}
function makeChunk(cx: number, cz: number) {
  const size = GAME_CONFIG.renderChunkSize,
    g = new THREE.Group(),
    geo = new THREE.PlaneGeometry(size, size, 12, 12);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = cx * size + p.getX(i) + size / 2,
      z = cz * size + p.getZ(i) + size / 2;
    p.setY(i, terrainHeight(x, z));
  }
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: (cx + cz) % 2 ? 0x163a2d : 0x193f31,
      roughness: 1,
    }),
  );
  ground.position.set(cx * size + size / 2, 0, cz * size + size / 2);
  ground.userData.cameraCollider = true;
  g.add(ground);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x5f9a82 });
  const pts: THREE.Vector3[] = [];
  for (const x of [cx * size, (cx + 1) * size])
    if (x % GAME_CONFIG.cellSize === 0)
      pts.push(
        new THREE.Vector3(x, 0.18, cz * size),
        new THREE.Vector3(x, 0.18, (cz + 1) * size),
      );
  for (const z of [cz * size, (cz + 1) * size])
    if (z % GAME_CONFIG.cellSize === 0)
      pts.push(
        new THREE.Vector3(cx * size, 0.18, z),
        new THREE.Vector3((cx + 1) * size, 0.18, z),
      );
  if (pts.length)
    g.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pts),
        lineMat,
      ),
    );
  scene.add(g);
  chunks.set(`${cx}:${cz}`, g);
}
function updateChunks(x: number, z: number) {
  const size = GAME_CONFIG.renderChunkSize,
    cx = Math.floor(x / size),
    cz = Math.floor(z / size),
    current = `${cx}:${cz}`;
  if (current === lastChunk) return;
  lastChunk = current;
  const needed = new Set<string>();
  for (let dz = -3; dz <= 3; dz++)
    for (let dx = -3; dx <= 3; dx++) {
      const k = `${cx + dx}:${cz + dz}`;
      needed.add(k);
      if (!chunks.has(k)) makeChunk(cx + dx, cz + dz);
    }
  for (const [k, g] of chunks)
    if (!needed.has(k)) {
      scene.remove(g);
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      chunks.delete(k);
    }
}
function connect() {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(
    `${protocol}://${location.hostname}:${import.meta.env.VITE_SERVER_PORT ?? 3001}`,
  );
  socket.onopen = () =>
    socket!.send(
      JSON.stringify({
        type: "join_request",
        playerName: name,
        protocolVersion: GAME_CONFIG.protocolVersion,
      }),
    );
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data) as ServerMessage;
    if (msg.type === "authority_transfer") {
      serverId = msg.to;
      setStatus(`CONNECTÉ · ${serverId}`);
      toast(`TRANSFER ${msg.from} → ${msg.to}`);
    } else handle(msg);
  };
  socket.onclose = () => {
    setStatus("CONNEXION PERDUE");
    setTimeout(connect, 2000);
  };
}
function showLaser(
  attackerId: string,
  targetId: string | undefined,
  serverOrigin: { x: number; y: number; z: number },
  serverEnd: { x: number; y: number; z: number },
) {
  laserRenderer.show(attackerId, targetId, serverOrigin, serverEnd);
}
function handle(msg: ServerMessage) {
  if (msg.type === "laser_event") {
    showLaser(msg.attackerId, msg.targetId, msg.origin, msg.end);
    return;
  }
  if (msg.type === "join_accepted") {
    myId = msg.playerId;
    serverId = msg.serverId;
    localMesh.position.set(msg.spawnPosition.x, GAME_CONFIG.playerCenterHeight, msg.spawnPosition.z);
    localServerTarget.copy(localMesh.position);
    localServerVelocity.set(0, 0, 0);
    setStatus(`CONNECTÉ · ${serverId}`);
    return;
  }
  if (msg.type === "world_snapshot") {
    latest = msg;
    localServerTarget.set(
      msg.playerState.position.x,
      GAME_CONFIG.playerCenterHeight,
      msg.playerState.position.z,
    );
    localServerVelocity.set(
      msg.playerState.velocity.x,
      0,
      msg.playerState.velocity.z,
    );
    for (const state of msg.entities) {
      let r = remotes.get(state.id);
      if (!r) {
        const mesh = new THREE.Mesh(playerGeometry, remoteMaterial);
        scene.add(mesh);
        r = { mesh, samples: [] };
        remotes.set(state.id, r);
      }
      r.samples.push({ time: msg.serverTime, state });
      if (r.samples.length > 5) r.samples.shift();
    }
    const visible = new Set(msg.entities.map((x) => x.id));
    for (const [id, r] of remotes)
      if (!visible.has(id)) {
        scene.remove(r.mesh);
        remotes.delete(id);
      }
    updateHud();
  }
  if (msg.type === "pong") ping = Date.now() - msg.clientTimestamp;
  if (msg.type === "damage_event")
    toast(
      msg.targetId === myId ? `- ${msg.damage} HP` : `TOUCHÉ · ${msg.damage}`,
    );
  if (msg.type === "player_death")
    toast(msg.playerId === myId ? "VOUS ÊTES MORT" : "CIBLE ÉLIMINÉE");
}
function input() {
  if (!socket || socket.readyState !== 1 || !myId) return;
  const aimDirection = new THREE.Vector3();
  camera.getWorldDirection(aimDirection);
  const forward =
    Number(keys.has("KeyW") || keys.has("KeyZ")) - Number(keys.has("KeyS"));
  const side =
    Number(keys.has("KeyA") || keys.has("KeyQ")) - Number(keys.has("KeyD"));
  socket.send(
    JSON.stringify({
      type: "player_input",
      sequence: ++sequence,
      moveX: side,
      moveZ: forward,
      sprint: keys.has("ShiftLeft"),
      rotationY: yaw,
      aimDirection: { x: aimDirection.x, y: aimDirection.y, z: aimDirection.z },
      attackPressed: attackQueued,
      attackHeld: mouseAttackHeld || keyboardAttackHeld,
      selectedQuickSlot,
      clientTimestamp: Date.now(),
    }),
  );
  attackQueued = false;
  keys.delete("Space");
}
function predictedVelocity() {
  localMesh.rotation.y = yaw;
  const forward =
      Number(keys.has("KeyW") || keys.has("KeyZ")) - Number(keys.has("KeyS")),
    side =
      Number(keys.has("KeyA") || keys.has("KeyQ")) - Number(keys.has("KeyD")),
    length = Math.hypot(side, forward) || 1,
    speed = keys.has("ShiftLeft")
      ? GAME_CONFIG.sprintSpeed
      : GAME_CONFIG.walkSpeed,
    mx = side / length,
    mz = forward / length,
    sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  return new THREE.Vector3(
    (mx * cos + mz * sin) * speed,
    0,
    (-mx * sin + mz * cos) * speed,
  );
}
function render() {
  requestAnimationFrame(render);
  const dt = Math.min(frameClock.getDelta(), 0.05);
  if (myId && latest?.playerState.isAlive) {
    const velocity = predictedVelocity();
    localMesh.position.addScaledVector(velocity, dt);
    localServerTarget.addScaledVector(localServerVelocity, dt);
  }
  const localDistance = localMesh.position.distanceTo(localServerTarget);
  if (localDistance > 12) localMesh.position.copy(localServerTarget);
  else localMesh.position.lerp(localServerTarget, 1 - Math.exp(-5 * dt));
  updateChunks(localMesh.position.x, localMesh.position.z);
  const now = Date.now() - GAME_CONFIG.interpolationDelayMs;
  for (const r of remotes.values()) {
    const samples = r.samples;
    let a = samples[0],
      b = samples.at(-1);
    for (let i = 0; i < samples.length - 1; i++)
      if (samples[i]!.time <= now && samples[i + 1]!.time >= now) {
        a = samples[i];
        b = samples[i + 1];
        break;
      }
    if (a && b) {
      const t =
        a === b
          ? 1
          : THREE.MathUtils.clamp((now - a.time) / (b.time - a.time), 0, 1);
      r.mesh.position.set(
        THREE.MathUtils.lerp(a.state.position.x, b.state.position.x, t),
        GAME_CONFIG.playerCenterHeight,
        THREE.MathUtils.lerp(a.state.position.z, b.state.position.z, t),
      );
      r.mesh.rotation.y = THREE.MathUtils.lerp(
        a.state.rotationY,
        b.state.rotationY,
        t,
      );
    }
  }
  const cameraColliders: THREE.Object3D[] = [];
  for (const chunk of chunks.values())
    for (const object of chunk.children)
      if (object.userData.cameraCollider) cameraColliders.push(object);
  springArmCamera.update(localMesh.position, yaw, pitch, dt, cameraColliders);
  renderer.render(scene, camera);
}
function updateHud() {
  if (!latest) return;
  const p = latest.playerState;
  inventoryController.update(p.inventory);
  equippedWeaponRenderer.update(localMesh, p);
  for (const entity of latest.entities) {
    const remote = remotes.get(entity.id);
    if (remote) equippedWeaponRenderer.update(remote.mesh, entity);
  }
  const c = worldPositionToCell(p.position),
    ch = {
      x: Math.floor(p.position.x / GAME_CONFIG.renderChunkSize),
      z: Math.floor(p.position.z / GAME_CONFIG.renderChunkSize),
    };
  (document.querySelector("#health-fill") as HTMLElement).style.width =
    `${p.health}%`;
  document.querySelector("#health-text")!.textContent =
    `${p.health} / ${p.maxHealth}`;
  const d = document.querySelector("#debug") as HTMLElement;
  d.hidden = !debug;
  d.textContent = `JOUEUR  ${name}\nPOSITION  ${p.position.x.toFixed(1)}, ${p.position.z.toFixed(1)}\nCHUNK  ${ch.x}:${ch.z}\nCELLULE  ${cellCoordinatesToId(c)}\nSERVEUR  ${serverId}\nVISIBLES  ${latest.entities.length}\nTICK  ${latest.serverTick}\nPING  ${ping} ms\nVITESSE  ${Math.hypot(p.velocity.x, p.velocity.z).toFixed(1)} m/s`;
}
function setStatus(v: string) {
  document.querySelector("#status")!.textContent = v;
}
function toast(v: string) {
  const e = document.querySelector("#toast")!;
  e.textContent = v;
  setTimeout(() => {
    if (e.textContent === v) e.textContent = "";
  }, 1200);
}
document.querySelector("#join")!.addEventListener("submit", (e) => {
  e.preventDefault();
  name = (document.querySelector("#name") as HTMLInputElement).value.trim();
  if (name.length < 2) return;
  document.querySelector("#menu")!.remove();
  (document.querySelector("#hud") as HTMLElement).hidden = false;
  connect();
  renderer.domElement.requestPointerLock();
});
addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat) {
    attackQueued = true;
    keyboardAttackHeld = true;
  }
  if (/^Digit[1-4]$/.test(e.code))
    inventoryController.select(Number(e.code.at(-1)) - 1);
  if (e.code === "KeyI") inventoryController.toggle();
  keys.add(e.code);
  if (e.code === "F3") {
    debug = !debug;
    updateHud();
  }
});
addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Space") keyboardAttackHeld = false;
});
renderer.domElement.addEventListener("click", () => {
  if (myId && document.querySelector<HTMLElement>("#inventory-panel")!.hidden)
    renderer.domElement.requestPointerLock();
});
renderer.domElement.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    attackQueued = true;
    mouseAttackHeld = true;
  }
});
addEventListener("mouseup", (e) => {
  if (e.button === 0) mouseAttackHeld = false;
});
addEventListener(
  "wheel",
  (e) => {
    if (myId) {
      inventoryController.cycle(e.deltaY > 0 ? 1 : -1);
      e.preventDefault();
    }
  },
  { passive: false },
);
addEventListener("mousemove", (e) => {
  if (document.pointerLockElement) {
    yaw -= e.movementX * 0.0025;
    pitch = THREE.MathUtils.clamp(
      pitch + e.movementY * 0.002,
      CAMERA_PITCH_MIN,
      CAMERA_PITCH_MAX,
    );
  }
});
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
setInterval(input, 50);
setInterval(
  () =>
    socket?.readyState === 1 &&
    socket.send(JSON.stringify({ type: "ping", clientTimestamp: Date.now() })),
  2000,
);
updateChunks(2500, 2500);
render();
