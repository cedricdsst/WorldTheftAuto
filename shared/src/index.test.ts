import { describe, expect, it } from "vitest";
import { cellCoordinatesToId, getNeighborCells, isPositionInsideCell, worldPositionToCell } from "./index";
describe("cell math", () => {
  it("handles boundaries and negative coordinates", () => { expect(worldPositionToCell({x:99,z:0})).toEqual({x:0,z:0}); expect(worldPositionToCell({x:100,z:-0.1})).toEqual({x:1,z:-1}); });
  it("creates stable ids and neighbors", () => { expect(cellCoordinatesToId({x:-2,z:3})).toBe("-2:3"); expect(getNeighborCells({x:0,z:0},1)).toHaveLength(9); });
  it("uses half-open bounds", () => { expect(isPositionInsideCell({x:99.99,z:1},{x:0,z:0})).toBe(true); expect(isPositionInsideCell({x:100,z:1},{x:0,z:0})).toBe(false); });
});
