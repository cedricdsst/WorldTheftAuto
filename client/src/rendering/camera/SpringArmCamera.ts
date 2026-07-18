import * as THREE from "three";

export const CAMERA_PITCH_MIN = -1.3;
export const CAMERA_PITCH_MAX = 1.2;

export type SpringArmOptions = {
  armLength: number;
  minimumArmLength: number;
  pivotHeight: number;
  collisionPadding: number;
  returnSpeed: number;
};

const DEFAULT_OPTIONS: SpringArmOptions = {
  armLength: 8,
  minimumArmLength: 0.65,
  pivotHeight: 0.8,
  collisionPadding: 0.3,
  returnSpeed: 5,
};

/**
 * Third-person camera boom inspired by Unreal's SpringArm.
 * It retracts immediately on obstruction and eases back to its natural length.
 */
export class SpringArmCamera {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pivot = new THREE.Vector3();
  private readonly armDirection = new THREE.Vector3();
  private readonly desiredPosition = new THREE.Vector3();
  private currentLength: number;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly options: SpringArmOptions = DEFAULT_OPTIONS,
  ) {
    this.currentLength = options.armLength;
  }

  update(target: THREE.Vector3, yaw: number, pitch: number, deltaSeconds: number, colliders: THREE.Object3D[]): void {
    this.pivot.copy(target).add(new THREE.Vector3(0, this.options.pivotHeight, 0));
    this.armDirection.set(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ).normalize();

    this.raycaster.set(this.pivot, this.armDirection);
    this.raycaster.near = 0;
    this.raycaster.far = this.options.armLength;
    const obstruction = this.raycaster.intersectObjects(colliders, false)[0];
    const safeLength = obstruction
      ? Math.max(this.options.minimumArmLength, obstruction.distance - this.options.collisionPadding)
      : this.options.armLength;

    // Moving inward must be immediate to prevent clipping; extension is spring-damped.
    if (safeLength < this.currentLength) this.currentLength = safeLength;
    else this.currentLength = THREE.MathUtils.lerp(
      this.currentLength,
      safeLength,
      1 - Math.exp(-this.options.returnSpeed * deltaSeconds),
    );

    this.desiredPosition.copy(this.pivot).addScaledVector(this.armDirection, this.currentLength);
    this.camera.position.copy(this.desiredPosition);
    this.camera.lookAt(this.pivot);
  }
}
