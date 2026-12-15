import {
  ASCENDANCY,
  BUILD_META,
  COMBOS,
  EQUIPMENT,
  EXTRA_LEVELING_NOTABLES,
  FAQ_ITEMS,
  GLOSSARY,
  NOTABLES,
  QUEST_REWARDS,
  STAT_PRIORITIES,
  STRENGTHS_WEAKNESSES,
  UNIQUE_OPTIONS,
  VARIANTS,
} from "./data.js";

const STORAGE_KEY = "poe2_cyclone_duelist_ru_v1";

const KIND_LABELS = {
  skill: "Камень умения",
  spirit: "Камень духа",
  support: "Камень поддержки",
  unique: "Уникальный предмет",
  rare: "Редкий предмет",
  magic: "Волшебный предмет",
  normal: "Обычный предмет",
  notable: "Талант дерева",
  keystone: "Ключевое умение",
  ascendancy: "Восхождение",
  quest: "Награда за квест",
  flask: "Флакон / Оберег",
  jewel: "Самоцвет",
};

// === СОСТОЯНИЕ И LOCALSTORAGE ===
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        variant: VARIANTS.some((v) => v.id === parsed.variant) ? parsed.variant : "endgame",
        weaponSet: ["set1", "set2", "set3"].includes(parsed.weaponSet) ? parsed.weaponSet : "set1",
        quests: parsed.quests || {},
        asc: parsed.asc || {},
        notables: parsed.notables || {},
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    variant: "endgame",
    weaponSet: "set1",
    quests: {},
    asc: {},
    notables: {},
  };
}

const state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota/private mode errors
  }
}

// === УТИЛИТЫ ===
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2000);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Скопировано (${label}): ${text}`);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(`Скопировано (${label}): ${text}`);
  }
}

// === РЕЕСТР ТУЛТИПОВ ===
// Каждый hoverable элемент регистрирует payload по уникальному ключу в tooltipRegistry.
const tooltipRegistry = new Map();
let ttSeq = 0;

function registerTooltip(payload) {
  const key = `tt-${++ttSeq}`;
  tooltipRegistry.set(key, payload);
  return key;
}

function registerGlossaryTooltip(glossaryId) {
  const entry = GLOSSARY[glossaryId];
  if (!entry) {
    return registerTooltip({ ru: glossaryId, en: glossaryId, kind: "skill" });
  }
  return registerTooltip({
    ru: entry.ru,
    en: entry.en,
    kind: entry.kind,
    base: entry.baseRu ? `${entry.baseRu} (${entry.baseEn})` : entry.tier || "",
    desc: entry.descRu || "",
    mods: entry.modsRu || [],
    note: entry.noteRu || "",
    poe2db: entry.poe2db || "",
  });
}

// === МЕНЕДЖЕР НАТИВНОГО POPOVER-ТУЛТИПА (WCAG 1.4.13) ===
const tooltipEl = document.getElementById("poe-tooltip");
const ttRu = document.getElementById("tt-ru");
const ttEn = document.getElementById("tt-en");
const ttKind = document.getElementById("tt-kind");
const ttBase = document.getElementById("tt-base");
const ttDesc = document.getElementById("tt-desc");
const ttMods = document.getElementById("tt-mods");
const ttNote = document.getElementById("tt-note");
const ttCopyRu = document.getElementById("tt-copy-ru");
const ttCopyEn = document.getElementById("tt-copy-en");
const ttPoe2db = document.getElementById("tt-poe2db");

const supportsPopover = Object.hasOwn(HTMLElement.prototype, "popover");
if (supportsPopover) {
  const probe = document.createElement("div");
  probe.popover = "hint";
  if (probe.popover !== "hint") {
    tooltipEl.setAttribute("popover", "manual");
  }
}

let activeTooltipData = null;
let activeTriggerEl = null;
let hideTimer = null;
let hoverTimer = null;
let isPinned = false;

function positionTooltip(trigger) {
  const rect = trigger.getBoundingClientRect();
  const ttRect = tooltipEl.getBoundingClientRect();
  const pad = 10;
  const headerGuard = 104;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let top = rect.top - ttRect.height - pad;
  if (top < headerGuard) {
    const below = rect.bottom + pad;
    top = below + ttRect.height <= vh - 10 ? below : Math.max(12, Math.min(rect.top, vh - ttRect.height - 10));
  }

  let left = rect.left + rect.width / 2 - ttRect.width / 2;
  left = Math.max(12, Math.min(left, vw - ttRect.width - 12));

  tooltipEl.style.top = `${Math.round(top)}px`;
  tooltipEl.style.left = `${Math.round(left)}px`;
}

function openTooltip(trigger, pin = false) {
  const key = trigger.dataset.tt;
  const data = tooltipRegistry.get(key);
  if (!data) return;

  clearTimeout(hideTimer);
  activeTooltipData = data;
  activeTriggerEl = trigger;
  if (pin) isPinned = true;

  tooltipEl.classList.toggle("kind-unique", data.kind === "unique");
  ttRu.textContent = data.ru;
  ttEn.textContent = data.en;
  ttKind.textContent = KIND_LABELS[data.kind] || "Справка";

  if (data.base) {
    ttBase.textContent = data.base;
    ttBase.hidden = false;
  } else {
    ttBase.hidden = true;
  }

  if (data.desc) {
    ttDesc.textContent = data.desc;
    ttDesc.hidden = false;
  } else {
    ttDesc.hidden = true;
  }

  if (data.mods && data.mods.length) {
    ttMods.innerHTML = data.mods.map((m) => `<li>${escapeHtml(m)}</li>`).join("");
    ttMods.hidden = false;
  } else {
    ttMods.hidden = true;
  }

  if (data.note) {
    ttNote.textContent = data.note;
    ttNote.hidden = false;
  } else {
    ttNote.hidden = true;
  }

  if (data.poe2db) {
    ttPoe2db.href = `https://poe2db.tw/ru/${encodeURIComponent(data.poe2db)}`;
    ttPoe2db.hidden = false;
  } else {
    ttPoe2db.hidden = true;
  }

  if (supportsPopover) {
    try {
      if (!tooltipEl.matches(":popover-open")) {
        tooltipEl.showPopover();
      }
    } catch {
      tooltipEl.style.display = "block";
    }
  } else {
    tooltipEl.style.display = "block";
  }

  positionTooltip(trigger);
}

