(() => {
  // 1. Two-state dark/light theme toggle following Modern Web Guidance
  const meta = document.querySelector('meta[name="color-scheme"]');
  const toggleBtn = document.getElementById("theme-toggle");

  function getSystemScheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function getStoredScheme() {
    try {
      const val = localStorage.getItem("color-scheme");
      return val === "light" || val === "dark" ? val : null;
    } catch {
      return null;
    }
  }

  function applyScheme(value) {
    if (meta) meta.setAttribute("content", value ?? "light dark");
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const system = getSystemScheme();
      const current = getStoredScheme() ?? system;
      const target = current === "dark" ? "light" : "dark";
      try {
        if (target === system) {
          localStorage.removeItem("color-scheme");
          applyScheme(null);
        } else {
          localStorage.setItem("color-scheme", target);
          applyScheme(target);
        }
      } catch {
        applyScheme(target === system ? null : target);
      }
    });
  }

  window.addEventListener("storage", (ev) => {
    if (ev.key === "color-scheme") {
      applyScheme(ev.newValue === "light" || ev.newValue === "dark" ? ev.newValue : null);
    }
  });

  // 2. Accessible Quickstart Tabs with keyboard navigation & beforematch sync
  const tabContainer = document.getElementById("quickstart-tabs");
  if (tabContainer) {
    const tabs = Array.from(tabContainer.querySelectorAll('[role="tab"]'));
    const panels = Array.from(tabContainer.querySelectorAll('[role="tabpanel"]'));

    function selectTab(targetTab, focus = false) {
      tabs.forEach((tab, idx) => {
        const active = tab === targetTab;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = panels[idx];
        if (panel) {
          if (active) {
            panel.removeAttribute("hidden");
            panel.tabIndex = 0;
          } else {
            panel.setAttribute("hidden", "until-found");
            panel.removeAttribute("tabindex");
          }
        }
      });
      if (focus) targetTab.focus();
      targetTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => selectTab(tab));
      tab.addEventListener("keydown", (ev) => {
        let next = null;
        if (ev.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (ev.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
        else if (ev.key === "Home") next = 0;
        else if (ev.key === "End") next = tabs.length - 1;
        if (next !== null) {
          ev.preventDefault();
          selectTab(tabs[next], true);
        }
      });
    });

    panels.forEach((panel, idx) => {
      panel.addEventListener("beforematch", () => {
        if (tabs[idx]) selectTab(tabs[idx]);
      });
    });
  }

  // 3. Copy-to-clipboard buttons
  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = prev;
      }, 1500);
    } catch {
      // Ignore clipboard restrictions
    }
  }

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.querySelector(btn.getAttribute("data-copy"));
      if (target) void copyText(target.textContent ?? "", btn);
    });
  });

  // 4. One-click AI Prompt & llms.txt copy buttons
  const copyPromptBtn = document.getElementById("btn-copy-ai-prompt");
  const copyLlmsBtn = document.getElementById("btn-copy-llms");

  async function fetchLlmsText() {
    try {
      const res = await fetch("./llms.txt");
      if (res.ok) return await res.text();
    } catch {
      // Fallback if opened locally via file://
    }
    return "Use sploop.io-api v3.0.0 (https://watispro1.github.io/sploop.io-api/llms-full.txt). Always initialize with createSploopAPI().start() and prefer api.presets.* or api.createMod(...).";
  }

  if (copyLlmsBtn) {
    copyLlmsBtn.addEventListener("click", async () => {
      const text = await fetchLlmsText();
      await copyText(text, copyLlmsBtn);
    });
  }

  if (copyPromptBtn) {
    copyPromptBtn.addEventListener("click", async () => {
      const llms = await fetchLlmsText();
      const prompt = `You are building a Sploop.io browser mod using sploop.io-api v3.0.0.
Follow this exact API reference and do not invent methods outside it:

${llms}

Task: Write a complete Tampermonkey userscript (.user.js) using @require https://cdn.jsdelivr.net/npm/sploop.io-api@3.0.0/dist/sploop-api.global.js that:
- [DESCRIBE YOUR MOD FEATURES HERE]`;
      await copyText(prompt, copyPromptBtn);
    });
  }

  // 5. Built-in Sploop.io Game Data Explorer (Real Sploop.io Wire IDs)
  const CATALOG = [
    { id: 0, name: "Tool Hammer", type: "weapon", details: "DMG 25 · Range 65 · Primary Slot" },
    { id: 1, name: "Stone Sword", type: "weapon", details: "DMG 35 · Range 95 · Primary Slot" },
    { id: 2, name: "Stone Spear", type: "weapon", details: "DMG 44 · Range 135 · Primary Slot" },
    { id: 3, name: "Stone Axe", type: "weapon", details: "DMG 30 · Range 80 · Primary Slot" },
    { id: 13, name: "Stick", type: "weapon", details: "DMG 10 · Range 70 · Primary Slot" },
    { id: 17, name: "Katana", type: "weapon", details: "DMG 40 · Range 115 · Speed 280ms" },
    { id: 28, name: "Naginata", type: "weapon", details: "DMG 46 · Range 140 · Speed 390ms" },
    { id: 30, name: "Great Axe", type: "weapon", details: "DMG 35 · Range 85 · Speed 340ms" },
    { id: 31, name: "Bat", type: "weapon", details: "DMG 32 · Range 90 · Speed 310ms" },
    { id: 57, name: "Scythe", type: "weapon", details: "DMG 48 · Range 120 · Speed 360ms" },
    { id: 4, name: "Musket", type: "weapon", details: "DMG 50 · Range 600 · Cost: 10 stone" },
    { id: 11, name: "Shield", type: "weapon", details: "Secondary utility · Blocks damage" },
    { id: 15, name: "Hammer", type: "weapon", details: "DMG 25 · Secondary structure breaker" },
    { id: 26, name: "Bow", type: "weapon", details: "DMG 25 · Range 450 · Cost: 4 wood" },
    { id: 27, name: "Crossbow", type: "weapon", details: "DMG 35 · Range 520 · Cost: 5 wood" },
    { id: 50, name: "Pearl", type: "weapon", details: "Range 500 · Teleport secondary" },
    { id: 10, name: "Apple", type: "food", details: "Heals 20 HP · Slot 2 · Cost: 10 food" },
    { id: 12, name: "Cookie", type: "food", details: "Heals 40 HP · Slot 2 · Cost: 15 food" },
    { id: 5, name: "Wood Wall", type: "building", details: "Slot 3 · Cost: 10 wood" },
    { id: 7, name: "Castle Wall", type: "building", details: "Slot 3 · Cost: 25 stone" },
    { id: 18, name: "Spike", type: "building", details: "DMG 20 · Slot 4 · Cost: 20 wood, 5 stone" },
    { id: 20, name: "Hard Spike", type: "building", details: "DMG 35 · Slot 4 · Cost: 30 wood, 10 stone" },
    { id: 14, name: "Windmill", type: "building", details: "Slot 5 · Cost: 50 wood, 10 stone" },
    { id: 19, name: "Power Mill", type: "building", details: "Slot 5 · Cost: 100 wood, 20 stone" },
    { id: 9, name: "Trap", type: "building", details: "Slot 7 · Cost: 30 wood, 30 stone" },
    { id: 6, name: "Boost Pad", type: "building", details: "Slot 7 · Cost: 5 wood, 20 stone" },
    { id: 8, name: "Platform", type: "building", details: "Slot 8 · Cost: 20 wood" },
    { id: 16, name: "Cosy Bed", type: "building", details: "Slot 9 · Cost: 50 wood, 50 stone" },
    { id: 22, name: "Turret", type: "building", details: "DMG 25 · Slot 10 · Cost: 200 wood, 150 stone" },
    { id: 48, name: "Roof", type: "building", details: "Slot 8 · Cost: 30 wood, 15 stone" },
    { id: 1, name: "Bush Hat", type: "hat", details: "1,000 gold · camouflage" },
    { id: 2, name: "Berserker", type: "hat", details: "5,000 gold · damage_boost" },
    { id: 3, name: "Jungle Gear", type: "hat", details: "3,000 gold · water_speed, regen" },
    { id: 4, name: "Crystal Gear", type: "hat", details: "8,000 gold · armor, damage_reduction" },
    { id: 5, name: "Spike Gear", type: "hat", details: "4,000 gold · reflect_damage" },
    { id: 6, name: "Immunity Gear", type: "hat", details: "6,000 gold · poison_immune, trap_resist" },
    { id: 7, name: "Boost Hat", type: "hat", details: "4,500 gold · move_speed" },
    { id: 8, name: "Apple Hat", type: "hat", details: "2,000 gold · passive_heal" },
    { id: 9, name: "Scuba Gear", type: "hat", details: "3,500 gold · river_speed" },
    { id: 10, name: "Hood", type: "hat", details: "6,500 gold · stealth, speed" },
    { id: 11, name: "Demolist", type: "hat", details: "7,000 gold · building_damage" },
    { id: 12, name: "Pumpkin Hat", type: "hat", details: "5,000 gold · seasonal" },
  ];

  let activeCat = "all";
  let searchQuery = "";
  const tbody = document.getElementById("catalog-body");
  const searchInput = document.getElementById("catalog-search");
  const filterBtns = Array.from(document.querySelectorAll(".filter-btn"));

  function renderCatalog() {
    if (!tbody) return;
    const q = searchQuery.trim().toLowerCase();
    const filtered = CATALOG.filter((item) => {
      if (activeCat !== "all" && item.type !== activeCat) return false;
      if (q && !item.name.toLowerCase().includes(q) && !String(item.id).includes(q) && !item.details.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    tbody.textContent = "";
    for (const item of filtered) {
      const tr = document.createElement("tr");
      const tdId = document.createElement("td");
      tdId.className = "mono";
      tdId.textContent = String(item.id);
      const tdName = document.createElement("td");
      tdName.textContent = item.name;
      const tdType = document.createElement("td");
      tdType.className = "mono";
      tdType.textContent = item.type;
      const tdDetails = document.createElement("td");
      tdDetails.textContent = item.details;
      tr.append(tdId, tdName, tdType, tdDetails);
      tbody.appendChild(tr);
    }
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCat = btn.getAttribute("data-cat") ?? "all";
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      renderCatalog();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      renderCatalog();
    });
  }
  renderCatalog();

  // 6. Full Userscript & npm Mod Generator
  const mbFormat = document.getElementById("mb-format");
  const mbName = document.getElementById("mb-name");
  const mbCombo = document.getElementById("mb-combo");
  const mbItem = document.getElementById("mb-item");
  const mbWeapon = document.getElementById("mb-weapon");
  const mbDelay = document.getElementById("mb-delay");
  const mbDelayVal = document.getElementById("mb-delay-val");
  const mbHud = document.getElementById("mb-hud");
  const mbHats = document.getElementById("mb-hats");
  const mbHeal = document.getElementById("mb-heal");
  const mbTheme = document.getElementById("mb-theme");
  const mbFilename = document.getElementById("mb-filename");
  const mbOutput = document.getElementById("mb-output");
  const mbDownload = document.getElementById("mb-download");

  function buildGeneratedCode() {
    const format = mbFormat?.value || "userscript";
    const name = (mbName?.value || "My Sploop Mod").replace(/["\\]/g, "");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-sploop-mod";
    const combo = (mbCombo?.value || "KeyV").replace(/["\\]/g, "");
    const item = mbItem?.value || "Spike";
    const weapon = mbWeapon?.value || "Katana";
    const delay = Number(mbDelay?.value || 45);
    if (mbDelayVal) mbDelayVal.textContent = String(delay);

    const lines = [];
    if (mbHud?.checked) {
      lines.push(`  api.presets.legitHud({ widgets: ["fps", "ping", "cps", "keystrokes", "stats"], toastMessage: "${name} loaded!" });`);
    }
    lines.push(
      `  api.presets.quickPlace({ key: "${combo}", itemName: "${item}", switchBackTo: "${weapon}", delayMs: ${delay} });`,
    );
    if (mbHats?.checked) {
      lines.push(`  api.presets.hatSwapper({ binds: { KeyB: "Berserker", KeyC: "Crystal Gear" }, toast: true });`);
    }
    if (mbHeal?.checked) {
      lines.push(`  api.presets.autoHeal({ threshold: 70, itemName: "Cookie", soundAlert: true });`);
    }
    if (mbTheme?.checked) {
      lines.push(`  api.theme.setTransparentUi(true);`);
      lines.push(`  api.theme.setCustomCrosshair("tactical", "#52c47d", 12);`);
    }

    const body = lines.join("\n");
    const filename = format === "userscript" ? `${slug}.user.js` : `${slug}.ts`;
    if (mbFilename) mbFilename.textContent = filename;

    if (format === "userscript") {
      return {
        filename,
        code: `// ==UserScript==
// @name         ${name}
// @namespace    https://sploop.io/
// @version      1.0.0
// @description  Generated with sploop.io-api v3.0.0
// @match        *://sploop.io/*
// @require      https://cdn.jsdelivr.net/npm/sploop.io-api@3.0.0/dist/sploop-api.global.js
// @grant        none
// ==/UserScript==

(function () {
  "use strict";
  const api = window.SploopAPI.createSploopAPI({
    namespace: "${slug}",
    hudTheme: "glass",
    menuToggleKey: "ShiftRight",
  }).start();

${body}
})();`,
      };
    }

    return {
      filename,
      code: `import { createSploopAPI } from "sploop.io-api";

const api = createSploopAPI({
  namespace: "${slug}",
  hudTheme: "glass",
  menuToggleKey: "ShiftRight",
}).start();

${body.replace(/^  /gm, "")}`,
    };
  }

  function renderGenerator() {
    if (!mbOutput) return;
    mbOutput.textContent = buildGeneratedCode().code;
  }

  [mbFormat, mbName, mbCombo, mbItem, mbWeapon, mbDelay, mbHud, mbHats, mbHeal, mbTheme].forEach((el) => {
    el?.addEventListener("input", renderGenerator);
    el?.addEventListener("change", renderGenerator);
  });

  if (mbDownload) {
    mbDownload.addEventListener("click", () => {
      const { filename, code } = buildGeneratedCode();
      const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  renderGenerator();
})();
