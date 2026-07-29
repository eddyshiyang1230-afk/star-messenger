import * as THREE from "three";
import { buildPlanet } from "./planet.js";
import { loadAvatar } from "./avatar.js";
import { createNPCs, updateNPCs } from "./entities.js";
import { createCustomizer } from "./customization.js";
import { createDayNight, createBGM } from "./daynight.js";
import { R, groundRadius, orientToSurface } from "./world.js";
import "./style.css";

// ---------- 渲染 / 场景 ----------
const app = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a1a);
scene.fog = new THREE.Fog(0x070a1a, 60, 160);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);

// 灯光
const hemi = new THREE.HemisphereLight(0x9db0ff, 0x20233a, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.3);
sun.position.set(80, 120, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
scene.add(sun);

// 昼夜循环
const dayNight = createDayNight(scene, sun, hemi, { cycle: 140 });

// 星空 + 远方星系
const starGeo = new THREE.BufferGeometry();
const sp = [];
for (let i = 0; i < 2500; i++) {
  const r = 400 + Math.random() * 400;
  const t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
  sp.push(r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t));
}
starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 })));

// ---------- 世界 ----------
const planet = buildPlanet(scene);
const deco = planet.decoColliders;
const npcs = createNPCs(scene);

// ---------- 角色（异步：优先 GLTF 骨骼，回退程序化） ----------
const avatar = await loadAvatar(scene, "/avatar.gltf");
const player = avatar.group;
const parts = avatar.parts;   // 程序化时有，骨骼时为 null
let customizer = null;
if (avatar.custom) {
  customizer = createCustomizer(avatar.custom);
  customizer.render(document.getElementById("czRows"));
} else {
  // 骨骼模型不支持部件换装 → 隐藏换装入口提示
  const tip = document.querySelector(".controls");
  if (tip) tip.innerHTML = tip.innerHTML.replace(" · <b>C</b> 换装", "");
}

// 出生点
let startDir = new THREE.Vector3(0, 0.05, 1).normalize();
player.position.copy(startDir.clone().multiplyScalar(groundRadius(startDir)));

// ---------- 状态 ----------
const PR = 0.5;
const G = 26, JUMP = 8.5;
const st = {
  alt: player.position.length(),
  vy: 0, onGround: true,
  camYaw: 0, camPitch: 0.4, camDist: 8,
  speed: 0, phase: 0,
  faceDir: new THREE.Vector3(0, 0, 1),
  done: 0,
  carrying: null,
  won: false,
  czOpen: false,
};
const totalLetters = npcs.filter((n) => n.data.letterTo).length;
document.getElementById("totalCount").textContent = totalLetters;

// ---------- 音效（WebAudio 合成，无外部资源） ----------
let actx = null;
let bgm = null;
function blip(freq, dur = 0.12, type = "sine", gain = 0.12) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g).connect(actx.destination);
  o.start(); o.stop(actx.currentTime + dur);
}
const sfx = {
  jump: () => blip(520, 0.12, "square", 0.08),
  pickup: () => { blip(660, 0.1); setTimeout(() => blip(880, 0.14), 90); },
  deliver: () => { blip(523, 0.14); setTimeout(() => blip(659, 0.14), 110); setTimeout(() => blip(784, 0.22), 220); },
  ui: () => blip(400, 0.06, "triangle", 0.07),
};

// ---------- 输入 ----------
const keys = {};
addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "KeyE") interact();
  if (e.code === "KeyC") toggleCustomize();
});
addEventListener("keyup", (e) => (keys[e.code] = false));

const overlay = document.getElementById("lock-overlay");
const winOverlay = document.getElementById("win-overlay");
document.getElementById("start").addEventListener("click", start);
document.getElementById("replay").addEventListener("click", () => location.reload());
renderer.domElement.addEventListener("click", () => {
  if (dialogue.open) return advanceDialogue();
  if (!document.pointerLockElement && !st.won && !st.czOpen) lock();
});
function start() {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    bgm = createBGM(actx);
    bgm.start();
  }
  lock();
}
function lock() { renderer.domElement.requestPointerLock(); }
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === renderer.domElement;
  overlay.classList.toggle("hidden", locked || st.won);
});
document.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  st.camYaw -= e.movementX * 0.0026;
  st.camPitch = clamp(st.camPitch + e.movementY * 0.0026, -0.1, 1.15);
});
addEventListener("wheel", (e) => (st.camDist = clamp(st.camDist + e.deltaY * 0.01, 4.5, 18)));