function closeTooltip() {
  isPinned = false;
  activeTriggerEl = null;
  if (supportsPopover) {
    try {
      if (tooltipEl.matches(":popover-open")) {
        tooltipEl.hidePopover();
      }
    } catch {
      tooltipEl.style.display = "none";
    }
  } else {
    tooltipEl.style.display = "none";
  }
}

function scheduleHide() {
  if (isPinned) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    closeTooltip();
  }, 180);
}

ttCopyRu.addEventListener("click", () => {
  if (activeTooltipData) copyText(activeTooltipData.ru, "RU");
});

ttCopyEn.addEventListener("click", () => {
  if (activeTooltipData) copyText(activeTooltipData.en, "EN");
});

tooltipEl.addEventListener("mouseenter", () => clearTimeout(hideTimer));
tooltipEl.addEventListener("mouseleave", () => scheduleHide());

// Делегирование наведения, фокуса и клика на все [data-tt] элементы
document.addEventListener("pointerenter", (e) => {
  if (e.pointerType === "touch") return;
  const trigger = e.target.closest?.("[data-tt]");
  if (!trigger) return;
  clearTimeout(hideTimer);
  clearTimeout(hoverTimer);
  const delay = activeTriggerEl ? 30 : 120;
  hoverTimer = setTimeout(() => {
    isPinned = false;
    openTooltip(trigger, false);
  }, delay);
}, true);

document.addEventListener("pointerleave", (e) => {
  if (e.pointerType === "touch") return;
  const trigger = e.target.closest?.("[data-tt]");
  if (!trigger) return;
  clearTimeout(hoverTimer);
  scheduleHide();
}, true);

document.addEventListener("focusin", (e) => {
  const trigger = e.target.closest?.("[data-tt]");
  if (!trigger) return;
  openTooltip(trigger, false);
});

document.addEventListener("focusout", (e) => {
  if (tooltipEl.contains(e.relatedTarget)) return;
  if (e.target.closest?.("[data-tt]")) {
    scheduleHide();
  }
});

document.addEventListener("click", (e) => {
  if (tooltipEl.contains(e.target)) return;
  const trigger = e.target.closest?.("[data-tt]");
  if (trigger) {
    // Если элемент — не ссылка и не чекбокс, закрепляем тултип по клику (удобно для копирования и на тач-устройствах)
    if (trigger.tagName !== "A" && !e.target.closest("input")) {
      if (activeTriggerEl === trigger && isPinned) {
        closeTooltip();
      } else {
        openTooltip(trigger, true);
      }
    }
    return;
  }
  closeTooltip();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeTooltip();
    hideSearchDropdown();
  }
});

window.addEventListener("scroll", () => {
  if (activeTriggerEl && (supportsPopover ? tooltipEl.matches(":popover-open") : tooltipEl.style.display === "block")) {
    positionTooltip(activeTriggerEl);
  }
}, { passive: true });

// === РЕНДЕР HERO, РЕГЕКСА И ВСТРОЕННЫХ ТЕРМИНОВ ===
function renderHeroAndOverview() {
  const tagsEl = document.getElementById("hero-tags");
  tagsEl.innerHTML = BUILD_META.tags
    .map((t) => `<span class="badge ${t.tone}" title="${escapeHtml(t.en)}">${escapeHtml(t.ru)}</span>`)
    .join("");

  document.getElementById("meta-updated").textContent = BUILD_META.updatedRu;
  document.getElementById("regex-ru-code").textContent = BUILD_META.vendorRegex.ruCompact;
  document.getElementById("regex-en-code").textContent = BUILD_META.vendorRegex.en;

  document.getElementById("regex-clauses").innerHTML = BUILD_META.vendorRegex.clauses
    .map(
      (c) => `
      <div class="clause-row">
        <div>
          <strong>${escapeHtml(c.label)}</strong><br>
          <span class="mono" style="color:var(--duelist-gold)">${escapeHtml(c.ru)}</span>
          <span style="color:var(--ink-muted)"> · EN: </span>
          <span class="mono" style="color:var(--ink-tertiary)">${escapeHtml(c.en)}</span>
        </div>
        <button type="button" class="copy-btn ghost" data-copy-raw="${escapeHtml(c.ru)}">RU</button>
      </div>`
    )
    .join("");

  // Превращаем все <span data-term="..."> в интерактивные русские чипы с тултипом EN
  document.querySelectorAll("[data-term]").forEach((el) => {
    const id = el.dataset.term;
    const entry = GLOSSARY[id];
    if (!entry) return;
    const ttKey = registerGlossaryTooltip(id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `term-chip kind-${entry.kind}`;
    btn.dataset.tt = ttKey;
    btn.textContent = entry.ru;
    el.replaceWith(btn);
  });

  // Копирование регексов
  document.addEventListener("click", (e) => {
    const regexBtn = e.target.closest("[data-copy-regex]");
    if (regexBtn) {
      const mode = regexBtn.dataset.copyRegex;
      const val = BUILD_META.vendorRegex[mode];
      copyText(val, mode === "en" ? "EN регекс" : "RU регекс");
      return;
    }
    const rawBtn = e.target.closest("[data-copy-raw]");
    if (rawBtn) {
      copyText(rawBtn.dataset.copyRaw, "RU фрагмент");
    }
  });
}

// === РЕНДЕР ПЛЮСОВ И МИНУСОВ ===
function renderStrengths() {
  const container = document.getElementById("sw-container");
  const renderList = (items, mark) =>
    items
      .map((item) => {
        const ttKey = registerTooltip({
          ru: item.ru,
          en: item.en,
          kind: "normal",
        });
        return `<li><span class="sw-mark" aria-hidden="true">${mark}</span><span data-tt="${ttKey}" tabindex="0" style="cursor:help">${escapeHtml(item.ru)}</span></li>`;
      })
      .join("");

  container.innerHTML = `
    <div class="sw-box pros">
      <h3>Сильные стороны</h3>
      <ul class="sw-list">${renderList(STRENGTHS_WEAKNESSES.strengths, "+")}</ul>
    </div>
    <div class="sw-box cons">
      <h3>Слабые стороны</h3>
      <ul class="sw-list">${renderList(STRENGTHS_WEAKNESSES.weaknesses, "−")}</ul>
    </div>
  `;
}

// === РЕНДЕР ВКЛАДОК И КАРТОЧЕК ВАРИАНТОВ ===
function renderVariantControls() {
  const buildTabButtons = (prefix) =>
    VARIANTS.map((v) => {
      const selected = v.id === state.variant;
      const wipDot = v.wip ? `<span class="tab-wip-dot" title="Вкладка в разработке у автора"></span>` : "";
      return `<button
        type="button"
        role="tab"
        id="${prefix}-tab-${v.id}"
        data-variant-tab="${v.id}"
        aria-selected="${selected}"
        tabindex="${selected ? "0" : "-1"}"
      >${escapeHtml(v.shortRu)}${wipDot}</button>`;
    }).join("");

  const globalTablist = document.getElementById("global-variant-tablist");
  globalTablist.innerHTML = buildTabButtons("global");

  document.querySelectorAll("[data-sync-variants]").forEach((list, idx) => {
    list.innerHTML = buildTabButtons(`local-${idx}`);
  });

  // Карточки секции 3
  const cardsEl = document.getElementById("variants-cards");
  cardsEl.innerHTML = VARIANTS.map((v) => {
    const active = v.id === state.variant;
    return `
      <button type="button" class="variant-card ${active ? "is-active" : ""}" data-select-variant="${v.id}">
        <div class="variant-card-top">
          <span class="variant-card-name">${escapeHtml(v.labelRu)}</span>
          <span class="variant-card-tag">${escapeHtml(v.en)}</span>
        </div>
        <span class="badge ${v.wip ? "" : "gold"}" style="align-self:flex-start">${escapeHtml(v.stageTag)}</span>
        <span class="variant-card-desc">${escapeHtml(v.summaryRu)}</span>
      </button>
    `;
  }).join("");

  // Клики и клавиатурная навигация по вкладкам
  document.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-variant-tab], [data-select-variant]");
    if (!tab) return;
    const id = tab.dataset.variantTab || tab.dataset.selectVariant;
    setActiveVariant(id);
  });

  document.addEventListener("keydown", (e) => {
    const tab = e.target.closest('[role="tab"][data-variant-tab]');
    if (!tab) return;
    const list = tab.closest('[role="tablist"]');
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const idx = tabs.indexOf(tab);
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;

    e.preventDefault();
    const target = tabs[nextIdx];
    setActiveVariant(target.dataset.variantTab);
    target.focus();
  });

  document.getElementById("jump-starter-btn").addEventListener("click", () => {
    setActiveVariant("lvl-1-23");
    document.getElementById("skills").scrollIntoView({ behavior: "smooth" });
    showToast("Включён стартовый этап: Ур. 1–23");
  });
}

