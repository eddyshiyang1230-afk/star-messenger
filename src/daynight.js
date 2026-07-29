import * as THREE from "three";

// 昼夜循环：驱动太阳颜色/强度、天空色、环境光 + 月亮
// cycle: 一整天秒数
export function createDayNight(scene, sun, hemi, { cycle = 120 } = {}) {
  // 关键时刻色板 [夜, 黎明, 正午, 黄昏, 夜]
  const sky = [0x070a1a, 0x2a2440, 0x3a6ea8, 0x6a3a5a, 0x070a1a].map((c) => new THREE.Color(c));
  const sunCol = [0x24304f, 0xff9e6a, 0xfff2d8, 0xff7a4a, 0x24304f].map((c) => new THREE.Color(c));
  const sunInt = [0.05, 0.7, 1.35, 0.7, 0.05];
  const hemiInt = [0.25, 0.45, 0.7, 0.45, 0.25];

  // 月亮
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(6, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xdfe6ff })
  );
  scene.add(moon);
  const moonLight = new THREE.DirectionalLight(0x9fb4ff, 0.0);
  scene.add(moonLight);

  const _skyA = new THREE.Color(), _skyB = new THREE.Color();
  const _sA = new THREE.Color(), _sB = new THREE.Color();

  let time = 0.3; // 从白天开始 (0~1)

  function lerpArr(arr, seg, f, out) {
    return out.copy(arr[seg]).lerp(arr[seg + 1], f);
  }
  function lerpNum(arr, seg, f) {
    return arr[seg] * (1 - f) + arr[seg + 1] * f;
  }

  function update(dt) {
    time = (time + dt / cycle) % 1;
    const p = time * 4;           // 0~4
    const seg = Math.floor(p);    // 0..3
    const f = p - seg;

    scene.background.copy(lerpArr(sky, seg, f, _skyA));
    if (scene.fog) scene.fog.color.copy(scene.background);
    sun.color.copy(lerpArr(sunCol, seg, f, _sA));
    sun.intensity = lerpNum(sunInt, seg, f);
    hemi.intensity = lerpNum(hemiInt, seg, f);

    // 太阳绕星球公转（角度随 time）
    const ang = time * Math.PI * 2 - Math.PI / 2;
    const dist = 160;
    sun.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, 40);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();

    // 月亮在太阳对侧
    moon.position.set(-Math.cos(ang) * dist * 1.1, -Math.sin(ang) * dist * 1.1, -30);
    moonLight.position.copy(moon.position);
    moonLight.target.position.set(0, 0, 0);
    moonLight.target.updateMatrixWorld();
    const night = THREE.MathUtils.clamp(1 - sun.intensity / 1.35, 0, 1);
    moonLight.intensity = night * 0.35;
    moon.visible = moon.position.z > -80 || night > 0.4;

    return { time, night };
  }

  function phaseLabel() {
    if (time < 0.2 || time > 0.9) return "夜晚";
    if (time < 0.32) return "黎明";
    if (time < 0.7) return "白昼";
    return "黄昏";
  }

  return { update, phaseLabel, get time() { return time; } };
}

// ---------- 程序化 BGM（WebAudio，无外部音频资源） ----------
export function createBGM(actx) {
  if (!actx) return { start() {}, setNight() {} };
  const master = actx.createGain();
  master.gain.value = 0.0;
  master.connect(actx.destination);

  // 柔和 pad：两个失谐正弦 + 缓慢琶音
  const pad = actx.createGain(); pad.gain.value = 0.06; pad.connect(master);
  const o1 = actx.createOscillator(), o2 = actx.createOscillator();
  o1.type = "sine"; o2.type = "sine";
  o1.frequency.value = 220; o2.frequency.value = 220 * 1.005;
  const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
  o1.connect(lp); o2.connect(lp); lp.connect(pad);

  // 琶音音符（五声音阶）
  const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
  let started = false;
  function arpTick() {
    if (!started) return;
    const now = actx.currentTime;
    const n = scale[Math.floor(Math.random() * scale.length)] * (Math.random() > 0.7 ? 2 : 1);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = "triangle"; o.frequency.value = n;
    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    o.connect(g).connect(master);
    o.start(now); o.stop(now + 1.3);
    setTimeout(arpTick, 900 + Math.random() * 800);
  }

  function start() {
    if (started) return;
    started = true;
    o1.start(); o2.start();
    master.gain.linearRampToValueAtTime(0.5, actx.currentTime + 3);
    arpTick();
  }
  // 夜晚更暗更慢
  function setNight(night) {
    lp.frequency.setTargetAtTime(500 + (1 - night) * 700, actx.currentTime, 1);
    master.gain.setTargetAtTime(0.5 - night * 0.2, actx.currentTime, 1);
  }
  return { start, setNight };
}
