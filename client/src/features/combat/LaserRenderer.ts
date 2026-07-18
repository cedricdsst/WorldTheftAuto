import * as THREE from "three";

export type NetworkPoint = { x: number; y: number; z: number };

/** Presentation-only laser. Hit validation always remains on the simulation node. */
export class LaserRenderer {
  constructor(
    private readonly scene: THREE.Scene,
    private readonly resolveEntityMesh: (entityId: string) => THREE.Object3D | undefined,
  ) {}

  show(attackerId: string, targetId: string | undefined, serverOrigin: NetworkPoint, serverEnd: NetworkPoint): void {
    const attacker = this.resolveEntityMesh(attackerId);
    const target = targetId ? this.resolveEntityMesh(targetId) : undefined;
    const origin = attacker?.position.clone() ?? this.vector(serverOrigin);
    let end: THREE.Vector3;

    if (target) {
      end = target.position.clone();
    } else {
      const serverDirection = this.vector(serverEnd).sub(this.vector(serverOrigin));
      const range = serverDirection.length();
      end = origin.clone().add(serverDirection.normalize().multiplyScalar(range));
    }

    origin.addScaledVector(end.clone().sub(origin).normalize(), 0.7);
    this.spawnBeam(origin, end, Boolean(targetId));
  }

  private spawnBeam(origin: THREE.Vector3, end: THREE.Vector3, hit: boolean): void {
    const geometry = new THREE.BufferGeometry().setFromPoints([origin, end]);
    const material = new THREE.LineBasicMaterial({
      color: hit ? 0xffee88 : 0x68e8ff,
      transparent: true,
      opacity: 1,
    });
    const beam = new THREE.Line(geometry, material);
    this.scene.add(beam);
    const startedAt = performance.now();

    const fade = () => {
      const progress = (performance.now() - startedAt) / 220;
      material.opacity = 1 - progress;
      if (progress < 1) requestAnimationFrame(fade);
      else {
        this.scene.remove(beam);
        geometry.dispose();
        material.dispose();
      }
    };
    requestAnimationFrame(fade);
  }

  private vector(point: NetworkPoint): THREE.Vector3 {
    return new THREE.Vector3(point.x, point.y, point.z);
  }
}