// === РЕНДЕР ЭКИПИРОВКИ (ВСЕ ПАНЕЛИ С HIDDEN="UNTIL-FOUND") ===
function renderEquipmentCard(item, extraClass = "") {
  let ttKey;
  if (item.glossaryId && GLOSSARY[item.glossaryId]) {
    const entry = GLOSSARY[item.glossaryId];
    const baseParts = [];
    if (entry.baseRu) baseParts.push(`${entry.baseRu} (${entry.baseEn})`);
    if (item.reqRu) baseParts.push(item.reqRu);
    const noteParts = [item.slotNoteRu, entry.noteRu].filter(Boolean);
    ttKey = registerTooltip({
      ru: item.ru || entry.ru,
      en: entry.en,
      kind: entry.kind,
      base: baseParts.join(" · "),
      desc: entry.descRu || "",
      mods: entry.modsRu || item.modsRu || [],
      note: noteParts.join(" "),
      poe2db: entry.poe2db || "",
    });
  } else {
    ttKey = registerTooltip({
      ru: item.ru,
      en: item.en,
      kind: item.rarity || "rare",
      base: item.baseRu ? `${item.baseRu}${item.baseEn && item.baseEn !== item.baseRu ? ` (${item.baseEn})` : ""}` : item.typeRu || "",
      mods: item.modsRu || [],
      note: [item.reqRu, item.slotNoteRu].filter(Boolean).join(" · "),
    });
  }

  const prioHtml = item.priority
    ? `<span class="prio-pill" title="Приоритет покупки/апгрейда #${item.priority}">#${item.priority}</span>`
    : "";

  return `
    <button type="button" class="gear-slot rarity-${item.rarity || "rare"} ${extraClass}" data-tt="${ttKey}" data-search-id="eq-${escapeHtml(item.en)}">
      <div class="gear-top">
        <span class="gear-slot-type">${escapeHtml(item.slotRu)}</span>
        ${prioHtml}
      </div>
      <div class="gear-name">${escapeHtml(item.ru)}</div>
      <div class="gear-base">${escapeHtml(item.baseRu || item.typeRu || "")}${item.reqRu ? ` · ${escapeHtml(item.reqRu)}` : ""}</div>
      ${
        item.modsRu?.length
          ? `<ul class="gear-mods">${item.modsRu.slice(0, 3).map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>`
          : ""
      }
    </button>
  `;
}

function renderWeaponSet(weaponEntry) {
  if (Array.isArray(weaponEntry)) {
    return weaponEntry.map((item) => renderEquipmentCard(item)).join("");
  }
  return renderEquipmentCard(weaponEntry, "weapon-featured");
}

function renderEquipmentSection() {
  const container = document.getElementById("equipment-panels");

  container.innerHTML = VARIANTS.map((v) => {
    const isSelected = v.id === state.variant;
    const hiddenAttr = isSelected ? "" : 'hidden="until-found"';

    if (v.equipmentSet === "live" && v.liveUrl) {
      return `
        <div role="tabpanel" id="eq-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
          <div class="panel-inner">
            <div class="wip-placeholder">
              <strong>Живой профиль персонажа Ronarray перенесён на poe.ninja.</strong>
              <span>${escapeHtml(v.summaryRu)}</span>
              <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center">
                <a class="pill-btn" href="${escapeHtml(v.liveUrl)}" target="_blank" rel="noopener noreferrer">Открыть персонажа на poe.ninja ↗</a>
                <button type="button" class="pill-btn ghost" data-select-variant="endgame">Открыть сборку «Эндгейм»</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (v.equipmentSet === "wip") {
      return `
        <div role="tabpanel" id="eq-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
          <div class="panel-inner">
            <div class="wip-placeholder">
              <strong>Вкладка «${escapeHtml(v.labelRu)}» пока в разработке у автора на Mobalytics.</strong>
              <span>${escapeHtml(v.summaryRu)}</span>
              <div>
                <button type="button" class="pill-btn" data-select-variant="endgame">Перейти к полной сборке «Эндгейм»</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const eq = EQUIPMENT[v.equipmentSet];
    const flasksHtml = eq.flasks?.length
      ? `
        <div>
          <h3 class="sub-heading" style="margin-block-end:8px">Флаконы и Обереги</h3>
          <div class="flasks-row">
            ${eq.flasks
              .map((f) => {
                const ttKey =
                  f.glossaryId && GLOSSARY[f.glossaryId]
                    ? registerGlossaryTooltip(f.glossaryId)
                    : registerTooltip({ ru: f.ru, en: f.en, kind: "flask", desc: f.note });
                const rarityCls = f.rarity ? ` rarity-${f.rarity}` : "";
                const searchAttr = f.glossaryId ? ` data-search-id="eq-${escapeHtml(f.glossaryId)}"` : "";
                return `
                  <button type="button" class="flask-card${rarityCls}" data-tt="${ttKey}"${searchAttr}>
                    <span class="flask-name">${escapeHtml(f.ru)}</span>
                    <span class="flask-note">${escapeHtml(f.note)}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const jewelsHtml = eq.jewels?.length
      ? `
        <div>
          <h3 class="sub-heading" style="margin-block-end:8px">Самоцветы</h3>
          <div class="flasks-row">
            ${eq.jewels
              .map((j) => {
                const ttKey =
                  j.glossaryId && GLOSSARY[j.glossaryId]
                    ? registerGlossaryTooltip(j.glossaryId)
                    : registerTooltip({
                        ru: j.ru,
                        en: j.en,
                        kind: "jewel",
                        desc: j.note,
                        poe2db: j.poe2db || "",
                      });
                const rarityCls = j.rarity ? ` rarity-${j.rarity}` : "";
                const searchAttr = j.glossaryId ? ` data-search-id="eq-${escapeHtml(j.glossaryId)}"` : "";
                return `
                  <button type="button" class="flask-card${rarityCls}" data-tt="${ttKey}"${searchAttr}>
                    <span class="flask-name">${escapeHtml(j.ru)}</span>
                    <span class="flask-note">${escapeHtml(j.note)}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const tipHtml = eq.tipRu
      ? `<div class="notes-box" style="margin-block-end:4px"><p style="font-size:13px; color:var(--ink-secondary)">${escapeHtml(eq.tipRu)}</p></div>`
      : "";

    return `
      <div role="tabpanel" id="eq-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
        <div class="panel-inner">
          ${tipHtml}
          <div class="weapon-sets-bar">
            <span class="muted-note">Наведите на любой слот для английского названия, всех свойств и копирования. Номер <strong>#1, #2…</strong> — приоритет апгрейда.</span>
            <div class="weapon-set-switcher" role="group" aria-label="Набор оружия">
              <button type="button" class="wset-btn ${state.weaponSet === "set1" ? "is-active" : ""}" aria-pressed="${state.weaponSet === "set1"}" data-wset="set1">Набор I (Меч)</button>
              <button type="button" class="wset-btn ${state.weaponSet === "set2" ? "is-active" : ""}" aria-pressed="${state.weaponSet === "set2"}" data-wset="set2">Набор II (Кинжал / Щит)</button>
              <button type="button" class="wset-btn ${state.weaponSet === "set3" ? "is-active" : ""}" aria-pressed="${state.weaponSet === "set3"}" data-wset="set3">Набор III (Парные)</button>
            </div>
          </div>

          <div class="equip-grid" data-equip-grid="${v.equipmentSet}">
            <div class="weapon-slot-host" data-weapon-host="${v.equipmentSet}">
              ${renderWeaponSet(eq.weapons[state.weaponSet])}
            </div>
            ${eq.slots.map((slot) => renderEquipmentCard(slot)).join("")}
          </div>

          ${flasksHtml}
          ${jewelsHtml}
        </div>
      </div>
    `;
  }).join("");

  // Переключение наборов оружия синхронно на всех панелях
  container.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-wset]");
    if (!btn) return;
    state.weaponSet = btn.dataset.wset;
    saveState();

    container.querySelectorAll("[data-wset]").forEach((b) => {
      const active = b.dataset.wset === state.weaponSet;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    container.querySelectorAll("[data-weapon-host]").forEach((host) => {
      const setName = host.dataset.weaponHost;
      host.innerHTML = renderWeaponSet(EQUIPMENT[setName].weapons[state.weaponSet]);
    });
  });

  // Приоритеты статов
  document.getElementById("stat-priorities").innerHTML = STAT_PRIORITIES.map((row) => {
    const ttKey = registerTooltip({ ru: row.slotRu, en: row.slotEn, kind: "rare", desc: row.prioRu });
    return `
      <div class="stat-prio-row">
        <div class="stat-prio-slot"><span data-tt="${ttKey}" tabindex="0" style="cursor:help">${escapeHtml(row.slotRu)}</span></div>
        <div class="stat-prio-val">${escapeHtml(row.prioRu)}</div>
      </div>
    `;
  }).join("");

  // Уникальные варианты
  document.getElementById("unique-options").innerHTML = UNIQUE_OPTIONS.map((u) => {
    const entry = GLOSSARY[u.glossaryId];
    const ttKey = registerGlossaryTooltip(u.glossaryId);
    return `
      <article class="unique-card ${u.highlight ? "highlight" : ""}" data-search-id="uniq-${escapeHtml(u.glossaryId)}">
        <div class="unique-card-top">
          <button type="button" class="term-chip kind-unique" data-tt="${ttKey}" style="font-size:14px">${escapeHtml(entry?.ru || u.glossaryId)}</button>
          <span class="unique-role">${escapeHtml(u.roleRu)}</span>
        </div>
        <p>${escapeHtml(u.textRu)}</p>
      </article>
    `;
  }).join("");
}

// === РЕНДЕР КАМНЕЙ УМЕНИЙ ===
function renderSkillsSection() {
  const container = document.getElementById("skills-panels");

  container.innerHTML = VARIANTS.map((v) => {
    const isSelected = v.id === state.variant;
    const hiddenAttr = isSelected ? "" : 'hidden="until-found"';

    if (!v.skills.length) {
      if (v.liveUrl) {
        return `
          <div role="tabpanel" id="sk-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
            <div class="panel-inner">
              <div class="wip-placeholder">
                <strong>Актуальные камни персонажа Ronarray доступны в реальном времени на poe.ninja.</strong>
                <span>${escapeHtml(v.skillNotesRu[0] || v.summaryRu)}</span>
                <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center">
                  <a class="pill-btn" href="${escapeHtml(v.liveUrl)}" target="_blank" rel="noopener noreferrer">Смотреть камни на poe.ninja ↗</a>
                  <button type="button" class="pill-btn ghost" data-select-variant="endgame">Открыть камни «Эндгейм»</button>
                </div>
              </div>
            </div>
          </div>
        `;
      }
      return `
        <div role="tabpanel" id="sk-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
          <div class="panel-inner">
            <div class="wip-placeholder">
              <strong>Связки камней для «${escapeHtml(v.labelRu)}» пока не заполнены автором.</strong>
              <span>${escapeHtml(v.skillNotesRu[0] || v.summaryRu)}</span>
              <div>
                <button type="button" class="pill-btn" data-select-variant="endgame">Открыть камни «Эндгейм»</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const cap = v.capacity;
    const capHtml = cap
      ? `
        <div class="gem-capacity-bar">
          <div class="cap-group">
            <span class="cap-label">Вместимость саппортов:</span>
            <span class="attr-val str">Сил ${cap.str}</span>
            <span class="attr-val dex">Лов ${cap.dex}</span>
            <span class="attr-val int">Инт ${cap.int}</span>
          </div>
          ${
            cap.spirit
              ? `<div class="cap-group"><span class="cap-label">Бюджет Духа:</span> <span class="attr-val spirit">${cap.spirit}</span></div>`
              : `<div class="cap-group"><span class="cap-label">Бюджет Духа:</span> <span class="attr-val" style="color:var(--ink-tertiary)">0 (до 1-го камня духа)</span></div>`
          }
        </div>
      `
      : "";

    const skillsHtml = v.skills
      .map((s, idx) => {
        const g = GLOSSARY[s.id] || { ru: s.id, en: s.id, attr: "strdex" };
        const ttKey = registerGlossaryTooltip(s.id);
        const spiritBadge = g.spirit ? `<span class="spirit-pill">Дух ${g.spirit}</span>` : "";

        const supportsHtml = s.supports.length
          ? `<div class="supports-list">
              ${s.supports
                .map((supId) => {
                  const sg = GLOSSARY[supId] || { ru: supId, en: supId, attr: "str" };
                  const supTt = registerGlossaryTooltip(supId);
                  return `
                    <button type="button" class="support-row" data-tt="${supTt}" data-search-id="gem-${escapeHtml(supId)}">
                      <span class="sup-dot ${sg.attr || "str"}" aria-hidden="true"></span>
                      <span class="sup-name">${escapeHtml(sg.ru)}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>`
          : `<div class="no-supports">Без обязательных камней поддержки</div>`;

        return `
          <article class="skill-card" data-search-id="gem-${escapeHtml(s.id)}">
            <button type="button" class="skill-head" data-tt="${ttKey}">
              <span class="gem-socket ${g.attr || "strdex"}" aria-hidden="true">${idx + 1}</span>
              <span class="skill-title-wrap">
                <span class="skill-name-row">
                  <span class="skill-name">${escapeHtml(g.ru)}</span>
                  ${spiritBadge}
                </span>
                ${s.note ? `<span class="skill-note">${escapeHtml(s.note)}</span>` : ""}
              </span>
            </button>
            ${supportsHtml}
          </article>
        `;
      })
      .join("");

    const prioHtml = v.gemPriority.length
      ? `
        <details>
          <summary>Порядок покупки / вырезания камней поддержки (Приоритет 1–${v.gemPriority.length})</summary>
          <div class="details-body">
            <div class="priority-chips">
              ${v.gemPriority
                .map((supId, i) => {
                  const sg = GLOSSARY[supId] || { ru: supId, en: supId };
                  const supTt = registerGlossaryTooltip(supId);
                  return `<button type="button" class="prio-chip" data-tt="${supTt}"><span class="prio-num">#${i + 1}</span><span>${escapeHtml(sg.ru)}</span></button>`;
                })
                .join("")}
            </div>
          </div>
        </details>
      `
      : "";

    const notesHtml = v.skillNotesRu.length
      ? `
        <div class="notes-box">
          <h4>Заметки по камням (${escapeHtml(v.shortRu)})</h4>
          <ul class="clean-list">
            ${v.skillNotesRu.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
          </ul>
        </div>
      `
      : "";

    return `
      <div role="tabpanel" id="sk-panel-${v.id}" data-variant-panel="${v.id}" ${hiddenAttr}>
        <div class="panel-inner">
          ${capHtml}
          <div class="skills-grid">${skillsHtml}</div>
          ${prioHtml}
          ${notesHtml}
        </div>
      </div>
    `;
  }).join("");
}

// === РЕНДЕР ДРЕВА ПАССИВОК И ВОСХОЖДЕНИЯ ===
function formatMainTreeCounter(counterStr) {
  const m = String(counterStr || "").match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!m) return escapeHtml(counterStr);
  const remaining = Number(m[1]);
  const total = Number(m[2]);
  const spent = Math.max(0, total - remaining);
  if (spent === 0) {
    return `0 / ${total} <span style="color:var(--ink-tertiary); font-weight:400">(свободно ${remaining})</span>`;
  }
  return `${spent} / ${total} <span style="color:var(--ink-tertiary); font-weight:400">(осталось ${remaining})</span>`;
}

function renderPassiveVariantSummary() {
  const v = VARIANTS.find((item) => item.id === state.variant) || VARIANTS[0];
  document.getElementById("passive-variant-summary").innerHTML = `
    <div class="tree-summary-box">
      <div class="tree-counters">
        <span class="tree-counter">Вложено очков: <strong>${formatMainTreeCounter(v.treeCounters.main)}</strong></span>
        <span class="tree-counter">Набор оружия I (доступно): <strong>${escapeHtml(v.treeCounters.set1)}</strong></span>
        <span class="tree-counter">Набор оружия II (доступно): <strong>${escapeHtml(v.treeCounters.set2)}</strong></span>
      </div>
      <p style="font-size:13px; color:var(--ink-secondary)">${escapeHtml(v.treeNoteRu)}</p>
    </div>
  `;
}

function renderAscendancyAndNotables() {
  // Кампания (1-4)
  document.getElementById("asc-campaign-list").innerHTML = ASCENDANCY.campaignOrder
    .map((node) => {
      const checked = Boolean(state.asc[`step-${node.step}`]);
      const ttKey = registerTooltip({
        ru: node.ru,
        en: node.en,
        kind: "ascendancy",
        mods: node.modsRu,
        note: node.clientHintRu || "",
        poe2db: "Master_at_Arms",
      });
      return `
        <article class="asc-card" data-search-id="asc-${node.step}">
          <div class="asc-card-head">
            <label class="asc-step-check">
              <input type="checkbox" data-asc-check="step-${node.step}" ${checked ? "checked" : ""}>
              <span>Испытание ${node.step}</span>
            </label>
          </div>
          <button type="button" class="asc-name-btn" data-tt="${ttKey}">${escapeHtml(node.ru)}</button>
          ${node.clientHintRu ? `<span class="asc-hint">${escapeHtml(node.clientHintRu)}</span>` : ""}
          <ul class="clean-list">
            ${node.modsRu.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}
          </ul>
        </article>
      `;
    })
    .join("");

  // Респек позднего эндгейма
  document.getElementById("asc-repick-list").innerHTML = ASCENDANCY.lateEndgameRepick
    .map((node) => {
      const ttKey = registerTooltip({
        ru: node.ru,
        en: node.en,
        kind: "ascendancy",
        desc: node.noteRu,
        poe2db: "Master_at_Arms",
      });
      return `
        <article class="asc-card" data-search-id="asc-repick-${node.step}">
          <span class="badge gold" style="align-self:flex-start">${escapeHtml(node.badgeRu || `Опция ${node.step} · Свободный выбор`)}</span>
          <button type="button" class="asc-name-btn" data-tt="${ttKey}">${escapeHtml(node.ru)}</button>
          <p style="font-size:12.5px; color:var(--ink-secondary)">${escapeHtml(node.noteRu)}</p>
        </article>
      `;
    })
    .join("");

  // Переключение вкладок Восхождения
  const ascTabs = document.querySelectorAll("[data-asc-tab]");
  const ascPanels = {
    campaign: document.getElementById("asc-panel-campaign"),
    repick: document.getElementById("asc-panel-repick"),
  };
  const selectAscTab = (mode) => {
    ascTabs.forEach((btn) => {
      const active = btn.dataset.ascTab === mode;
      btn.setAttribute("aria-selected", String(active));
      btn.tabIndex = active ? 0 : -1;
    });
    Object.entries(ascPanels).forEach(([k, panel]) => {
      if (k === mode) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "until-found");
    });
  };
  ascTabs.forEach((btn) => btn.addEventListener("click", () => selectAscTab(btn.dataset.ascTab)));
  document.querySelector(".asc-panels").addEventListener("beforematch", (e) => {
    const panel = e.target.closest("[role='tabpanel']");
    if (panel?.id === "asc-panel-repick") selectAscTab("repick");
    else if (panel?.id === "asc-panel-campaign") selectAscTab("campaign");
  });

  // Чекбоксы восхождения
  document.getElementById("asc-campaign-list").addEventListener("change", (e) => {
    const cb = e.target.closest("[data-asc-check]");
    if (!cb) return;
    state.asc[cb.dataset.ascCheck] = cb.checked;
    saveState();
    updateProgress();
  });

  // 27 Ключевых талантов
  const grid = document.getElementById("notables-grid");
  grid.innerHTML = NOTABLES.map((n) => {
    const checked = Boolean(state.notables[`n-${n.num}`]);
    const ttKey = registerTooltip({
      ru: n.ru,
      en: n.en,
      kind: n.keystone ? "keystone" : "notable",
      mods: n.modsRu,
      poe2db: n.poe2db,
    });
    return `
      <div
        class="notable-card ${n.keystone ? "is-keystone" : ""}"
        data-cat="${n.cat}"
        data-early="${n.earlyGoal ? "1" : "0"}"
        data-search-id="notable-${n.num}"
      >
        <div class="notable-top">
          <input type="checkbox" aria-label="Отметить талант ${escapeHtml(n.ru)}" data-notable-check="n-${n.num}" ${checked ? "checked" : ""}>
          <span class="notable-num">${n.num}.</span>
          <button type="button" class="notable-btn" data-tt="${ttKey}">${escapeHtml(n.ru)}</button>
          ${n.earlyGoal ? `<span class="notable-early">Ранний</span>` : ""}
        </div>
        <div class="notable-stat">${escapeHtml(n.modsRu[0])}</div>
      </div>
    `;
  }).join("");

  grid.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-notable-check]");
    if (!cb) return;
    state.notables[cb.dataset.notableCheck] = cb.checked;
    saveState();
    updateProgress();
  });

  // Фильтр категорий талантов
  const filterWrap = document.getElementById("notable-filters");
  filterWrap.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-cat]");
    if (!pill) return;
    const cat = pill.dataset.cat;
    filterWrap.querySelectorAll(".filter-pill").forEach((b) => {
      const active = b === pill;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    grid.querySelectorAll(".notable-card").forEach((card) => {
      const show =
        cat === "all" ||
        (cat === "early" ? card.dataset.early === "1" : card.dataset.cat === cat);
      card.hidden = !show;
    });
  });

  // Доп. ранние таланты
  document.getElementById("extra-notables-list").innerHTML = EXTRA_LEVELING_NOTABLES.map((n, idx) => {
    const ttKey = registerTooltip({
      ru: n.ru,
      en: n.en,
      kind: "notable",
      desc: n.noteRu,
      poe2db: n.poe2db || "",
    });
    return `<div class="clause-row" data-search-id="extra-notable-${idx}"><button type="button" class="term-chip" data-tt="${ttKey}">${escapeHtml(n.ru)}</button><span style="color:var(--ink-tertiary)">${escapeHtml(n.noteRu)}</span></div>`;
  }).join("");
}

// === РЕНДЕР КВЕСТОВ ===
function renderQuests() {
  const list = document.getElementById("quests-list");
  list.innerHTML = QUEST_REWARDS.map((q) => {
    const checked = Boolean(state.quests[q.id]);
    const ttKey = registerTooltip({
      ru: `${q.zoneRu} — ${q.questRu}`,
      en: `${q.zoneEn} — ${q.questEn}`,
      kind: "quest",
      mods: [q.rewardRu, `EN: ${q.rewardEn}`],
    });
    return `
      <label class="quest-row" data-search-id="${q.id}">
        <input type="checkbox" data-quest-check="${q.id}" ${checked ? "checked" : ""}>
        <span class="quest-act">${escapeHtml(q.actRu)}</span>
        <span class="quest-main">
          <span class="quest-title" data-tt="${ttKey}" tabindex="0">${escapeHtml(q.zoneRu)} — ${escapeHtml(q.questRu)}</span>
          <span class="quest-reward">${escapeHtml(q.rewardRu)}</span>
        </span>
      </label>
    `;
  }).join("");

  list.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-quest-check]");
    if (!cb) return;
    state.quests[cb.dataset.questCheck] = cb.checked;
    saveState();
    updateProgress();
  });
}

// === РЕНДЕР КОМБО ===
function renderCombos() {
  document.getElementById("combos-grid").innerHTML = COMBOS.map((combo) => {
    const stepsHtml = combo.steps
      .map((st, idx) => {
        const g = GLOSSARY[st.glossaryId] || { ru: st.glossaryId, en: st.glossaryId };
        const ttKey = registerGlossaryTooltip(st.glossaryId);
        const arrow = idx < combo.steps.length - 1 ? `<span class="combo-arrow" aria-hidden="true">→</span>` : "";
        return `
          <button type="button" class="combo-step" data-tt="${ttKey}">
            <span class="combo-step-skill">${escapeHtml(g.ru)}</span>
            <span class="combo-step-action">${escapeHtml(st.actionRu)}</span>
          </button>
          ${arrow}
        `;
      })
      .join("");

    return `
      <article class="combo-card">
        <div class="combo-top">
          <h3 class="combo-title">${escapeHtml(combo.stageRu)}</h3>
          <span class="combo-badge">${escapeHtml(combo.badge)}</span>
        </div>
        <div class="combo-chain">${stepsHtml}</div>
        <p class="combo-tip">${escapeHtml(combo.tipRu)}</p>
      </article>
    `;
  }).join("");
}

// === РЕНДЕР FAQ ===
function renderFaq() {
  document.getElementById("faq-accordion").innerHTML = FAQ_ITEMS.map(
    (item, i) => `
      <details ${i === 0 ? "open" : ""}>
        <summary>${escapeHtml(item.qRu)}</summary>
        <div class="details-body">${escapeHtml(item.aRu)}</div>
      </details>
    `
  ).join("");
}

// === СИНХРОНИЗАЦИЯ ВЫБРАННОГО ВАРИАНТА ===
function setActiveVariant(variantId, scrollTabs = true) {
  if (!VARIANTS.some((v) => v.id === variantId)) return;
  state.variant = variantId;
  saveState();

  const currentObj = VARIANTS.find((v) => v.id === variantId);

  // Синхронизируем все tablists
  document.querySelectorAll("[data-variant-tab]").forEach((btn) => {
    const active = btn.dataset.variantTab === variantId;
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
    if (active && scrollTabs) {
      btn.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });

  // Карточки вариантов
  document.querySelectorAll("[data-select-variant]").forEach((card) => {
    card.classList.toggle("is-active", card.dataset.selectVariant === variantId);
  });

  // Панели (hidden="until-found")
  document.querySelectorAll("[data-variant-panel]").forEach((panel) => {
    if (panel.dataset.variantPanel === variantId) {
      panel.removeAttribute("hidden");
    } else {
      panel.setAttribute("hidden", "until-found");
    }
  });

  // Плашки текущего этапа
  document.querySelectorAll("[data-active-stage-badge]").forEach((el) => {
    el.textContent = `${currentObj.labelRu} · ${currentObj.stageTag}`;
  });

  renderPassiveVariantSummary();
}

// Поддержка браузерного Ctrl+F по скрытым вкладкам (beforematch)
document.addEventListener("beforematch", (e) => {
  const panel = e.target.closest?.("[data-variant-panel]");
  if (panel) {
    setActiveVariant(panel.dataset.variantPanel, false);
  }
});

// === ПРОГРЕСС-БАРЫ ===
function updateProgress() {
  const qDone = QUEST_REWARDS.filter((q) => state.quests[q.id]).length;
  const qTotal = QUEST_REWARDS.length;
  document.getElementById("quests-counter").textContent = `${qDone} / ${qTotal}`;
  document.getElementById("prog-quests-txt").textContent = `${qDone} / ${qTotal}`;
  document.getElementById("prog-quests-bar").style.inlineSize = `${Math.round((qDone / qTotal) * 100)}%`;

  const aDone = ASCENDANCY.campaignOrder.filter((a) => state.asc[`step-${a.step}`]).length;
  const aTotal = ASCENDANCY.campaignOrder.length;
  document.getElementById("prog-asc-txt").textContent = `${aDone} / ${aTotal}`;
  document.getElementById("prog-asc-bar").style.inlineSize = `${Math.round((aDone / aTotal) * 100)}%`;

  const nDone = NOTABLES.filter((n) => state.notables[`n-${n.num}`]).length;
  const nTotal = NOTABLES.length;
  document.getElementById("prog-notables-txt").textContent = `${nDone} / ${nTotal}`;
  document.getElementById("prog-notables-bar").style.inlineSize = `${Math.round((nDone / nTotal) * 100)}%`;
}

document.getElementById("reset-progress-btn").addEventListener("click", () => {
  state.quests = {};
  state.asc = {};
  state.notables = {};
  saveState();
  document.querySelectorAll("[data-quest-check], [data-asc-check], [data-notable-check]").forEach((cb) => {
    cb.checked = false;
  });
  updateProgress();
  showToast("Отметки прогресса сброшены");
});

// === ГЛОБАЛЬНЫЙ ПОИСК (RU + EN) ===
const searchInput = document.getElementById("global-search");
const searchDropdown = document.getElementById("search-results");
let searchIndex = [];

function buildSearchIndex() {
  searchIndex = [];

  for (const [id, entry] of Object.entries(GLOSSARY)) {
    const matchedVars = VARIANTS.filter((v) =>
      v.skills.some((s) => s.id === id || s.supports.includes(id))
    ).map((v) => v.id);
    const eqVars =
      entry.kind === "unique"
        ? VARIANTS.filter((v) => {
            const eq = EQUIPMENT[v.equipmentSet];
            if (!eq) return false;
            const weaponItems = Object.values(eq.weapons || {}).flatMap((w) => (Array.isArray(w) ? w : [w]));
            return (
              weaponItems.some((w) => w?.glossaryId === id) ||
              eq.slots?.some((s) => s.glossaryId === id) ||
              eq.flasks?.some((f) => f.glossaryId === id) ||
              eq.jewels?.some((j) => j.glossaryId === id)
            );
          }).map((v) => v.id)
        : [];
    searchIndex.push({
      ru: entry.ru,
      en: entry.en,
      tag: KIND_LABELS[entry.kind] || "Справка",
      section: entry.kind === "unique" ? "equipment" : "skills",
      variants: matchedVars.length ? matchedVars : eqVars.length ? eqVars : entry.kind === "unique" ? ["endgame"] : [],
      selector: entry.kind === "unique" ? `[data-search-id="uniq-${id}"], [data-search-id="eq-${id}"]` : `[data-search-id="gem-${id}"]`,
    });
  }

  for (const n of NOTABLES) {
    searchIndex.push({
      ru: n.ru,
      en: n.en,
      tag: n.keystone ? "Ключевое умение" : `Талант #${n.num}`,
      section: "passives",
      variants: [],
      selector: `[data-search-id="notable-${n.num}"]`,
    });
  }

  EXTRA_LEVELING_NOTABLES.forEach((n, idx) => {
    searchIndex.push({
      ru: n.ru,
      en: n.en,
      tag: "Ранний талант",
      section: "passives",
      variants: [],
      openDetails: ".extra-notables",
      selector: `[data-search-id="extra-notable-${idx}"]`,
    });
  });

  for (const a of ASCENDANCY.campaignOrder) {
    searchIndex.push({
      ru: a.ru,
      en: a.en,
      tag: `Восхождение #${a.step}`,
      section: "passives",
      variants: [],
      ascTab: "campaign",
      selector: `[data-search-id="asc-${a.step}"]`,
    });
  }

  for (const a of ASCENDANCY.lateEndgameRepick) {
    searchIndex.push({
      ru: a.ru,
      en: a.en,
      tag: `Опция восх. #${a.step}`,
      section: "passives",
      variants: [],
      ascTab: "repick",
      selector: `[data-search-id="asc-repick-${a.step}"]`,
    });
  }

  for (const q of QUEST_REWARDS) {
    searchIndex.push({
      ru: `${q.zoneRu} — ${q.questRu}`,
      en: `${q.zoneEn} — ${q.questEn}`,
      tag: `Квест · ${q.actRu}`,
      section: "quests",
      variants: [],
      selector: `[data-search-id="${q.id}"]`,
    });
  }
}

