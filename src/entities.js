import * as THREE from "three";
import { surfacePoint, orientToSurface } from "./world.js";

// 20+ NPC，分布球面各处；多条送信链（letterTo 指向收件人）
// 呼应 5162 角色群：科学家/厨师/潜水员/机械工/狐狸/猫头鹰/外星人/Boss…
const NPC_DATA = [
  // —— 主线三连送信 ——
  { name: "邮局奶奶", color: 0xb0607a, hair: 0xdddddd, dir: [0, 0.15, 1],
    give: "谢谢你来帮忙，孩子。把这封信送给山顶的守望者吧。", letterTo: "守望者",
    idle: "信，是把心意折进纸里，再交到远方。" },
  { name: "守望者", color: 0x4a6c8f, hair: 0x22332a, dir: [0.2, 0.92, 0.1],
    give: "替我给海边的渔夫捎句话：灯塔的灯，我修好了。", letterTo: "渔夫",
    thank: "山顶的风里…终于有了回信。谢谢你。", idle: "站得高，看得远。" },
  { name: "渔夫", color: 0x3f8f7a, hair: 0x2a2a2a, dir: [-0.85, -0.2, 0.4],
    give: "把这颗贝壳信物交给花店的小妹，她会懂的。", letterTo: "花店少女",
    thank: "灯塔亮了？哈哈，今晚出海不怕啦！", idle: "潮水带来一切，也带走一切。" },
  { name: "花店少女", color: 0xc85a8a, hair: 0x5a2f3a, dir: [0.7, 0.1, -0.6],
    thank: "这颗贝壳…是他还记得那年夏天。谢谢你送到。", idle: "要不要来朵星花？" },

  // —— 支线 A：科研线 ——
  { name: "女科学家", color: 0x6c8fd6, hair: 0xeaeaea, dir: [-0.3, 0.5, -0.8],
    give: "样本数据要交给机械师校准，麻烦你跑一趟。", letterTo: "机械师",
    thank: "太好了，实验有救了！", idle: "星球的核心，还有太多谜。" },
  { name: "机械师", color: 0x8a7b4a, hair: 0x3a2f22, dir: [-0.3, -0.7, -0.5],
    give: "校准完了，把这张图纸带回给男科学家。", letterTo: "男科学家",
    thank: "数据我收到，这就上机床。", idle: "齿轮转起来，世界就活了。" },
  { name: "男科学家", color: 0x5a6cae, hair: 0x2a2a3a, dir: [0.4, 0.6, 0.5],
    thank: "图纸没问题，可以造星桥了！", idle: "再给我三天，我能算出返航轨道。" },

  // —— 支线 B：奇幻生物线 ——
  { name: "小狐狸", color: 0xd6864a, hair: 0xf0c060, dir: [0.9, -0.1, 0.3],
    give: "吱——（它把一片会发光的叶子塞给你，指向猫头鹰）", letterTo: "猫头鹰",
    thank: "吱吱！（开心地转圈）", idle: "（歪着头看你，尾巴一摇一摇）" },
  { name: "猫头鹰", color: 0x7a6a8a, hair: 0x3a3040, dir: [-0.5, 0.7, 0.5],
    give: "咕——这片叶子该还给森林尽头的树精。", letterTo: "树精",
    thank: "咕咕。（缓缓眨眼，表示谢意）", idle: "夜里，我看得比谁都清楚。" },
  { name: "树精", color: 0x4a7d4a, hair: 0x2f5d2f, dir: [-0.9, 0.2, -0.3],
    thank: "……叶子回来了。森林记得你。", idle: "根扎得越深，越听得见星球的心跳。" },

  // —— 支线 C：外星来客线 ——
  { name: "外星人", color: 0x66cc99, hair: 0x2f6d4a, dir: [0.1, -0.9, 0.2],
    give: "★☆✧（它把一枚星形芯片交给你，示意给 Boss）", letterTo: "星球守卫",
    thank: "✧✧（发出满意的嗡鸣）", idle: "✦…✦…（似乎在等待飞船）" },
  { name: "星球守卫", color: 0x8a4a4a, hair: 0x2a1a1a, dir: [0.5, -0.5, -0.7],
    thank: "芯片归位，防护罩重新亮起。星球安全了。", idle: "我守着这颗星球，很久，很久了。" },

  // —— 氛围 NPC（无任务，丰富世界）——
  { name: "厨师", color: 0xd6b04a, hair: 0x3a2f22, dir: [0.6, 0.4, 0.6], idle: "热汤刚好，跑累了来一碗？" },
  { name: "潜水员", color: 0x4aa0c8, hair: 0x1a2a3a, dir: [-0.6, -0.6, 0.5], idle: "海底也有星光，你信吗？" },
  { name: "音乐家", color: 0x9a5ac8, hair: 0x2a1a3a, dir: [0.3, 0.2, -0.95], idle: "♪ 这首曲子，写给赶路的人。" },
  { name: "老奶奶", color: 0xa0889a, hair: 0xf0f0f0, dir: [-0.2, -0.4, 0.9], idle: "慢些跑，星球不会跑掉。" },
  { name: "登山客", color: 0x6a8a5a, hair: 0x3a2f22, dir: [0.15, 0.85, -0.5], idle: "山顶的风景，值得每一步。" },
  { name: "小小旅人", color: 0x6a5acd, hair: 0xf0c060, dir: [-0.7, 0.3, -0.65], idle: "你也是信使吗？这星球好大呀！" },
  { name: "工人阿强", color: 0x8a6a4a, hair: 0x2a2a2a, dir: [0.8, 0.3, -0.2], idle: "星桥的地基，我们打得结实。" },
  { name: "画师", color: 0xc86a9a, hair: 0x3a2a3a, dir: [-0.4, -0.85, -0.3], idle: "我想把整颗星球，画进一张纸里。" },
  { name: "侦察兵", color: 0x5a7a6a, hair: 0x2a3a2a, dir: [0.45, -0.2, 0.87], idle: "前方三百步有片花海，去看看？" },
];