// ---------- 换装面板 ----------
const czEl = document.getElementById("customize");
document.getElementById("czRandom").addEventListener("click", () => { if (!customizer) return; customizer.randomize(); customizer.render(document.getElementById("czRows")); sfx.ui(); });
document.getElementById("czClose").addEventListener("click", () => toggleCustomize());
function toggleCustomize() {
  if (!customizer) return; // 骨骼模型不支持换装
  st.czOpen = !st.czOpen;
  czEl.classList.toggle("hidden", !st.czOpen);
  sfx.ui();
  if (st.czOpen) document.exitPointerLock();
  else if (!st.won) lock();
}

// ---------- 交互 / 对话 ----------
const dialogue = { open: false, lines: [], idx: 0, npc: null, endWin: false };
const promptEl = document.getElementById("prompt");
const dEl = document.getElementById("dialogue");
let nearNPC = null;

function interact() {
  if (dialogue.open) return advanceDialogue();
  if (st.czOpen) return;
  if (!nearNPC) return;
  const n = nearNPC, d = n.data;
  let lines;
  if (st.carrying && st.carrying.to === d.name) {
    // 送达
    lines = [d.thank || "谢谢你，信我收到了。"];
    st.carrying = null;
    st.done++;
    sfx.deliver();
    clearTargets();
    updateCarryUI();
    document.getElementById("doneCount").textContent = st.done;
    if (st.done >= totalLetters) dialogue.endWin = true;
    else toast("✉ 信件已送达！");
  } else if (!st.carrying && n.hasLetter) {
    // 接信
    lines = [d.give];
    st.carrying = { to: d.letterTo, from: d.name };
    n.hasLetter = false;
    sfx.pickup();
    setTargets(d.letterTo);
    updateCarryUI();
    toast("📨 接下一封信，送给 " + d.letterTo);
  } else {
    lines = [d.idle || "……"];
  }
  startDialogue(n, lines);
}
function setTargets(name) { for (const n of npcs) n._isTarget = n.data.name === name; }
function clearTargets() { for (const n of npcs) n._isTarget = false; }

function startDialogue(npc, lines) {
  dialogue.open = true; dialogue.lines = lines; dialogue.idx = 0; dialogue.npc = npc;
  document.getElementById("dName").textContent = npc.data.name;
  showLine();
  dEl.classList.remove("hidden");
  promptEl.classList.add("hidden");
  document.exitPointerLock();
}
function showLine() { document.getElementById("dText").textContent = dialogue.lines[dialogue.idx]; }
function advanceDialogue() {
  dialogue.idx++;
  if (dialogue.idx >= dialogue.lines.length) {
    dEl.classList.add("hidden");
    dialogue.open = false;
    if (dialogue.endWin) return win();
    if (!st.won && !st.czOpen) lock();
  } else { showLine(); sfx.ui(); }
}

function updateCarryUI() {
  const el = document.getElementById("carry");
  if (st.carrying) {
    el.classList.remove("hidden");
    document.getElementById("carryTo").textContent = st.carrying.to;
    document.getElementById("questTip").textContent = "把信送到发蓝光的居民那里";
  } else {
    el.classList.add("hidden");
    document.getElementById("questTip").textContent = "找到头顶发光的居民，接下信件";
  }
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg; el.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
}

function win() {
  st.won = true;
  document.exitPointerLock();
  document.getElementById("winText").textContent =
    "最后一封信送到了。小小星球上，每一扇窗都亮起了灯——那是收到消息的人，在回信。";
  winOverlay.classList.remove("hidden");
}

