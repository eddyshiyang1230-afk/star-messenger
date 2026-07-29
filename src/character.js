import * as THREE from "three";

// 主角：星光信使（可换装），返回动画部件 + 可定制材质/配件
export function createPlayer() {
  const g = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({ color: 0xf2d5c0, roughness: 0.8 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x36407a, roughness: 0.8 });
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x5566cc, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xeaf0ff, roughness: 0.6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2a3050, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.7, 6, 12), topMat);
  torso.position.y = 1.05; torso.castShadow = true; g.add(torso);

  const cape = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 12, 1, true, 0, Math.PI), cloakMat);
  cape.position.set(0, 1.15, -0.18); cape.rotation.x = 0.15; cape.castShadow = true; g.add(cape);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), skin);
  head.position.y = 1.75; head.castShadow = true; g.add(head);

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat
  );
  hairMesh.position.y = 1.79; g.add(hairMesh);

  // 帽子（可开关）
  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), cloakMat);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 16), cloakMat);
  cone.position.y = 0.26; hat.add(brim, cone); hat.position.y = 2.02; hat.visible = false;
  g.add(hat);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2f6bd8, emissive: 0x1a3f8f, emissiveIntensity: 0.4 });
  for (const ex of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eye.position.set(ex, 1.76, 0.25); g.add(eye);
  }

  // 围巾（可开关，可换色）
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xcc5a5a, roughness: 0.8 });
  const scarf = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 16), scarfMat);
  ring.rotation.x = Math.PI / 2;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.06), scarfMat);
  tail.position.set(0.18, -0.25, 0.2);
  scarf.add(ring, tail); scarf.position.y = 1.5; scarf.visible = false;
  g.add(scarf);

  // 眼镜（可开关）
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x222, metalness: 0.6, roughness: 0.3 });
  const glasses = new THREE.Group();
  for (const ex of [-0.1, 0.1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12), glassMat);
    rim.position.set(ex, 0, 0); glasses.add(rim);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.012), glassMat);
  glasses.add(bridge);
  glasses.position.set(0, 1.76, 0.27); glasses.visible = false;
  g.add(glasses);

  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.5, 4, 8), shoeMat);
  const legR = legL.clone();
  legL.position.set(-0.15, 0.42, 0); legR.position.set(0.15, 0.42, 0);
  legL.castShadow = legR.castShadow = true; g.add(legL, legR);

  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 4, 8), topMat);
  const armR = armL.clone();
  armL.position.set(-0.42, 1.1, 0); armR.position.set(0.42, 1.1, 0);
  armL.castShadow = armR.castShadow = true; g.add(armL, armR);

  const aura = new THREE.PointLight(0x9fb8ff, 2.2, 6, 2);
  aura.position.set(0, 1.4, 0); g.add(aura);

  // 送信袋（背在身上的信）
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.35, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xf3e6c8, emissive: 0x000, roughness: 0.9 })
  );
  bag.position.set(0.36, 1.0, -0.28); bag.rotation.y = -0.4; g.add(bag);

  return {
    group: g,
    parts: { torso, legL, legR, armL, armR, cape },
    custom: { topMat, cloakMat, hairMat, shoeMat, hat, scarf, scarfMat, glasses },
  };
}