export function createNPCs(scene) {
  const npcs = [];
  for (const d of NPC_DATA) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.34, 0.8, 6, 12),
      new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.85 })
    );
    body.position.y = 1.05; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xf2d5c0, roughness: 0.8 })
    );
    head.position.y = 1.78; g.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: d.hair, roughness: 0.7 })
    );
    hair.position.y = 1.82; g.add(hair);

    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0xffd45a, emissive: 0xffb020, emissiveIntensity: 1.4 })
    );
    marker.position.y = 2.5; g.add(marker);

    const up = new THREE.Vector3(d.dir[0], d.dir[1], d.dir[2]).normalize();
    g.position.copy(surfacePoint(up));
    orientToSurface(g, up, new THREE.Vector3(1, 0, 0));

    npcs.push({ group: g, marker, data: d, up, hasLetter: !!d.letterTo, delivered: false, _isTarget: false, _talk: 0 });
    scene.add(g);
  }
  return npcs;
}

export function updateNPCs(npcs, t, player) {
  for (const n of npcs) {
    const show = n.hasLetter || n._isTarget;
    n.marker.visible = show;
    n.marker.position.y = 2.5 + Math.sin(t * 2.5 + n.group.position.x) * 0.14;
    n.marker.rotation.y = t * 1.5;
    n.marker.material.color.setHex(n._isTarget ? 0x6fd0ff : 0xffd45a);
    n.marker.material.emissive.setHex(n._isTarget ? 0x3080ff : 0xffb020);
    // 简单“看向玩家”摆动（对话感）
    if (player) {
      const d2 = n.group.position.distanceToSquared(player.position);
      n._talk = d2 < 9 ? Math.min(1, n._talk + 0.05) : Math.max(0, n._talk - 0.05);
      n.group.children[0].position.y = 1.05 + Math.sin(t * 3 + n.group.position.z) * 0.02 * (1 + n._talk);
    }
  }
}