// ---------- 球面装饰碰撞 ----------
const _tmp = new THREE.Vector3();
function resolveDeco(dir) {
  for (const c of deco) {
    const d = clamp(dir.dot(c.dir), -1, 1);
    const dist = R * Math.acos(d);
    const minD = c.radius + PR;
    if (dist < minD) {
      _tmp.copy(dir).addScaledVector(c.dir, -d); // dir ⊥ c.dir 分量
      if (_tmp.lengthSq() < 1e-6) continue;
      _tmp.normalize();
      const ang = minD / R;
      dir.copy(c.dir).multiplyScalar(Math.cos(ang)).addScaledVector(_tmp, Math.sin(ang)).normalize();
    }
  }
  return dir;
}

// ---------- 循环 ----------
const clock = new THREE.Clock();
let fpsT = 0, fpsC = 0;
const up = new THREE.Vector3(), east = new THREE.Vector3(), north = new THREE.Vector3();
const hForward = new THREE.Vector3(), mRight = new THREE.Vector3(), moveDir = new THREE.Vector3();
const worldY = new THREE.Vector3(0, 1, 0), worldX = new THREE.Vector3(1, 0, 0);
const tgt = new THREE.Vector3(), camPos = new THREE.Vector3();
let stepT = 0;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const active = document.pointerLockElement === renderer.domElement && !st.won && !st.czOpen;

  // 当前球面标架
  up.copy(player.position).normalize();
  const ref = Math.abs(up.y) < 0.99 ? worldY : worldX;
  east.crossVectors(ref, up).normalize();
  north.crossVectors(up, east).normalize();
  hForward.copy(east).multiplyScalar(Math.sin(st.camYaw)).addScaledVector(north, Math.cos(st.camYaw));
  mRight.copy(east).multiplyScalar(Math.cos(st.camYaw)).addScaledVector(north, -Math.sin(st.camYaw));

  // 输入
  let ix = 0, iz = 0;
  if (active) {
    if (keys.KeyW) iz -= 1;
    if (keys.KeyS) iz += 1;
    if (keys.KeyA) ix -= 1;
    if (keys.KeyD) ix += 1;
  }
  const moving = ix || iz;
  const running = keys.ShiftLeft || keys.ShiftRight;
  const maxSpeed = running ? 11 : 5.5;

  if (moving) {
    moveDir.copy(hForward).multiplyScalar(-iz).addScaledVector(mRight, ix).normalize();
    // 沿球面推进
    const step = maxSpeed * dt;
    player.position.addScaledVector(moveDir, step);
    st.faceDir.copy(moveDir);
    st.speed = maxSpeed;
    st.phase += dt * (running ? 17 : 10);
    // 脚步声
    stepT += dt;
    const stepGap = running ? 0.26 : 0.4;
    if (st.onGround && stepT > stepGap) { stepT = 0; blip(180 + Math.random() * 40, 0.05, "triangle", 0.05); }
  } else st.speed = 0;

  // 投影回球面方向 + 装饰碰撞
  let dir = player.position.clone().normalize();
  resolveDeco(dir);

  // 跳跃 + 重力（沿径向）
  if (keys.Space && st.onGround && active) { st.vy = JUMP; st.onGround = false; sfx.jump(); }
  st.vy -= G * dt;
  st.alt += st.vy * dt;
  const ground = groundRadius(dir);
  if (st.alt <= ground) { st.alt = ground; st.vy = 0; st.onGround = true; }
  player.position.copy(dir).multiplyScalar(st.alt);

  // 朝向：站在球面 + 面向移动方向
  orientToSurface(player, dir, st.faceDir);

  // 动画：骨骼模型走 AnimationMixer，程序化模型摆肢体
  if (avatar.skinned) {
    if (!st.onGround) avatar.setAnim("jump", 1);
    else if (moving) avatar.setAnim(running ? "run" : "walk", running ? 1.3 : 1);
    else avatar.setAnim("idle", 1);
    avatar.update(dt);
  } else if (parts) {
    const swing = moving ? Math.sin(st.phase) * 0.6 : Math.sin(t * 2) * 0.05;
    parts.legL.rotation.x = swing; parts.legR.rotation.x = -swing;
    parts.armL.rotation.x = -swing * 0.7; parts.armR.rotation.x = swing * 0.7;
    parts.torso.position.y = 1.05 + (moving ? Math.abs(Math.sin(st.phase)) * 0.05 : 0);
  }

  // NPC
  updateNPCs(npcs, t, player);

  // 邻近 NPC
  nearNPC = null;
  let best = 2.6 * 2.6;
  for (const n of npcs) {
    const d2 = n.group.position.distanceToSquared(player.position);
    if (d2 < best) { best = d2; nearNPC = n; }
  }
  if (nearNPC && !dialogue.open && active) {
    promptEl.classList.remove("hidden");
    let verb = "交谈";
    if (st.carrying && st.carrying.to === nearNPC.data.name) verb = "送信给 " + nearNPC.data.name;
    else if (!st.carrying && nearNPC.hasLetter) verb = "接信 · " + nearNPC.data.name;
    else verb = "与 " + nearNPC.data.name + " 交谈";
    document.getElementById("promptText").textContent = verb;
  } else if (!dialogue.open) promptEl.classList.add("hidden");

  // 相机（球面第三人称）
  up.copy(dir);
  tgt.copy(player.position).addScaledVector(up, 1.7);
  const cp = st.camPitch;
  camPos.copy(tgt)
    .addScaledVector(hForward, -Math.cos(cp) * st.camDist)
    .addScaledVector(up, Math.sin(cp) * st.camDist + 0.6);
  camera.position.lerp(camPos, 0.18);
  camera.up.copy(up);
  camera.lookAt(tgt);

  // 昼夜循环 + BGM 随夜变化
  const dn = dayNight.update(dt);
  if (bgm) bgm.setNight(dn.night);

  drawMinimap();
  document.getElementById("speed").textContent = st.speed.toFixed(1);
  fpsC++; fpsT += dt;
  if (fpsT >= 0.5) {
    document.getElementById("fps").textContent = Math.round(fpsC / fpsT);
    document.getElementById("phase").textContent = dayNight.phaseLabel();
    fpsC = 0; fpsT = 0;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

// ---------- 小地图（球面正交投影：以玩家为中心） ----------
const mm = document.getElementById("mm");
const mctx = mm.getContext("2d");
const _pd = new THREE.Vector3(), _e = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3();
function drawMinimap() {
  const S = 170;
  mctx.fillStyle = "#0d1226"; mctx.fillRect(0, 0, S, S);
  mctx.strokeStyle = "rgba(159,184,255,0.2)"; mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 4, 0, 7); mctx.stroke();

  _pd.copy(player.position).normalize();
  const ref = Math.abs(_pd.y) < 0.99 ? worldY : worldX;
  _e.crossVectors(ref, _pd).normalize();
  _n.crossVectors(_pd, _e).normalize();
  const scale = (S / 2 - 8) / (Math.PI / 2); // 半球映射

  function plot(v, color, r) {
    _o.copy(v).normalize();
    const d = clamp(_o.dot(_pd), -1, 1);
    if (d < 0) return; // 背面不画
    const ang = Math.acos(d);
    const ex = _o.dot(_e), ny = _o.dot(_n);
    const len = Math.hypot(ex, ny) || 1;
    const px = S / 2 + (ex / len) * ang * scale;
    const py = S / 2 - (ny / len) * ang * scale;
    mctx.fillStyle = color; mctx.beginPath(); mctx.arc(px, py, r, 0, 7); mctx.fill();
  }
  for (const n of npcs) plot(n.group.position, n._isTarget ? "#6fd0ff" : (n.hasLetter ? "#ffd45a" : "#7f8ab5"), 3);
  // 玩家中心
  mctx.fillStyle = "#fff"; mctx.beginPath(); mctx.arc(S / 2, S / 2, 3.5, 0, 7); mctx.fill();
}

// ---------- 工具 ----------
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// 初始目标高亮：让第一位有信的 NPC 光标亮起（已由 hasLetter 处理）
updateCarryUI();
