import { describe, expect, it } from "vitest";
import { GameWorld } from "./game.js";

function placeForRangedTest(world: GameWorld) {
  const attacker = world.addPlayer("Shooter");
  const target = world.addPlayer("Target");
  attacker.position = { x: 2499, y: 0, z: 2500 };
  target.position = { x: 2599, y: 0, z: 2500 };
  attacker.currentCell = { x: 24, z: 25 };
  target.currentCell = { x: 25, z: 25 };
  world.partition.moveEntity(attacker.id, "25:25", "24:25");
  return { attacker, target };
}

describe("weapon firing modes", () => {
  it("does not let the knife damage a player behind the attacker", () => {
    const world = new GameWorld("test");
    const attacker = world.addPlayer("Knife");
    const target = world.addPlayer("Behind");
    attacker.position = { x: 100, y: 0, z: 100 };
    target.position = { x: 98, y: 0, z: 100 };
    attacker.currentCell = target.currentCell = { x: 1, z: 1 };
    world.partition.moveEntity(attacker.id, "25:25", "1:1");
    world.partition.moveEntity(target.id, "25:25", "1:1");
    world.setInput(attacker.id, { type:"player_input", sequence:1, moveX:0, moveZ:0, sprint:false, rotationY:Math.PI/2, attackPressed:true, selectedQuickSlot:0, clientTimestamp:0 });
    world.update(0.05, 1000);
    expect(target.health).toBe(100);
  });

  it("fires the pistol once for a pressed input", () => {
    const world = new GameWorld("test");
    const { attacker, target } = placeForRangedTest(world);
    world.setInput(attacker.id, { type:"player_input", sequence:1, moveX:0, moveZ:0, sprint:false, rotationY:Math.PI/2, attackPressed:true, attackHeld:true, selectedQuickSlot:1, clientTimestamp:0 });
    world.update(0.05, 1000);
    world.update(0.05, 1500);
    expect(target.health).toBe(80);
  });

  it("repeats AK-47 fire while the input stays held", () => {
    const world = new GameWorld("test");
    const { attacker, target } = placeForRangedTest(world);
    world.setInput(attacker.id, { type:"player_input", sequence:1, moveX:0, moveZ:0, sprint:false, rotationY:Math.PI/2, attackPressed:true, attackHeld:true, selectedQuickSlot:2, clientTimestamp:0 });
    world.update(0.05, 1000);
    world.update(0.05, 1050);
    world.update(0.05, 1110);
    expect(target.health).toBe(80);
  });

  it("uses the camera's vertical aim for firearms", () => {
    const world = new GameWorld("test");
    const { attacker, target } = placeForRangedTest(world);
    world.setInput(attacker.id, { type:"player_input", sequence:1, moveX:0, moveZ:0, sprint:false, rotationY:Math.PI/2, aimDirection:{x:1,y:0.3,z:0}, attackPressed:true, selectedQuickSlot:1, clientTimestamp:0 });
    world.update(0.05, 1000);
    expect(target.health).toBe(100);
  });
});
