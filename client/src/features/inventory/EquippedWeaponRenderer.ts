import * as THREE from "three";
import { getEquippedWeapon, type PlayerState, type WeaponId } from "@mmo/shared";

const geometries: Record<WeaponId, THREE.BoxGeometry> = {
  knife: new THREE.BoxGeometry(0.12, 0.12, 1.05),
  pistol: new THREE.BoxGeometry(0.22, 0.28, 0.65),
  ak47: new THREE.BoxGeometry(0.22, 0.25, 1.25),
};

export class EquippedWeaponRenderer {
  private readonly materials = new Map<WeaponId, THREE.MeshStandardMaterial>();

  update(playerMesh: THREE.Object3D, state: PlayerState): void {
    const weapon = getEquippedWeapon(state.inventory);
    const current = playerMesh.userData.weaponMesh as THREE.Mesh | undefined;
    if (current?.userData.weaponId === weapon?.id) return;
    if (current) playerMesh.remove(current);
    if (!weapon) { delete playerMesh.userData.weaponMesh; return; }
    let material = this.materials.get(weapon.id);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: weapon.color, roughness: 0.55, metalness: weapon.id === "knife" ? 0.7 : 0.15 });
      this.materials.set(weapon.id, material);
    }
    const mesh = new THREE.Mesh(geometries[weapon.id], material);
    mesh.position.set(0.65, 0.25, 0.35);
    mesh.rotation.x = weapon.id === "knife" ? -0.35 : 0;
    mesh.userData.weaponId = weapon.id;
    playerMesh.userData.weaponMesh = mesh;
    playerMesh.add(mesh);
  }
}
