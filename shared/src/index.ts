export const GAME_CONFIG = {
  protocolVersion: 1, worldSeed: 123456, worldSize: 5000,
  renderChunkSize: 50, chunkLoadRadius: 3, cellSize: 100,
  aoiCellRadius: 1, maxEntityVisibilityDistance: 180,
  serverTickRate: 20, snapshotRate: 20, interpolationDelayMs: 100,
  playerHeight: 1.7, playerRadius: 0.3, playerCenterHeight: 0.85,
  playerAimHeight: 1.25, playerHitRadius: 0.55,
  walkSpeed: 2.2, sprintSpeed: 6.2, playerMaxHealth: 100,
  attackDamage: 20, attackRange: 120, attackCooldownMs: 500,
  attackHalfAngleDegrees: 3, respawnDelayMs: 3000
} as const;

export const WEAPON_DEFINITIONS = {
  knife: { id: "knife", name: "Couteau", mode: "melee", damage: 35, range: 2.5, cooldownMs: 650, halfAngleDegrees: 22.5, color: 0xcbd5e1 },
  pistol: { id: "pistol", name: "Pistolet", mode: "semi", damage: 20, range: 120, cooldownMs: 420, halfAngleDegrees: 3, color: 0x64748b },
  ak47: { id: "ak47", name: "AK-47", mode: "automatic", damage: 10, range: 140, cooldownMs: 110, halfAngleDegrees: 4, color: 0x92400e },
} as const;
export type WeaponId = keyof typeof WEAPON_DEFINITIONS;
export type InventorySlot = { itemId: WeaponId; quantity: number } | null;
export type InventoryState = { slots: InventorySlot[]; quickSlots: Array<number | null>; selectedQuickSlot: number };
export const createStarterInventory = ():InventoryState => ({slots:[{itemId:"knife",quantity:1},{itemId:"pistol",quantity:1},{itemId:"ak47",quantity:1},...Array<InventorySlot>(13).fill(null)],quickSlots:[0,1,2,null],selectedQuickSlot:0});
export function getEquippedWeapon(inventory:InventoryState){const inventoryIndex=inventory.quickSlots[inventory.selectedQuickSlot];if(inventoryIndex==null)return undefined;const slot=inventory.slots[inventoryIndex];return slot?WEAPON_DEFINITIONS[slot.itemId]:undefined;}

export type Vector3Data = { x: number; y: number; z: number };
export type CellCoordinates = { x: number; z: number };
export type CellId = `${number}:${number}`;
export type PlayerState = {
  id: string; name: string; position: Vector3Data; rotationY: number;
  velocity: Vector3Data; health: number; maxHealth: number; isAlive: boolean;
  currentCell: CellCoordinates; ownerServerId: string;
  inventory: InventoryState;
};
export type JoinRequest = { type: "join_request"; playerName: string; protocolVersion: number };
export type JoinAccepted = { type: "join_accepted"; playerId: string; spawnPosition: Vector3Data; serverId: string; tickRate: number; cellSize: number; worldSeed: number };
export type PlayerInputMessage = { type: "player_input"; sequence: number; moveX: number; moveZ: number; sprint: boolean; rotationY: number; aimDirection?: Vector3Data; attackPressed: boolean; attackHeld?: boolean; selectedQuickSlot?: number; clientTimestamp: number };
export type WorldSnapshot = { type: "world_snapshot"; serverTick: number; serverTime: number; playerState: PlayerState; entities: PlayerState[]; removedEntityIds: string[] };
export type DamageEvent = { type: "damage_event"; attackerId: string; targetId: string; damage: number; targetHealth: number; serverTick: number };
export type LaserEvent = { type: "laser_event"; attackerId: string; targetId?: string; weaponId?: WeaponId; origin: Vector3Data; end: Vector3Data; serverTick: number };
export type DeathEvent = { type: "player_death"; playerId: string; killerId?: string; respawnAt: number };
export type RespawnEvent = { type: "player_respawn"; playerId: string; position: Vector3Data };
export type PingMessage = { type: "ping"; clientTimestamp: number };
export type PongMessage = { type: "pong"; clientTimestamp: number; serverTimestamp: number };
export type AuthorityTransferEvent = { type: "authority_transfer"; from: string; to: string };
export type ClientMessage = JoinRequest | PlayerInputMessage | PingMessage;
export type ServerMessage = JoinAccepted | WorldSnapshot | DamageEvent | LaserEvent | DeathEvent | RespawnEvent | PongMessage | AuthorityTransferEvent | { type: "error"; message: string };

export function worldPositionToCell(position: Pick<Vector3Data, "x" | "z">, size = GAME_CONFIG.cellSize): CellCoordinates {
  return { x: Math.floor(position.x / size), z: Math.floor(position.z / size) };
}
export function cellCoordinatesToId(cell: CellCoordinates): CellId { return `${cell.x}:${cell.z}`; }
export function getCellBounds(cell: CellCoordinates, size = GAME_CONFIG.cellSize) { return { minX: cell.x * size, maxX: (cell.x + 1) * size, minZ: cell.z * size, maxZ: (cell.z + 1) * size }; }
export function getNeighborCells(cell: CellCoordinates, radius: number): CellCoordinates[] {
  const result: CellCoordinates[] = [];
  for (let z = cell.z - radius; z <= cell.z + radius; z++) for (let x = cell.x - radius; x <= cell.x + radius; x++) result.push({ x, z });
  return result;
}
export function isPositionInsideCell(position: Pick<Vector3Data, "x" | "z">, cell: CellCoordinates, size = GAME_CONFIG.cellSize) {
  const b = getCellBounds(cell, size); return position.x >= b.minX && position.x < b.maxX && position.z >= b.minZ && position.z < b.maxZ;
}
export function distanceSquared(a: Vector3Data, b: Vector3Data) { const x=a.x-b.x, z=a.z-b.z; return x*x+z*z; }
export function normalizedAimDirection(input: Vector3Data | undefined, fallbackRotationY: number): Vector3Data {
  if (input && Number.isFinite(input.x) && Number.isFinite(input.y) && Number.isFinite(input.z)) {
    const length=Math.hypot(input.x,input.y,input.z);
    if(length>0.5&&length<1.5)return{x:input.x/length,y:input.y/length,z:input.z/length};
  }
  return{x:Math.sin(fallbackRotationY),y:0,z:Math.cos(fallbackRotationY)};
}
export function raySphereIntersectionDistance(origin:Vector3Data,direction:Vector3Data,center:Vector3Data,radius:number):number|undefined{
  const ox=origin.x-center.x,oy=origin.y-center.y,oz=origin.z-center.z;
  const projection=ox*direction.x+oy*direction.y+oz*direction.z;
  const discriminant=projection*projection-(ox*ox+oy*oy+oz*oz-radius*radius);
  if(discriminant<0)return undefined;
  const near=-projection-Math.sqrt(discriminant),far=-projection+Math.sqrt(discriminant);
  if(far<0)return undefined;
  return near>=0?near:far;
}
export function isInAttackCone(attacker: PlayerState, target: PlayerState, range:number=GAME_CONFIG.attackRange, halfAngleDegrees:number=GAME_CONFIG.attackHalfAngleDegrees) {
  const dx=target.position.x-attacker.position.x, dz=target.position.z-attacker.position.z;
  const distance=Math.hypot(dx,dz); if (!distance || distance > range) return false;
  const fx=Math.sin(attacker.rotationY), fz=Math.cos(attacker.rotationY);
  return (dx/distance)*fx+(dz/distance)*fz >= Math.cos(halfAngleDegrees*Math.PI/180);
}
