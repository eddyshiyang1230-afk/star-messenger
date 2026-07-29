import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { createPlayer } from "./character.js";

// 角色加载器：优先加载真实 GLTF 骨骼模型（放 public/avatar.glb），
// 加载失败或无文件时回退到程序化角色（character.js）。
// 对齐 5162 的 SkinnedMesh + AnimationMixer + Draco 管线。
export async function loadAvatar(scene, url = "/avatar.gltf") {
  const fallback = () => {
    const p = createPlayer();
    scene.add(p.group);
    return {
      group: p.group, parts: p.parts, custom: p.custom,
      mixer: null, skinned: false,
      setAnim() {}, update() {},
    };
  };

  // 先探测文件是否存在，避免 404 噪音
  let exists = false;
  try {
    const head = await fetch(url, { method: "HEAD" });
    exists = head.ok;
  } catch { exists = false; }
  if (!exists) return fallback();

  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.6/");
  loader.setDRACOLoader(draco);

  try {
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // 归一化到约 1.8m 高、脚在原点
    const box = new THREE.Box3().setFromObject(model);
    const h = box.max.y - box.min.y || 1.8;
    const s = 1.8 / h;
    model.scale.setScalar(s);
    model.position.y = -box.min.y * s;

    const holder = new THREE.Group();
    holder.add(model);
    scene.add(holder);

    const mixer = new THREE.AnimationMixer(model);
    const clips = {};
    for (const c of gltf.animations) clips[c.name.toLowerCase()] = mixer.clipAction(c);

    // ---------- 骨骼模型换装：配件挂到 head 骨骼，主材质换色 ----------
    let headBone = null, bodyMat = null;
    model.traverse((o) => {
      if (o.isBone && /head/i.test(o.name)) headBone = o;
      if (o.isMesh && o.material && !bodyMat) bodyMat = o.material;
    });
    const custom = buildBoneCustom(model, headBone, bodyMat);

    // 命中常见命名（idle/run/walk/jump），否则用第一个
    function pick(...names) {
      for (const n of names) {
        const k = Object.keys(clips).find((x) => x.includes(n));
        if (k) return clips[k];
      }
      return gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
    }
    const anim = {
      idle: pick("idle", "afk", "stand"),
      run: pick("run", "sprint"),
      walk: pick("walk", "run"),
      jump: pick("jump", "air"),
    };
    let current = null;
    function setAnim(name, speed = 1) {
      const a = anim[name];
      if (!a || a === current) { if (a) a.timeScale = speed; return; }
      if (current) current.fadeOut(0.2);
      a.reset().fadeIn(0.2).play();
      a.timeScale = speed;
      current = a;
    }
    setAnim("idle");

    return {
      group: holder, parts: null, custom,
      mixer, skinned: true, setAnim,
      update: (dt) => mixer.update(dt),
    };
  } catch (e) {
    console.warn("GLTF 加载失败，回退程序化角色:", e.message);
    return fallback();
  }
}

// 为骨骼模型构建 customization.js 所需的 custom 接口
// 主材质承载 发/上衣/斗篷 色；鞋色复用主材质；配件挂 head 骨骼
function buildBoneCustom(model, headBone, bodyMat) {
  const parent = headBone || model;
  const scale = headBone ? 1 : 1; // head 骨骼局部坐标≈单位

  // 帽子
  const hat = new THREE.Group();
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x5566cc, roughness: 0.7 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16), cloakMat);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 16), cloakMat);
  cone.position.y = 0.18; hat.add(brim, cone); hat.position.y = 0.28; hat.visible = false;
  parent.add(hat);

  // 围巾
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xcc5a5a, roughness: 0.8 });
  const scarf = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), scarfMat);
  ring.rotation.x = Math.PI / 2;
  scarf.add(ring); scarf.position.y = -0.18; scarf.visible = false;
  parent.add(scarf);

  // 眼镜
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x222, metalness: 0.6, roughness: 0.3 });
  const glasses = new THREE.Group();
  for (const ex of [-0.08, 0.08]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), glassMat);
    rim.position.set(ex, 0, 0); glasses.add(rim);
  }
  glasses.position.set(0, 0.02, 0.16); glasses.visible = false;
  parent.add(glasses);

  // 主材质代理：发/上衣/斗篷 三者共享 body 材质色（骨骼模型单材质），鞋同理
  const proxy = bodyMat || new THREE.MeshStandardMaterial();
  // hairMat 用主材质；top/cloak 也代理到主材质，保证换色可见
  return {
    hairMat: proxy, topMat: proxy, cloakMat, shoeMat: proxy,
    hat, scarf, scarfMat, glasses,
  };
}
