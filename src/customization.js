// 换装系统：发色 / 上衣 / 斗篷 / 鞋 / 帽子 / 围巾 / 眼镜
const OPTIONS = {
  hair: [0xeaf0ff, 0x3a2f22, 0xc94f4f, 0xf0c060, 0x8a5fd6, 0x60c0d0, 0xff8fb0],
  top: [0x36407a, 0x7d3b52, 0x3b7d52, 0x7d6b3b, 0x5a3b7d, 0x2a2a2a, 0x1f5f7a],
  cloak: [0x5566cc, 0xcc6688, 0x66cc99, 0xccaa55, 0x9966cc, 0xdddddd, 0xff7a4a],
  shoe: [0x2a3050, 0x5a3b2a, 0xdddddd, 0xcc4a4a, 0x2f6d4a],
  scarf: [false, 0xcc5a5a, 0x5a8fcc, 0xf0c060, 0x66cc99],
  hat: [false, true],
  glasses: [false, true],
};
const LABELS = { hair: "发色", top: "上衣", cloak: "斗篷", shoe: "鞋子", scarf: "围巾", hat: "帽子", glasses: "眼镜" };

export function createCustomizer(custom) {
  const idx = { hair: 0, top: 0, cloak: 0, shoe: 0, scarf: 0, hat: 0, glasses: 0 };

  function apply() {
    custom.hairMat.color.setHex(OPTIONS.hair[idx.hair]);
    custom.topMat.color.setHex(OPTIONS.top[idx.top]);
    const cloakColor = OPTIONS.cloak[idx.cloak];
    custom.cloakMat.color.setHex(cloakColor);
    custom.shoeMat.color.setHex(OPTIONS.shoe[idx.shoe]);
    custom.hat.visible = OPTIONS.hat[idx.hat];
    custom.hat.traverse((m) => m.material && m.material.color.setHex(cloakColor));
    const sc = OPTIONS.scarf[idx.scarf];
    custom.scarf.visible = sc !== false;
    if (sc !== false) custom.scarfMat.color.setHex(sc);
    custom.glasses.visible = OPTIONS.glasses[idx.glasses];
  }

  function cycle(key, dir = 1) {
    const n = OPTIONS[key].length;
    idx[key] = (idx[key] + dir + n) % n;
    apply();
  }

  function randomize() {
    for (const k of Object.keys(idx)) idx[k] = Math.floor(Math.random() * OPTIONS[k].length);
    apply();
  }

  function render(el) {
    el.innerHTML = "";
    for (const key of Object.keys(LABELS)) {
      const row = document.createElement("div");
      row.className = "cz-row";
      row.innerHTML = `<span class="cz-label">${LABELS[key]}</span>
        <button data-k="${key}" data-d="-1">‹</button>
        <span class="cz-val" id="cz-${key}"></span>
        <button data-k="${key}" data-d="1">›</button>`;
      el.appendChild(row);
    }
    el.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => { cycle(b.dataset.k, +b.dataset.d); updateVals(el); })
    );
    updateVals(el);
  }

  function updateVals(el) {
    for (const key of ["hair", "top", "cloak", "shoe"]) {
      const hex = "#" + OPTIONS[key][idx[key]].toString(16).padStart(6, "0");
      const s = el.querySelector("#cz-" + key);
      s.style.background = hex; s.textContent = "";
    }
    // 围巾：色块或“无”
    const sv = el.querySelector("#cz-scarf");
    const sc = OPTIONS.scarf[idx.scarf];
    if (sc === false) { sv.style.background = "transparent"; sv.textContent = "无"; }
    else { sv.style.background = "#" + sc.toString(16).padStart(6, "0"); sv.textContent = ""; }
    for (const key of ["hat", "glasses"]) {
      const v = el.querySelector("#cz-" + key);
      v.style.background = "transparent";
      v.textContent = OPTIONS[key][idx[key]] ? "有" : "无";
    }
  }

  apply();
  return { apply, cycle, randomize, render };
}
