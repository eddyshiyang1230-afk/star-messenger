// 生成默认骨骼角色 public/avatar.glb
// 使用 three.js 构建 SkinnedMesh + 骨骼 + idle/walk/run/jump 动画，GLTFExporter 导出 .glb
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// GLTFExporter(binary) 依赖浏览器 FileReader → Node 端最小 polyfill
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    _done(res) {
      this.result = res;
      this.readyState = 2;
      this.onload && this.onload({ target: this });
      this.onloadend && this.onloadend({ target: this });
    }
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((ab) => this._done(ab));
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((ab) => {
        const b64 = Buffer.from(ab).toString("base64");
        this._done(`data:${blob.type || "application/octet-stream"};base64,${b64}`);
      });
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- 骨骼定义（简单双足人形） ----------
// 层级：root -> hips -> spine -> head
//                    -> legL/legR (upper->lower)
//                    -> armL/armR
function bone(name, pos) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(...pos);
  return b;
}

const root = bone("root", [0, 0, 0]);
const hips = bone("hips", [0, 0.95, 0]);
const spine = bone("spine", [0, 0.35, 0]);
const head = bone("head", [0, 0.45, 0]);
const armL = bone("armL", [-0.35, 0.28, 0]);
const armLLow = bone("armLLow", [-0.28, -0.02, 0]);
const armR = bone("armR", [0.35, 0.28, 0]);
const armRLow = bone("armRLow", [0.28, -0.02, 0]);
const legL = bone("legL", [-0.16, -0.05, 0]);
const legLLow = bone("legLLow", [0, -0.45, 0]);
const legR = bone("legR", [0.16, -0.05, 0]);
const legRLow = bone("legRLow", [0, -0.45, 0]);

root.add(hips);
hips.add(spine);
spine.add(head);
spine.add(armL); armL.add(armLLow);
spine.add(armR); armR.add(armRLow);
hips.add(legL); legL.add(legLLow);
hips.add(legR); legR.add(legRLow);

const bones = [root, hips, spine, head, armL, armLLow, armR, armRLow, legL, legLLow, legR, legRLow];
const skeleton = new THREE.Skeleton(bones);

// ---------- 蒙皮网格（胶囊躯干 + 头 + 四肢用一个盒体近似，按骨骼加权） ----------
// 简化：用一个较高的胶囊几何，垂直方向按 y 分配到 hips/spine/head，肢体粗略
const geo = new THREE.CapsuleGeometry(0.32, 1.3, 6, 16);
geo.translate(0, 1.05, 0); // 脚在 y=0 附近
const pos = geo.attributes.position;
const skinIndices = [];
const skinWeights = [];
const boneIndex = (b) => bones.indexOf(b);
for (let i = 0; i < pos.count; i++) {
  const y = pos.getY(i);
  let bi, bj = boneIndex(hips), wa, wb;
  if (y > 1.6) { bi = boneIndex(head); wa = 1; wb = 0; }
  else if (y > 1.1) { bi = boneIndex(spine); bj = boneIndex(head); wa = 0.7; wb = 0.3; }
  else if (y > 0.7) { bi = boneIndex(spine); bj = boneIndex(hips); wa = 0.6; wb = 0.4; }
  else { bi = boneIndex(hips); bj = boneIndex(legL); wa = 0.8; wb = 0.2; }
  skinIndices.push(bi, bj, 0, 0);
  skinWeights.push(wa, wb, 0, 0);
}
geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

const mat = new THREE.MeshStandardMaterial({ color: 0x5566cc, roughness: 0.75, metalness: 0.05 });
const mesh = new THREE.SkinnedMesh(geo, mat);
mesh.name = "AvatarBody";
mesh.add(root);
mesh.bind(skeleton);

// 头部单独一个球（子网格挂 head 骨骼位置，静态即可）
const headMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.26, 16, 16),
  new THREE.MeshStandardMaterial({ color: 0xf2d5c0, roughness: 0.8 })
);
headMesh.name = "AvatarHead";
headMesh.position.set(0, 1.78, 0);

const container = new THREE.Group();
container.name = "Avatar";
container.add(mesh, headMesh);

// ---------- 动画片段 ----------
// 工具：生成绕 X 轴摆动的 quaternion 轨道
function swingTrack(boneName, times, angles) {
  const values = [];
  const q = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0, 0);
  for (const a of angles) {
    q.setFromAxisAngle(axis, a);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}
function posTrack(boneName, times, ys, baseY) {
  const values = [];
  for (const y of ys) values.push(0, baseY + y, 0);
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

// idle：轻微呼吸 + 手臂微摆
const idleClip = new THREE.AnimationClip("idle", 2, [
  posTrack("hips", [0, 1, 2], [0, 0.02, 0], 0.95),
  swingTrack("armL", [0, 1, 2], [0.05, 0.12, 0.05]),
  swingTrack("armR", [0, 1, 2], [-0.05, -0.12, -0.05]),
  swingTrack("spine", [0, 1, 2], [0, 0.03, 0]),
]);

// walk：腿臂对摆
const wt = [0, 0.25, 0.5, 0.75, 1];
const walkClip = new THREE.AnimationClip("walk", 1, [
  swingTrack("legL", wt, [0.5, 0, -0.5, 0, 0.5]),
  swingTrack("legR", wt, [-0.5, 0, 0.5, 0, -0.5]),
  swingTrack("armL", wt, [-0.4, 0, 0.4, 0, -0.4]),
  swingTrack("armR", wt, [0.4, 0, -0.4, 0, 0.4]),
  posTrack("hips", wt, [0, 0.05, 0, 0.05, 0], 0.95),
]);

// run：幅度更大 + 前倾
const runClip = new THREE.AnimationClip("run", 0.7, [
  swingTrack("legL", wt, [0.9, 0, -0.9, 0, 0.9]),
  swingTrack("legR", wt, [-0.9, 0, 0.9, 0, -0.9]),
  swingTrack("armL", wt, [-0.8, 0, 0.8, 0, -0.8]),
  swingTrack("armR", wt, [0.8, 0, -0.8, 0, 0.8]),
  swingTrack("spine", [0, 1], [0.2, 0.2]),
  posTrack("hips", wt, [0, 0.09, 0, 0.09, 0], 0.95),
]);

// jump：屈腿蓄力 + 展开
const jt = [0, 0.3, 0.6, 1];
const jumpClip = new THREE.AnimationClip("jump", 1, [
  swingTrack("legL", jt, [0.6, 0.9, -0.2, 0]),
  swingTrack("legR", jt, [0.6, 0.9, -0.2, 0]),
  swingTrack("armL", jt, [0.3, -0.8, -1.2, 0]),
  swingTrack("armR", jt, [-0.3, 0.8, 1.2, 0]),
  posTrack("hips", jt, [-0.1, -0.2, 0.15, 0], 0.95),
]);

const clips = [idleClip, walkClip, runClip, jumpClip];

// ---------- 导出 glTF(JSON + 内嵌 buffer，避开 binary 的 FileReader 链路） ----------
const exporter = new GLTFExporter();
let result;
try {
  result = await new Promise((resolve, reject) => {
    exporter.parse(container, resolve, reject, { binary: false, animations: clips });
  });
} catch (err) {
  console.error("导出失败:", err);
  process.exit(1);
}

const outDir = path.join(__dirname, "..", "public");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "avatar.gltf");
writeFileSync(outFile, JSON.stringify(result));
const kb = (Buffer.byteLength(JSON.stringify(result)) / 1024).toFixed(1);
console.log(`✅ 已生成 ${outFile}  (${kb} KB, 动画: ${clips.map((c) => c.name).join("/")})`);
