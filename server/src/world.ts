import { GAME_CONFIG, cellCoordinatesToId, getNeighborCells, type CellCoordinates, type CellId } from "@mmo/shared";
export class WorldCell { entityIds = new Set<string>(); constructor(public id: CellId, public coordinates: CellCoordinates, public ownerServerId: string) {} }
export class WorldPartition {
  cells = new Map<CellId, WorldCell>();
  constructor(private ownerServerId: string) {}
  private ensure(id: CellId) { let c=this.cells.get(id); if(!c){const [x,z]=id.split(":").map(Number); c=new WorldCell(id,{x:x!,z:z!},this.ownerServerId);this.cells.set(id,c);} return c; }
  addEntity(entityId:string, cellId:CellId){this.ensure(cellId).entityIds.add(entityId);}
  removeEntity(entityId:string, cellId:CellId){const c=this.cells.get(cellId);c?.entityIds.delete(entityId);if(c?.entityIds.size===0)this.cells.delete(cellId);}
  moveEntity(entityId:string, from:CellId, to:CellId){if(from===to)return;this.removeEntity(entityId,from);this.addEntity(entityId,to);}
  getEntitiesInNearbyCells(cell:CellCoordinates,radius:number=GAME_CONFIG.aoiCellRadius){const ids=new Set<string>();for(const c of getNeighborCells(cell,radius))for(const id of this.cells.get(cellCoordinatesToId(c))?.entityIds??[])ids.add(id);return [...ids];}
}
