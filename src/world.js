import * as THREE from "three";

// 星球半径（基础地面球半径）
export const R = 34;

// 地形高度场：输入单位方向向量，返回径向起伏（山丘）
// planet 网格与角色控制器共用它，保证"人踩在地形上"
export function heightAt(dir) {
  const x = dir.x, y = dir.y, z = dir.z;
  let h = 0;
  h += 1.6 * Math.sin(x * 2.4 + 0.7) * Math.cos(y * 2.1);
  h += 1.1 * Math.sin(z * 3.1 + 1.9);
  h += 0.7 * Math.sin(y * 4.3 + z * 2.0);
  h += 0.5 * Math.cos(x * 5.0 - y * 3.0);
  return h;
}

// 某方向的地面半径
export function groundRadius(dir) {
  return R + heightAt(dir);
}

// 方向 → 地表点
export function surfacePoint(dir, extra = 0) {
  return dir.clone().normalize().multiplyScalar(groundRadius(dir) + extra);
}

const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _up0 = new THREE.Vector3(0, 1, 0);
const _fwd0 = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _cross = new THREE.Vector3();

// 让物体“站”在球面上：+Y 对齐 up，并朝向 faceDir（切向）
export function orientToSurface(obj, up, faceDir) {
  _q1.setFromUnitVectors(_up0, up);
  if (!faceDir) {
    obj.quaternion.copy(_q1);
    return;
  }
  _a.copy(_fwd0).applyQuaternion(_q1); // 对齐 up 后的默认前向
  // desired 投影到切平面
  _b.copy(faceDir).addScaledVector(up, -faceDir.dot(up)).normalize();
  if (_b.lengthSq() < 1e-6) {
    obj.quaternion.copy(_q1);
    return;
  }
  const dot = THREE.MathUtils.clamp(_a.dot(_b), -1, 1);
  _cross.crossVectors(_a, _b);
  const sign = _cross.dot(up) < 0 ? -1 : 1;
  const angle = Math.acos(dot) * sign;
  _q2.setFromAxisAngle(up, angle);
  obj.quaternion.copy(_q2).multiply(_q1);
}
