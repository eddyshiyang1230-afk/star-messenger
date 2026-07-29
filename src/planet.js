import * as THREE from "three";
import { R, heightAt, groundRadius, surfacePoint, orientToSurface } from "./world.js";

// 随机方向
function randDir() {
  const u = Math.random(), v = Math.random();
  const t = 2 * Math.PI * u, p = Math.acos(2 * v - 1);
  return new THREE.Vector3(Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t));
}

function biomeColor(dir, h) {
  const c = new THREE.Color();
  if (h < -0.6) c.setHex(0x2f6f8f);        // 低洼→水边泥青
  else if (h < 0.6) c.setHex(0x4a8f5a);    // 平原草地
  else if (h < 1.8) c.setHex(0x6ba86a);    // 丘陵浅绿
  else c.setHex(0xcfd6e0);                 // 高地雪白
  // 极地偏白
  const lat = Math.abs(dir.y);
  if (lat > 0.82) c.lerp(new THREE.Color(0xeaf0ff), (lat - 0.82) / 0.18);
  return c;
}

export function buildPlanet(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // 星球主体：细分二十面体 + 地形位移 + 顶点色
  const geo = new THREE.IcosahedronGeometry(R, 48);
  const pos = geo.attributes.position;
  const colors = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const h = heightAt(v);
    const r = R + h;
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
    const c = biomeColor(v, h);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const planet = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false })
  );
  planet.castShadow = planet.receiveShadow = true;
  group.add(planet);

  // 海洋：半透明球壳（覆盖低洼）
  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(R - 0.4, 64, 48),
    new THREE.MeshStandardMaterial({
      color: 0x2f7fa8, emissive: 0x123a4f, emissiveIntensity: 0.4,
      transparent: true, opacity: 0.85, roughness: 0.25, metalness: 0.3,
    })
  );
  group.add(ocean);

  // 大气辉光
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(R + 6, 48, 32),
    new THREE.MeshBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.08, side: THREE.BackSide })
  );
  group.add(atmo);

  // 地表装饰：树 / 岩石 / 小屋
  const decoColliders = []; // 圆柱碰撞 { dir, radius }
  function place(mesh, dir, extra = 0) {
    const up = dir.clone().normalize();
    mesh.position.copy(surfacePoint(up, extra));
    orientToSurface(mesh, up, new THREE.Vector3(1, 0, 0));
    group.add(mesh);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  const leafMats = [0x2f6d4a, 0x3f7d55, 0x5a8f3a].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })
  );
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x556, roughness: 1 });
  const houseWall = [0x9a7b5a, 0xb08a6a, 0x8a9ab0].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })
  );
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8a3b4a, roughness: 1 });

  // 树 60
  for (let i = 0; i < 60; i++) {
    const dir = randDir();
    if (heightAt(dir) < -0.2 || Math.abs(dir.y) > 0.8) continue;
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6), trunkMat);
    trunk.position.y = 0.8; trunk.castShadow = true; t.add(trunk);
    for (let k = 0; k < 2; k++) {
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.9 - k * 0.25, 0),
        leafMats[i % leafMats.length]
      );
      leaf.position.y = 1.8 + k * 0.6; leaf.castShadow = true; t.add(leaf);
    }
    place(t, dir);
    decoColliders.push({ dir: dir.clone().normalize(), radius: 0.7 });
  }

  // 岩石 40
  for (let i = 0; i < 40; i++) {
    const dir = randDir();
    if (heightAt(dir) < -0.4) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 + Math.random() * 0.7, 0), rockMat);
    rock.castShadow = true;
    place(rock, dir, 0.2);
  }

  // 小屋 14
  const houses = [];
  for (let i = 0; i < 14; i++) {
    const dir = randDir();
    if (heightAt(dir) < 0 || Math.abs(dir.y) > 0.7) continue;
    const hs = new THREE.Group();
    const w = 2.2, d = 2.2, h = 2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseWall[i % houseWall.length]);
    body.position.y = h / 2; body.castShadow = body.receiveShadow = true; hs.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.3, 4), roofMat);
    roof.rotation.y = Math.PI / 4; roof.position.y = h + 0.65; roof.castShadow = true; hs.add(roof);
    // 窗
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x162, emissive: 0xffd98a, emissiveIntensity: 0.8 })
    );
    win.position.set(0, 1, d / 2 + 0.02); hs.add(win);
    place(hs, dir);
    houses.push(hs);
    decoColliders.push({ dir: dir.clone().normalize(), radius: 1.6 });
  }

  return { group, planet, decoColliders };
}