function hideSearchDropdown() {
  searchDropdown.hidden = true;
}

searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    hideSearchDropdown();
    return;
  }

  const matches = searchIndex
    .filter((item) => item.ru.toLowerCase().includes(q) || item.en.toLowerCase().includes(q))
    .slice(0, 10);

  if (!matches.length) {
    searchDropdown.innerHTML = `<div class="search-empty">Ничего не найдено по запросу «${escapeHtml(searchInput.value)}»</div>`;
  } else {
    searchDropdown.innerHTML = matches
      .map(
        (m, i) => `
        <button type="button" class="search-item" role="option" data-search-pick="${i}">
          <span class="search-item-main">
            <span class="search-item-ru">${escapeHtml(m.ru)}</span>
            <span class="search-item-en">${escapeHtml(m.en)}</span>
          </span>
          <span class="search-item-tag">${escapeHtml(m.tag)}</span>
        </button>
      `
      )
      .join("");
    searchDropdown._matches = matches;
  }

  searchDropdown.hidden = false;
});

searchDropdown.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-search-pick]");
  if (!btn) return;
  const item = searchDropdown._matches?.[Number(btn.dataset.searchPick)];
  if (!item) return;

  hideSearchDropdown();
  searchInput.value = "";

  if (item.variants?.length && !item.variants.includes(state.variant)) {
    const preferred = item.variants.includes("endgame") ? "endgame" : item.variants[0];
    setActiveVariant(preferred, false);
  }

  if (item.ascTab) {
    document.querySelector(`[data-asc-tab="${item.ascTab}"]`)?.click();
  }

  if (item.openDetails) {
    const det = document.querySelector(item.openDetails);
    if (det) det.open = true;
  }

  // Сбрасываем фильтр талантов на «Все», если переходим к таланту
  if (item.section === "passives" && item.selector?.includes("notable-")) {
    const allBtn = document.querySelector('#notable-filters [data-cat="all"]');
    allBtn?.click();
  }

  requestAnimationFrame(() => {
    const activePanel = document.querySelector(
      `#${item.section} [data-variant-panel="${state.variant}"]:not([hidden])`
    );
    const target =
      (item.selector && activePanel?.querySelector(item.selector)) ||
      (item.selector && document.querySelector(item.selector)) ||
      document.getElementById(item.section);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("flash-highlight");
    setTimeout(() => target.classList.remove("flash-highlight"), 1600);
  });
});

document.addEventListener("keydown", (e) => {
  if ((e.key === "/" || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) && document.activeElement !== searchInput) {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrap")) hideSearchDropdown();
});

// === SCROLLSPY ДЛЯ ОГЛАВЛЕНИЯ ===
function setupScrollSpy() {
  const tocLinks = [...document.querySelectorAll("#toc-list a[data-section]")];
  const sections = tocLinks
    .map((a) => document.getElementById(a.dataset.section))
    .filter(Boolean);

  const markCurrent = (id) => {
    tocLinks.forEach((a) => a.classList.toggle("is-current", a.dataset.section === id));
  };

  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((en) => en.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length) {
        markCurrent(visible[0].target.id);
      }
    },
    { rootMargin: "-120px 0px -65% 0px", threshold: 0 }
  );

  sections.forEach((sec) => io.observe(sec));
  markCurrent("overview");
}

// === ИНИЦИАЛИЗАЦИЯ ===
renderHeroAndOverview();
renderStrengths();
renderVariantControls();
renderEquipmentSection();
renderSkillsSection();
renderAscendancyAndNotables();
renderQuests();
renderCombos();
renderFaq();
buildSearchIndex();
setActiveVariant(state.variant, false);
updateProgress();
setupScrollSpy();
