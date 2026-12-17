/*
    Nupsi, derived from Nudelta Console
    Copyright (C) 2022-2026 Mohamed Gaber

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/
// The renderer talks to the keyboard directly over WebHID via ./bridge.js.
"use strict";
import "@fontsource/nunito/500.css";
import "@fontsource/nunito/800.css";
import "./app.css";

import { LIGHTING_EFFECTS } from "@nuphy-legacy/core";
import * as bridge from "./bridge.js";
import keyboards from "./keyboards.js";
import modifiers from "./modifiers.js";
import {
    PRESET_GROUPS,
    activeOptionID,
    applyOption,
    usableGroups,
} from "./presets.js";
import { g, n } from "./tinydom.js";

// --- state --------------------------------------------------------------

class Config {
    constructor() {
        this.winRemap = {};
        this.macRemap = {};
        this.resetUndo = null;
    }
    getRemap(mode) {
        return Object.assign(
            {},
            mode === "mac" ? this.macRemap : this.winRemap,
        );
    }
    setRemap(mode, incoming) {
        this.resetUndo = null;
        if (mode === "mac") {
            this.macRemap = incoming;
        } else {
            this.winRemap = incoming;
        }
    }
    removeOverride(mode, id) {
        const remaps = this.getRemap(mode);
        if (id === "fn" || !Object.hasOwn(remaps, id)) return false;
        const entry = structuredClone(remaps[id]);
        delete remaps[id];
        this.setRemap(mode, remaps);
        this.resetUndo = { mode, id, entry };
        return true;
    }
    undoRemoval(removal) {
        if (!removal || removal !== this.resetUndo) return false;
        const { mode, id, entry } = removal;
        const remaps = this.getRemap(mode);
        this.setRemap(mode, { ...remaps, [id]: entry });
        return true;
    }
    unmarshall(config) {
        this.resetUndo = null;
        this.winRemap = config.keys ?? {};
        this.macRemap = config.mackeys ?? {};
    }
    marshall() {
        return { keys: this.winRemap, mackeys: this.macRemap };
    }
}

window.mode = "win";
window.keyboardInfo = null;
window.currentKey = null;
window.lastKey = null;
window.clickCount = 0;
window.unsafe = false;
window.config = new Config();
// Named entries from the initial read, used to compare local edits.
window.deviceState = { keys: {}, mackeys: {} };

function modifierLabel(modifierID) {
    let modifier = modifiers[modifierID];
    if (!modifier) {
        return modifierID;
    }
    return window.mode === "mac"
        ? modifier.label
        : (modifier.winLabel ?? modifier.label);
}

// --- small UI primitives ------------------------------------------------

function button(label, onclick, className = "button") {
    return n("button", (e) => {
        e.className = className;
        e.innerHTML = label;
        e.onclick = onclick;
    });
}

function toast(message, kind = "info", timeout = 4000) {
    let container = g(".toast-container");
    if (!container) {
        container = n("div", (e) => {
            e.className = "toast-container";
        });
        document.body.appendChild(container);
    }
    container.appendChild(
        n("div", (e) => {
            e.className = `toast ${kind}`;
            e.innerHTML = message;
            setTimeout(() => e.remove(), timeout);
        }),
    );
}

function modal(build, onDismiss) {
    let overlay = n("div", (e) => {
        e.className = "modal-overlay";
        const dismiss = () => {
            onDismiss?.();
            e.remove();
        };
        e.onclick = (ev) => {
            if (ev.target === e) dismiss();
        };
        e.appendChild(
            n("div", (card) => {
                card.className = "modal-card card";
                build(card, dismiss);
            }),
        );
    });
    document.body.appendChild(overlay);
    return overlay;
}

function showErrorPanel(title, message) {
    // Permission errors carry shell commands after a blank line; surface them
    // in a copyable block instead of a wall of text.
    let [text, ...rest] = String(message).split("\n\n");
    let commands = rest.join("\n\n");
    modal((card, close) => {
        card.appendChild(n("h3", (h) => (h.textContent = title)));
        // textContent, not innerHTML: `text` can contain device-provided
        // strings (e.g. an HID product name) or YAML file contents.
        card.appendChild(n("p", (p) => (p.textContent = text)));
        if (commands) {
            card.appendChild(
                n("pre", (pre) => {
                    pre.className = "command-block";
                    pre.innerText = commands;
                }),
            );
        }
        card.appendChild(
            n("p", (row) => {
                row.className = "modal-buttons";
                if (commands && navigator.clipboard) {
                    row.appendChild(
                        button("Copy commands", async () => {
                            await navigator.clipboard.writeText(commands);
                            toast("Copied to clipboard", "success");
                        }),
                    );
                }
                row.appendChild(button("Close", close));
            }),
        );
    });
}

// --- keycode picker -----------------------------------------------------

// KeyboardEvent.code -> internal keycode name, for "press a key" capture.
const CAPTURE_CODE_MAP = (() => {
    let map = {
        Escape: "esc",
        Backquote: "grave",
        Tab: "tab",
        CapsLock: "capslock",
        Space: "space",
        Enter: "enter",
        Backspace: "backspace",
        Delete: "del",
        Insert: "ins",
        Home: "home",
        End: "end",
        PageUp: "pgup",
        PageDown: "pgdn",
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        Minus: "minus",
        Equal: "equal",
        BracketLeft: "lbracket",
        BracketRight: "rbracket",
        Backslash: "backslash",
        Semicolon: "semicolon",
        Quote: "quote",
        Comma: "comma",
        Period: "period",
        Slash: "fwdslash",
        ControlLeft: "lctrl",
        ControlRight: "rctrl",
        ShiftLeft: "lshift",
        ShiftRight: "rshift",
        AltLeft: "lalt",
        AltRight: "ralt",
        MetaLeft: "lmeta",
        MetaRight: "rmeta",
        PrintScreen: "sysrq",
        ScrollLock: "scrolllock",
        Pause: "pausebreak",
    };
    for (let i = 0; i < 26; i += 1) {
        let letter = String.fromCharCode(97 + i);
        map[`Key${letter.toUpperCase()}`] = letter;
    }
    for (let i = 0; i <= 9; i += 1) {
        map[`Digit${i}`] = `num${i}`;
    }
    for (let i = 1; i <= 24; i += 1) {
        map[`F${i}`] = `f${i}`;
    }
    return map;
})();

// Display groups for the keycode picker, tried in order; first match wins.
const KEYCODE_GROUPS = [
    ["Letters", /^[a-z]$/],
    ["Numbers", /^num[0-9]$/],
    ["Function keys", /^f([1-9]|1[0-9]|2[0-4])$/],
    ["Modifiers", /^(l|r)(ctrl|shift|alt|meta)$|^(fn|capslock|fnspace)$/],
    [
        "Navigation & editing",
        /^(up|down|left|right|home|end|pgup|pgdn|ins|del|tab|enter|space|backspace|esc|none)$/,
    ],
    [
        "Punctuation",
        /^(minus|equal|lbracket|rbracket|backslash|semicolon|quote|comma|period|fwdslash|grave)$/,
    ],
    ["Backlight", /backlight/],
    ["Media & system", /.*/],
];

function groupKeycodes(keycodes) {
    let groups = KEYCODE_GROUPS.map(([title]) => ({ title, names: [] }));
    for (let name of Object.keys(keycodes)) {
        let index = KEYCODE_GROUPS.findIndex(([, pattern]) =>
            pattern.test(name),
        );
        groups[index].names.push(name);
    }
    return groups.filter((group) => group.names.length > 0);
}

// Extra search terms so a keycode is found by the name people actually type
// (the internal name is often terse, e.g. "sysrq" for Print Screen).
const KEYCODE_ALIASES = {
    sysrq: "print screen printscreen prtsc prtscn",
    scrolllock: "scroll lock",
    pausebreak: "pause break",
    capslock: "caps lock",
    pgup: "page up",
    pgdn: "page down pagedown",
    ins: "insert",
    del: "delete",
    esc: "escape",
    grave: "` ~ backtick tilde",
    minus: "- dash hyphen",
    equal: "= equals",
    lbracket: "[ left bracket",
    rbracket: "] right bracket",
    backslash: "\\ pipe",
    fwdslash: "/ slash forward slash",
    semicolon: "; colon",
    quote: "' \" apostrophe",
    comma: ", less than",
    period: ". dot full stop greater than",
    space: "spacebar",
    backspace: "bksp",
    enter: "return",
    fn: "function",
    lmeta: "win windows cmd command super left",
    rmeta: "win windows cmd command super right",
    lalt: "option opt left",
    ralt: "option opt right",
    lctrl: "control left",
    rctrl: "control right",
};

function keycodeLabel(name) {
    return name === "sysrq" ? "Print Screen (sysrq)" : name;
}

function keycodeMatches(name, needle) {
    if (name.toLowerCase().includes(needle)) {
        return true;
    }
    const aliases = KEYCODE_ALIASES[name];
    return aliases !== undefined && aliases.includes(needle);
}

function setPickerValue(pickerButton, name) {
    pickerButton.setAttribute("data-value", name);
    // Choosing a named keycode clears any raw value it replaces.
    pickerButton.removeAttribute("data-raw");
    pickerButton.classList.remove("raw");
    pickerButton.textContent = keycodeLabel(name);
}

function openKeycodePicker(alt) {
    let selector = g(alt ? "#keycode-selector-alt" : "#keycode-selector");
    if (!selector || window.keyboardInfo === null) {
        return;
    }
    let keycodes = keyboards[window.keyboardInfo.kind].keycodes;
    let current = selector.getAttribute("data-value");

    // Declared before modal() because its build callback runs synchronously
    // and references these.
    let overlay;
    let groupsContainer;
    let pick = (name) => {
        overlay.remove();
        setPickerValue(selector, name);
        updateKeymap();
    };
    let renderGroups = (filter) => {
        groupsContainer.innerHTML = "";
        let needle = filter.trim().toLowerCase();
        for (let group of groupKeycodes(keycodes)) {
            let names = group.names.filter((name) =>
                keycodeMatches(name, needle),
            );
            if (names.length === 0) {
                continue;
            }
            groupsContainer.appendChild(
                n("h4", (h) => (h.innerHTML = group.title)),
            );
            groupsContainer.appendChild(
                n("div", (grid) => {
                    grid.className = "picker-grid";
                    for (let name of names) {
                        grid.appendChild(
                            n("button", (item) => {
                                item.className =
                                    name === current
                                        ? "picker-item current"
                                        : "picker-item";
                                item.setAttribute("data-value", name);
                                item.textContent = keycodeLabel(name);
                                item.onclick = () => pick(name);
                            }),
                        );
                    }
                }),
            );
        }
        if (groupsContainer.innerHTML === "") {
            groupsContainer.appendChild(
                n("p", (p) => {
                    p.className = "picker-empty";
                    p.innerHTML = "No keycode matches.";
                }),
            );
        }
    };

    overlay = modal((card) => {
        card.classList.add("picker-card");
        card.appendChild(
            n("input", (input) => {
                input.className = "picker-search";
                input.setAttribute("type", "search");
                input.setAttribute("placeholder", "Search keycodes…");
                input.oninput = () => renderGroups(input.value);
                input.onkeydown = (ev) => {
                    if (ev.key === "Escape") {
                        overlay.remove();
                    } else if (ev.key === "Enter") {
                        let first = overlay.querySelector(".picker-item");
                        if (first) {
                            pick(first.getAttribute("data-value"));
                        }
                    }
                };
            }),
        );
        card.appendChild(
            n("div", (e) => {
                groupsContainer = e;
                e.className = "picker-groups";
            }),
        );
    });

    renderGroups("");
    overlay.querySelector(".picker-search").focus();
}

function startKeyCapture(alt, captureButton) {
    if (window.captureCleanup) {
        window.captureCleanup();
    }
    captureButton.classList.add("listening");
    captureButton.innerHTML = "…";

    let timeoutID;
    let cleanup = () => {
        document.removeEventListener("keydown", handler, true);
        clearTimeout(timeoutID);
        captureButton.classList.remove("listening");
        captureButton.innerHTML = "⌨";
        window.captureCleanup = null;
    };
    let handler = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        cleanup();
        let name = Object.hasOwn(CAPTURE_CODE_MAP, ev.code)
            ? CAPTURE_CODE_MAP[ev.code]
            : null;
        let selector = g(alt ? "#keycode-selector-alt" : "#keycode-selector");
        if (!name || !selector) {
            toast(`No mapping for the "${ev.code}" key.`, "warning");
            return;
        }
        let keycodes = keyboards[window.keyboardInfo.kind].keycodes;
        if (!Object.hasOwn(keycodes, name)) {
            toast(`"${name}" is not available on this keyboard.`, "warning");
            return;
        }
        setPickerValue(selector, name);
        updateKeymap();
        toast(`Captured “${name}”.`, "success", 2000);
    };
    window.captureCleanup = cleanup;
    document.addEventListener("keydown", handler, true);
    timeoutID = setTimeout(cleanup, 5000);
}

// --- remap representation & diff ----------------------------------------

function formatRemapEntry(entry) {
    if (!entry) {
        return "default";
    }
    if (typeof entry === "string") {
        return entry;
    }
    if (entry.raw !== undefined && entry.raw !== null) {
        return `0x${entry.raw.toString(16).padStart(8, "0")}`;
    }
    let mods = (entry.modifiers ?? []).map(modifierLabel).join("");
    return `${mods}${keycodeLabel(entry.key ?? "")}`;
}

function normalizeRemapEntry(entry) {
    if (typeof entry === "string") {
        entry = { key: entry };
    }
    if (entry.raw !== undefined && entry.raw !== null) {
        return JSON.stringify({ raw: entry.raw });
    }
    let normalized = { key: entry.key };
    let mods = [...(entry.modifiers ?? [])].sort();
    if (mods.length) {
        normalized.modifiers = mods;
    }
    return JSON.stringify(normalized);
}

/** Compare the draft with the initial named entries. */
function computeDiff() {
    let diffs = [];
    let marshalled = window.config.marshall();
    for (let [top, modeLabel] of [
        ["keys", "Windows"],
        ["mackeys", "Mac"],
    ]) {
        let current = marshalled[top] ?? {};
        let device = window.deviceState[top] ?? {};
        let ids = new Set([...Object.keys(current), ...Object.keys(device)]);
        for (let id of ids) {
            let from = device[id];
            let to = current[id];
            let same =
                (from ? normalizeRemapEntry(from) : null) ===
                (to ? normalizeRemapEntry(to) : null);
            if (!same) {
                diffs.push({ mode: modeLabel, id, from, to });
            }
        }
    }
    return diffs;
}

// --- device operations --------------------------------------------------

async function connectKeyboard(event) {
    event.currentTarget.disabled = true;
    const pending = bridge.connect();
    const token = bridge.currentSession();
    let info;
    try {
        info = await pending;
        if (token !== bridge.currentSession()) return;
        const current = info && (await bridge.readCurrentRemaps());
        if (token !== bridge.currentSession()) return;
        // Publish a new editor session only after both reads complete.
        window.keyboardInfo = current ? info : null;
        window.currentKey = null;
        window.deviceState = current ?? { keys: {}, mackeys: {} };
        window.config.unmarshall(structuredClone(window.deviceState));
    } catch (err) {
        if (token !== bridge.currentSession()) return;
        bridge.invalidateKeyboard();
        window.keyboardInfo = null;
        showErrorPanel(
            info ? "Keymap read failed" : "Keyboard error",
            err.message,
        );
    }
    render();
}

function disabledWriteButton(label) {
    const control = button(label, null, "button primary");
    control.disabled = true;
    control.title = bridge.WRITES_DISABLED;
    return control;
}

function revertChanges() {
    if (computeDiff().length === 0) {
        return;
    }
    window.config.unmarshall(structuredClone(window.deviceState));
    window.currentKey = null;
    toast("Local edits discarded.", "info", 2500);
    render();
}

function chooseBracketIds(onChoose) {
    modal((card, close) => {
        card.appendChild(
            n(
                "h3",
                (h) => (h.textContent = "Which bracket keys did you mean?"),
            ),
        );
        card.appendChild(
            n("p", (p) => {
                p.textContent =
                    "Older Air75 exports used rbracket for [ and lbracket for ]. Choose Old Nupsi to preserve those positions, or Literal IDs for lbracket = [ and rbracket = ].";
            }),
        );
        card.appendChild(
            n("p", (p) => {
                p.textContent =
                    "This replaces the local draft and applies to both modes. Output keys stay unchanged. Cancel if unsure or if the modes use different conventions.";
            }),
        );
        card.appendChild(
            n("p", (row) => {
                row.className = "modal-buttons";
                row.appendChild(button("Cancel", close));
                for (const [label, ids] of [
                    ["Old Nupsi", "nupsi-legacy"],
                    ["Literal IDs", "literal"],
                ]) {
                    row.appendChild(
                        button(label, () => {
                            close();
                            onChoose(ids);
                        }),
                    );
                }
            }),
        );
    });
}

let profileOpenRevision = 0;

function isCurrentProfileOpen(token, revision) {
    return (
        token === bridge.currentSession() && revision === profileOpenRevision
    );
}

function loadProfile(value, token, revision, bracketIds) {
    if (!isCurrentProfileOpen(token, revision)) return;
    try {
        const profile = bridge.validateConfig(value, bracketIds);
        window.config.unmarshall(profile);
        window.currentKey = null;
        render();
        toast(
            "Profile loaded locally. Keyboard writes are disabled.",
            "success",
        );
    } catch (err) {
        if (err instanceof bridge.AmbiguousBracketsError) {
            chooseBracketIds((ids) => loadProfile(value, token, revision, ids));
        } else {
            showErrorPanel("Invalid YAML file", err.message);
        }
    }
}

async function openConfigFile(file, token, revision) {
    try {
        loadProfile(await file.text(), token, revision);
    } catch (err) {
        if (isCurrentProfileOpen(token, revision))
            showErrorPanel("Invalid YAML file", err.message);
    }
}

function pickConfigFile() {
    if (window.keyboardInfo === null) {
        toast(
            "Connect a keyboard first: profiles are validated against it.",
            "warning",
        );
        return;
    }
    const token = bridge.currentSession();
    const revision = ++profileOpenRevision;
    let input = n("input", (e) => {
        e.setAttribute("type", "file");
        e.setAttribute("accept", ".yml,.yaml");
        e.onchange = () => {
            if (input.files.length !== 0) {
                return openConfigFile(input.files[0], token, revision);
            }
        };
    });
    input.click();
}

function downloadYaml(filename, object) {
    downloadText(
        filename,
        bridge.serializeAir75Profile(object),
        "application/yaml",
    );
}

async function exportSnapshot() {
    const token = bridge.currentSession();
    try {
        const text = await bridge.exportSnapshot();
        if (token !== bridge.currentSession()) return;
        downloadText("air75-v1.keymap.json", text, "application/json");
        toast(
            "File integrity checked offline. Mode and freshness unverified. Snapshot download requested. RGB excluded.",
            "success",
        );
    } catch (err) {
        if (token === bridge.currentSession())
            showErrorPanel("Snapshot export failed", err.message);
    }
}

function pickSnapshot() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        try {
            await bridge.checkSnapshot(await file.text());
            toast(
                "Air75 V1 file integrity and reconstruction checked offline. Device state unverified. Nothing applied.",
                "success",
                8000,
            );
        } catch (err) {
            showErrorPanel("Snapshot check failed", err.message);
        }
    };
    input.click();
}

const compareWords = {
    en: {
        open: "Preview changes",
        snapshot: "Keymap snapshot (.json)",
        profile: "Saved profile (.yaml or .yml)",
        strategy: "Comparison",
        merge: "Merge · both modes",
        replaceWin: "Replace · Windows only",
        replaceMac: "Replace · Mac only",
        replaceBoth: "Replace · both modes",
        info: "Only keys listed in the profile are compared. Others keep their snapshot values. Nothing is applied.",
        replacement:
            "Preview only. In the selected modes, omitted keys return to defaults. An empty section ({}) resets all configurable keys. Fn and unnamed slots stay unchanged.",
        missing: (section) =>
            `The profile needs a “${section}” map for this selection. Choose another mode or merge instead.`,
        protected: (section) =>
            `Cannot replace Fn in “${section}”. Check the profile.`,
        unchanged: "Not selected · kept as in snapshot",
        defaultValue: "default",
        result: "Result",
        convention: "Bracket IDs",
        automatic: "Use file setting; ask if unclear",
        old: "Old Nupsi",
        literal: "Literal IDs",
        ambiguous:
            "Choose how the profile names the physical bracket keys, then compare again.",
        compare: "Compare files",
        close: "Close",
        windows: "Windows",
        mac: "Mac",
        empty: "No changes",
        pending: "Checking files…",
        failed: "Could not compare files. Check the snapshot and YAML format.",
        labels: ["Key (slot)", "In snapshot", "In profile"],
    },
    ru: {
        open: "Предпросмотр изменений",
        snapshot: "Снимок раскладок (.json)",
        profile: "Сохранённый профиль (.yaml или .yml)",
        strategy: "Способ сравнения",
        merge: "Объединение · обе раскладки",
        replaceWin: "Замена · только Windows",
        replaceMac: "Замена · только Mac",
        replaceBoth: "Замена · обе раскладки",
        info: "Сравниваются только клавиши из профиля. Остальные остаются как в снимке. Настройки не применяются.",
        replacement:
            "Только предпросмотр. В выбранных раскладках пропущенные клавиши вернутся к значениям по умолчанию. Пустой раздел ({}) сбросит все настраиваемые клавиши. Fn и безымянные позиции не изменятся.",
        missing: (section) =>
            `В профиле нужен раздел «${section}» с назначениями. Выбери другую раскладку или объединение.`,
        protected: (section) =>
            `Нельзя заменить Fn в разделе «${section}». Проверь профиль.`,
        unchanged: "Не выбрана · остаётся как в снимке",
        defaultValue: "по умолчанию",
        result: "Результат",
        convention: "Обозначения скобок",
        automatic: "Как в файле; спросить при неоднозначности",
        old: "Старый Nupsi",
        literal: "Буквальные обозначения",
        ambiguous:
            "Выбери, как в профиле названы физические клавиши со скобками, и повтори сравнение.",
        compare: "Сравнить файлы",
        close: "Закрыть",
        windows: "Windows",
        mac: "Mac",
        empty: "Нет изменений",
        pending: "Проверяю файлы…",
        failed: "Не удалось сравнить файлы. Проверь формат снимка и YAML.",
        labels: ["Клавиша (позиция)", "В снимке", "В профиле"],
    },
};

function isRussian() {
    return navigator.language?.toLowerCase().startsWith("ru");
}

function previewLabels() {
    return isRussian() ? compareWords.ru : compareWords.en;
}

const resetWords = {
    en: {
        clear: "Remove remap",
        undo: "Undo removal",
        help: "Removes only this local override. Merge keeps the value from the saved snapshot.",
        removed:
            "Override removed. In Merge this key stays as in the snapshot.",
    },
    ru: {
        clear: "Снять переназначение",
        undo: "Вернуть переназначение",
        help: "Удаляет только это назначение из черновика. При объединении останется значение из сохранённого снимка.",
        removed:
            "Назначение удалено. При объединении клавиша останется как в снимке.",
    },
};

const previewKeyLabels = {
    none: "Unassigned",
    esc: "Esc",
    enter: "Enter",
    capslock: "Caps Lock",
    numlock: "Num Lock",
    scrolllock: "Scroll Lock",
    pausebreak: "Pause / Break",
    sysrq: "Print Screen",
    ins: "Insert",
    del: "Delete",
    pgup: "Page Up",
    pgdn: "Page Down",
    up: "Up Arrow",
    down: "Down Arrow",
    left: "Left Arrow",
    right: "Right Arrow",
    lbracket: "[",
    rbracket: "]",
    screenshot: "Screenshot",
    missioncontrol: "Mission Control",
    launchpad: "Launchpad",
    brightnessdown: "Brightness Down",
    brightnessup: "Brightness Up",
    backlightdown: "Backlight Down",
    backlightup: "Backlight Up",
    backlighteffectdown: "Previous Backlight Effect",
    backlighteffectup: "Next Backlight Effect",
    backlightcolordown: "Previous Backlight Color",
    backlightcolorup: "Next Backlight Color",
    volumedown: "Volume Down",
    volumeup: "Volume Up",
    playpause: "Play / Pause",
    fnspace: "Fn + Space",
    numpad_div: "Numpad /",
    numpad_mul: "Numpad *",
    numpad_sub: "Numpad -",
    numpad_add: "Numpad +",
};

function formatPreviewKey(key, mode) {
    if (Object.hasOwn(previewKeyLabels, key)) return previewKeyLabels[key];
    const side = /^([lr])(ctrl|shift|alt|meta)$/.exec(key);
    if (side) {
        const label =
            side[2] === "meta"
                ? mode === "mac"
                    ? "Cmd"
                    : "Win"
                : modifiers[side[2]].winLabel;
        return (side[1] === "l" ? "Left " : "Right ") + label;
    }
    if (/^num[0-9]$/.test(key)) return key.slice(3);
    if (/^numpad[0-9]$/.test(key)) return "Numpad " + key.slice(6);
    if (/^[a-z]$|^f[0-9]+$/.test(key)) return key.toUpperCase();
    if (key.startsWith("fn_"))
        return "Fn + " + formatPreviewKey(key.slice(3), mode);
    return key
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
}

/** Format for the row's keymap, not the live editor's selected mode. */
function formatPreviewWord(word, mode) {
    const entry = bridge.describeAir75Word(word);
    if (Object.hasOwn(entry, "raw")) return formatRemapEntry(entry);
    const metaLabel = mode === "mac" ? "Cmd" : "Win";
    const mods = (entry.modifiers ?? []).map((id) =>
        id === "meta" ? metaLabel : (modifiers[id]?.winLabel ?? id),
    );
    return [...mods, formatPreviewKey(entry.key, mode)].join(" + ");
}

function renderProfilePreview(container, changes, labels, strategy) {
    container.textContent = "";
    for (const [mode, title] of [
        ["win", labels.windows],
        ["mac", labels.mac],
    ]) {
        container.appendChild(
            n("h4", (h) => {
                h.textContent = `${title} (${changes[mode].length})`;
            }),
        );
        if (!changes[mode].length) {
            const skipped =
                strategy === (mode === "mac" ? "replace-win" : "replace-mac");
            container.appendChild(
                n(
                    "p",
                    (p) =>
                        (p.textContent = skipped
                            ? labels.unchanged
                            : labels.empty),
                ),
            );
            continue;
        }
        const table = n("table", (table) => {
            table.className = "snapshot-preview-table";
            table.setAttribute("aria-label", title);
        });
        const head = n("thead", () => {});
        const header = n("tr", () => {});
        const headers = [...labels.labels];
        if (strategy !== "merge") headers[2] = labels.result;
        for (const title of headers) {
            header.appendChild(
                n("th", (th) => {
                    th.scope = "col";
                    th.textContent = title;
                }),
            );
        }
        head.appendChild(header);
        table.appendChild(head);
        const body = n("tbody", () => {});
        for (const {
            physicalKey,
            index,
            before,
            after,
            fromDefault,
        } of changes[mode]) {
            body.appendChild(
                n("tr", (row) => {
                    for (const value of [
                        `${formatPreviewKey(physicalKey, mode)} (${index})`,
                        formatPreviewWord(before, mode),
                        formatPreviewWord(after, mode) +
                            (fromDefault ? ` (${labels.defaultValue})` : ""),
                    ]) {
                        row.appendChild(
                            n("td", (td) => (td.textContent = value)),
                        );
                    }
                }),
            );
        }
        table.appendChild(body);
        container.appendChild(table);
    }
}

function openProfilePreview() {
    const labels = previewLabels();
    let revision = 0;
    modal((card, close) => {
        card.classList.add("snapshot-preview");
        card.appendChild(n("h3", (h) => (h.textContent = labels.open)));

        const results = n("div", (node) => {
            node.className = "snapshot-preview-results";
            node.setAttribute("aria-live", "polite");
        });
        const reset = () => {
            revision++;
            results.textContent = "";
        };
        const field = (title, control) => {
            card.appendChild(
                n("label", (label) => {
                    label.className = "snapshot-preview-field";
                    label.append(document.createTextNode(title), control);
                }),
            );
            control.onchange = reset;
            return control;
        };
        const file = (title, accept) =>
            field(
                title,
                n("input", (input) => {
                    input.type = "file";
                    input.accept = accept;
                }),
            );
        const snapshot = file(labels.snapshot, ".json");
        const profile = file(labels.profile, ".yml,.yaml");
        const menu = (title, options) =>
            field(
                title,
                n("select", (select) => {
                    for (const [value, label] of options) {
                        select.appendChild(
                            n("option", (option) => {
                                option.value = value;
                                option.textContent = label;
                            }),
                        );
                    }
                }),
            );
        const brackets = menu(labels.convention, [
            ["", labels.automatic],
            ["nupsi-legacy", labels.old],
            ["literal", labels.literal],
        ]);
        const strategy = menu(labels.strategy, [
            ["merge", labels.merge],
            ["replace-win", labels.replaceWin],
            ["replace-mac", labels.replaceMac],
            ["replace-both", labels.replaceBoth],
        ]);
        const explanation = n("p", (p) => {
            p.id = "preview-policy";
            p.setAttribute("aria-live", "polite");
        });
        card.appendChild(explanation);
        strategy.setAttribute("aria-describedby", explanation.id);
        strategy.onchange = () => {
            reset();
            explanation.textContent =
                strategy.value === "merge" ? labels.info : labels.replacement;
        };
        // Don't carry replacement intent over to a different pair of files.
        const startMerged = () => {
            strategy.value = "merge";
            strategy.onchange();
        };
        snapshot.onchange = profile.onchange = startMerged;
        startMerged();
        card.appendChild(
            button(labels.compare, async () => {
                const token = ++revision;
                const snapshotFile = snapshot.files?.[0];
                const profileFile = profile.files?.[0];
                if (!snapshotFile || !profileFile) {
                    results.textContent = `${labels.snapshot} + ${labels.profile}`;
                    return;
                }
                results.textContent = labels.pending;
                const choice = brackets.value || undefined;
                const comparison = strategy.value;
                try {
                    const [snapshotText, profileText] = await Promise.all([
                        snapshotFile.text(),
                        profileFile.text(),
                    ]);
                    const changes = await bridge.compareProfileFiles(
                        snapshotText,
                        profileText,
                        choice,
                        comparison,
                    );
                    if (revision === token)
                        renderProfilePreview(
                            results,
                            changes,
                            labels,
                            comparison,
                        );
                } catch (err) {
                    if (revision !== token) return;
                    if (err instanceof bridge.ReplacementError) {
                        results.textContent = labels[err.reason](err.section);
                        return;
                    }
                    results.textContent =
                        err instanceof bridge.AmbiguousBracketsError
                            ? labels.ambiguous
                            : `${labels.failed} ${err.message}`;
                }
            }),
        );
        card.appendChild(
            button(labels.close, () => {
                revision++;
                close();
            }),
        );
        card.appendChild(results);
    });
}

const diagnosticWords = {
    en: {
        open: "Read diagnostics",
        start: "Run four reads",
        startBoth: "Run eight reads",
        both: "Compare both orders in one run (8 reads)",
        close: "Close",
        copy: "Copy report",
        copied: "Report copied.",
        select: "Select and copy the report text.",
        pending: "Reading…",
        stale: "The keyboard changed or disconnected. No diagnostic started.",
        success: "Finished. Only the sanitized report below can be copied.",
        report: "Sanitized read diagnostic report",
        intro: "Sends read requests to one wired Air75. Close this window to stop further requests. No settings are written.",
        startMac: "Start with Mac",
        order: "Request order:",
        limits: "Identical letters group matching results within this report only. They do not prove the response mode or freshness. A report contains no keymaps, raw header bytes or device identifiers.",
        errors: {
            "not-connected": "No keyboard selected.",
            "busy": "Another keyboard read is in progress.",
            "session-ended": "The keyboard changed or disconnected.",
            "read-failed": "A keyboard read failed.",
            "invalid-frame":
                "The response had an unexpected length or report ID.",
        },
    },
    ru: {
        open: "Диагностика чтения",
        start: "Запустить 4 чтения",
        startBoth: "Запустить 8 чтений",
        both: "Сравнить оба порядка за один прогон (8 чтений)",
        close: "Закрыть",
        copy: "Скопировать отчёт",
        copied: "Отчёт скопирован.",
        select: "Выдели и скопируй текст отчёта.",
        pending: "Читаю раскладки…",
        stale: "Клавиатура отключилась или сменилась. Диагностика не запущена.",
        success: "Готово. Ниже отчёт, которым можно поделиться.",
        report: "Обезличенный отчёт диагностики чтения",
        intro: "Запросы на чтение к одной проводной Air75. Закрой окно, чтобы остановить новые запросы. Настройки не записываются.",
        startMac: "Начать с Mac",
        order: "Порядок запросов:",
        limits: "Одинаковые буквы обозначают совпадения только внутри этого отчёта. Они не подтверждают режим или свежесть ответа. В отчёте нет раскладок, сырых заголовков и идентификаторов устройства.",
        errors: {
            "not-connected": "Клавиатура не выбрана.",
            "busy": "Уже выполняется другое чтение клавиатуры.",
            "session-ended": "Клавиатура отключилась или сменилась.",
            "read-failed": "Не удалось прочитать ответ клавиатуры.",
            "invalid-frame":
                "Ответ имеет неожиданную длину или номер отчёта HID.",
        },
    },
};

function diagnosticLabels() {
    return isRussian() ? diagnosticWords.ru : diagnosticWords.en;
}

function openReadDiagnostics() {
    const labels = diagnosticLabels();
    const session = bridge.currentSession();
    const controller = new AbortController();
    modal(
        (card, close) => {
            card.appendChild(n("h3", (h) => (h.textContent = labels.open)));
            for (const message of [labels.intro, labels.limits]) {
                card.appendChild(n("p", (p) => (p.textContent = message)));
            }
            const startMac = n("input", (input) => {
                input.type = "checkbox";
                input.id = "read-diagnostic-start-mac";
                input.checked = false;
            });
            card.appendChild(
                n("label", (label) => {
                    label.append(
                        startMac,
                        document.createTextNode(labels.startMac),
                    );
                }),
            );
            const both = n("input", (input) => {
                input.type = "checkbox";
                input.id = "read-diagnostic-both";
                input.checked = false;
            });
            card.appendChild(
                n("div", (row) => {
                    row.appendChild(
                        n("label", (label) => {
                            label.append(
                                both,
                                document.createTextNode(labels.both),
                            );
                        }),
                    );
                }),
            );
            const sequence = () =>
                both.checked ? "both" : startMac.checked ? "mac" : "win";
            const order = n("p", (p) => {
                p.setAttribute("aria-live", "polite");
            });
            card.appendChild(order);
            const status = n("p", (p) => {
                p.setAttribute("role", "status");
            });
            const run = button(labels.start, async () => {
                if (run.disabled || controller.signal.aborted) return;
                run.disabled = true;
                startMac.disabled = true;
                both.disabled = true;
                if (
                    session !== bridge.currentSession() ||
                    window.keyboardInfo === null
                ) {
                    status.textContent = labels.stale;
                    return;
                }
                status.textContent = labels.pending;
                const result = await bridge.diagnoseReads(
                    controller.signal,
                    sequence(),
                );
                if (controller.signal.aborted) return;
                status.textContent = result.error
                    ? labels.errors[result.error]
                    : labels.success;
                const report = JSON.stringify(result, null, 2);
                const field = n("textarea", (area) => {
                    area.className = "read-diagnostic-report";
                    area.setAttribute("aria-label", labels.report);
                    area.readOnly = true;
                    area.rows = 10;
                    area.value = report;
                });
                card.appendChild(field);
                card.appendChild(
                    button(labels.copy, async () => {
                        if (controller.signal.aborted) return;
                        try {
                            await navigator.clipboard.writeText(report);
                            if (!controller.signal.aborted)
                                status.textContent = labels.copied;
                        } catch {
                            if (controller.signal.aborted) return;
                            field.select();
                            status.textContent = labels.select;
                        }
                    }),
                );
            });
            const updateSelection = () => {
                if (run.disabled) return;
                startMac.disabled = both.checked;
                order.textContent =
                    labels.order +
                    " " +
                    bridge
                        .diagnosticOrder(sequence())
                        .map((mode) => (mode === "mac" ? "Mac" : "Windows"))
                        .join(" → ");
                run.innerHTML = both.checked ? labels.startBoth : labels.start;
            };
            both.onchange = startMac.onchange = updateSelection;
            updateSelection();
            card.appendChild(run);
            card.appendChild(button(labels.close, close));
            card.appendChild(status);
        },
        () => controller.abort(),
    );
}

function downloadText(filename, string, type) {
    let blob = new Blob([string], { type });
    let anchor = n("a", (e) => {
        e.href = URL.createObjectURL(blob);
        e.download = filename;
    });
    anchor.click();
    // Revoking synchronously can abort the download in some browsers; give
    // it a moment to start first.
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function saveConfigFile() {
    downloadYaml("nuphy-legacy.yml", window.config.marshall());
}

async function exportRemaps() {
    if (window.keyboardInfo === null) {
        toast("Connect a keyboard first.", "warning");
        return;
    }
    const token = bridge.currentSession();
    try {
        let current = await bridge.readCurrentRemaps();
        if (token !== bridge.currentSession()) return;
        if (current === null) {
            toast("The keyboard was unplugged.", "warning");
            return;
        }
        let kind = window.keyboardInfo.kind.toLowerCase();
        let date = new Date().toISOString().slice(0, 10);
        downloadYaml(`${kind}-remaps-${date}.yml`, current);
        toast(
            "Exported named remaps only. This file may omit settings and cannot restore lighting.",
            "warning",
            8000,
        );
    } catch (err) {
        if (token === bridge.currentSession())
            showErrorPanel("Export failed", err.message);
    }
}

// --- rendering ----------------------------------------------------------

function segmented(options, current, onSelect) {
    return n("div", (seg) => {
        seg.className = "segmented";
        for (let [value, label] of options) {
            seg.appendChild(
                button(
                    label,
                    () => {
                        if (value !== current) {
                            onSelect(value);
                        }
                    },
                    value === current ? "seg-item active" : "seg-item",
                ),
            );
        }
    });
}

function renderStatus() {
    let pill = g(".status-pill");
    pill.innerHTML = "";
    let connected = window.keyboardInfo !== null;
    pill.className = connected ? "status-pill connected" : "status-pill";
    pill.appendChild(n("span", (dot) => (dot.className = "status-dot")));
    pill.appendChild(
        n("span", (label) => {
            label.innerHTML = connected
                ? window.keyboardInfo.kind
                : "Not connected";
        }),
    );
}

function renderOnboarding() {
    let container = g(".onboarding");
    container.innerHTML = "";
    let supported = bridge.isSupported();
    container.appendChild(
        n("div", (card) => {
            card.className = "onboarding-card card";
            card.appendChild(
                n("div", (e) => (e.className = "onboarding-logo")),
            );
            card.appendChild(
                n("h2", (h) => {
                    h.innerHTML = supported
                        ? "Connect your Air75 V1"
                        : "Offline snapshot check";
                }),
            );
            card.appendChild(
                n("p", (p) => {
                    p.className = "onboarding-text";
                    p.innerHTML = supported
                        ? "Check a keymap snapshot offline or connect over USB to read keymaps and edit local profiles. Writes are disabled."
                        : "Check a snapshot without a keyboard. Connecting a keyboard requires a browser with WebHID.";
                }),
            );
            card.appendChild(button("Check snapshot", pickSnapshot));
            card.appendChild(button(previewLabels().open, openProfilePreview));
            if (supported) {
                card.appendChild(
                    button(
                        "Connect keyboard",
                        connectKeyboard,
                        "button primary large",
                    ),
                );
                card.appendChild(
                    n("p", (p) => {
                        p.className = "onboarding-note";
                        p.innerHTML =
                            "YAML exports may omit settings. They are not full backups.";
                    }),
                );
            }
            card.appendChild(
                n("p", (p) => {
                    p.className = "onboarding-credit";
                    p.appendChild(
                        document.createTextNode(
                            "Unofficial project. NuPhy Legacy is based on Nupsi by Antoine Pelletier, derived from ",
                        ),
                    );
                    p.appendChild(
                        n("a", (a) => {
                            a.href = "https://github.com/donn/nudelta";
                            a.target = "_blank";
                            a.rel = "noopener noreferrer";
                            a.textContent = "Nudelta";
                        }),
                    );
                    p.appendChild(
                        document.createTextNode(" by Mohamed Gaber."),
                    );
                }),
            );
        }),
    );
}

function renderToolbar() {
    let toolbar = g(".toolbar");
    toolbar.innerHTML = "";

    toolbar.appendChild(
        n("div", (group) => {
            group.className = "toolbar-group";
            group.appendChild(
                n("span", (l) => {
                    l.className = "toolbar-label";
                    l.innerHTML = "Editing";
                }),
            );
            group.appendChild(
                segmented(
                    [
                        ["win", "Windows"],
                        ["mac", "Mac"],
                    ],
                    window.mode,
                    (value) => {
                        window.mode = value;
                        window.currentKey = null;
                        render();
                    },
                ),
            );
        }),
    );

    toolbar.appendChild(
        n("div", (group) => {
            group.className = "toolbar-group toolbar-actions";
            group.appendChild(button("Presets", openPresetsPanel));
            group.appendChild(button("Lighting", openLightingPanel));
            group.appendChild(button("Open", pickConfigFile));
            group.appendChild(button("Save", saveConfigFile));
            group.appendChild(button("Export remaps", exportRemaps));
            group.appendChild(button("Export snapshot", exportSnapshot));
            group.appendChild(
                button(diagnosticLabels().open, openReadDiagnostics),
            );
            group.appendChild(button("Check snapshot", pickSnapshot));
            group.appendChild(button(previewLabels().open, openProfilePreview));
        }),
    );
}

/** Remappable key IDs of one keymap, including the Fn layer. */
function layoutKeyIDs(kind, mode) {
    let ids = new Set();
    for (let row of keyboards[kind].getLayout(mode)) {
        for (let key of row) {
            if (!key.remappable) {
                continue;
            }
            ids.add(key.id);
            if (key.altID) {
                ids.add(key.altID);
            }
        }
    }
    return ids;
}

function openPresetsPanel() {
    if (window.keyboardInfo === null) {
        toast("Connect a keyboard first.", "warning");
        return;
    }
    let groups = usableGroups(PRESET_GROUPS, {
        keys: layoutKeyIDs(window.keyboardInfo.kind, "win"),
        mackeys: layoutKeyIDs(window.keyboardInfo.kind, "mac"),
    });

    let body;
    // Rebuilt after every click: applying a preset can change which option is
    // active in *other* groups too (they can share keys).
    let renderGroups = () => {
        body.innerHTML = "";
        let config = window.config.marshall();
        for (let group of groups) {
            let active = activeOptionID(group, config);
            let activeOption = group.options.find(
                (option) => option.id === active,
            );
            body.appendChild(
                n("div", (section) => {
                    section.className = "preset-group";
                    section.appendChild(
                        n("label", (l) => (l.textContent = group.label)),
                    );
                    section.appendChild(
                        n("p", (p) => {
                            p.className = "preset-hint";
                            p.textContent = group.hint;
                        }),
                    );
                    section.appendChild(
                        n("div", (grid) => {
                            grid.className = "preset-options";
                            for (let option of group.options) {
                                grid.appendChild(
                                    n("button", (item) => {
                                        item.type = "button";
                                        item.className =
                                            option.id === active
                                                ? "preset-option selected"
                                                : "preset-option";
                                        item.textContent = option.label;
                                        item.onclick = () => {
                                            applyPreset(group, option.id);
                                            renderGroups();
                                        };
                                    }),
                                );
                            }
                        }),
                    );
                    section.appendChild(
                        n("p", (p) => {
                            p.className = "preset-detail";
                            p.textContent = activeOption
                                ? activeOption.hint
                                : "Custom — these keys are mapped by hand, pick an option to replace that.";
                        }),
                    );
                }),
            );
        }
    };

    let overlay = modal((card, close) => {
        card.appendChild(n("h3", (h) => (h.textContent = "Presets")));
        card.appendChild(
            n("p", (p) => {
                p.className = "lighting-note";
                p.textContent =
                    "Presets edit your local Windows and Mac keymaps. Save a YAML file to keep your changes.";
            }),
        );
        card.appendChild(
            n("div", (e) => {
                body = e;
            }),
        );
        card.appendChild(
            n("p", (buttons) => {
                buttons.className = "modal-buttons";
                buttons.appendChild(button("Close", close));
            }),
        );
    });

    renderGroups();
    return overlay;
}

function applyPreset(group, optionID) {
    window.config.unmarshall(
        applyOption(window.config.marshall(), group, optionID),
    );
    // The editor below may be showing a key this preset just rewrote.
    window.currentKey = null;
    render();
}

function openLightingPanel() {
    if (window.keyboardInfo === null) {
        toast("Connect a keyboard first.", "warning");
        return;
    }
    let selectedEffectId = LIGHTING_EFFECTS[0].id;
    let overlay = modal((card, close) => {
        card.appendChild(n("h3", (h) => (h.textContent = "Backlight")));
        card.appendChild(
            n("p", (p) => {
                p.className = "lighting-note";
                p.textContent =
                    "Experimental settings. Lighting writes are disabled.";
            }),
        );
        let colorRow;
        let usesColor = (id) =>
            LIGHTING_EFFECTS.find((fx) => fx.id === id)?.color ?? true;
        // Effect chips (a plain grid, not a native <select> — that scrolls
        // oddly on hover with this many options).
        card.appendChild(
            n("div", (section) => {
                section.className = "lighting-effect-section";
                section.appendChild(
                    n("label", (l) => (l.textContent = "Effect")),
                );
                section.appendChild(
                    n("div", (grid) => {
                        grid.className = "effect-grid";
                        for (let fx of LIGHTING_EFFECTS) {
                            grid.appendChild(
                                n("button", (item) => {
                                    item.type = "button";
                                    item.className =
                                        fx.id === selectedEffectId
                                            ? "effect-item selected"
                                            : "effect-item";
                                    item.textContent = fx.name;
                                    item.onclick = () => {
                                        selectedEffectId = fx.id;
                                        for (let c of grid.children) {
                                            c.classList.remove("selected");
                                        }
                                        item.classList.add("selected");
                                        // Rainbow / multi-colour effects ignore
                                        // the chosen colour.
                                        colorRow.style.display = usesColor(
                                            fx.id,
                                        )
                                            ? ""
                                            : "none";
                                    };
                                }),
                            );
                        }
                    }),
                );
            }),
        );
        card.appendChild(
            n("div", (row) => {
                colorRow = row;
                row.className = "lighting-row";
                row.appendChild(n("label", (l) => (l.textContent = "Colour")));
                row.appendChild(
                    n("input", (e) => {
                        e.setAttribute("type", "color");
                        e.className = "lighting-color";
                        e.value = "#ff0000";
                    }),
                );
            }),
        );
        // Sync the colour row to the initially-selected effect.
        colorRow.style.display = usesColor(selectedEffectId) ? "" : "none";
        card.appendChild(
            n("p", (buttons) => {
                buttons.className = "modal-buttons";
                buttons.appendChild(button("Close", close));
                buttons.appendChild(disabledWriteButton("Apply"));
            }),
        );
    });
    return overlay;
}

function renderKeyboard() {
    let keyboard = keyboards[window.keyboardInfo.kind];
    let container = g(".keyboard-container");
    let remap = window.config.getRemap(window.mode);
    container.innerHTML = "";
    container.appendChild(
        n("div", (e) => {
            e.className = "keyboard card";
            let layout = keyboard.getLayout(window.mode);
            for (let currentRow in layout) {
                currentRow = Number(currentRow);
                let row = layout[currentRow];
                let currentColumn = 1;
                for (let key of row) {
                    e.appendChild(
                        n("div", (e) => {
                            e.id = key.id;
                            let width = key.width * 4;
                            let color = `var(--${key.color})`;
                            let labelColor =
                                key.color == "white"
                                    ? "var(--gray)"
                                    : "var(--white)";
                            let className = "key";
                            let remapEntry =
                                remap[key.id] ??
                                (key.altID ? remap[key.altID] : null);
                            if (remapEntry ?? false) {
                                className += " modified";
                            }
                            if (
                                window.currentKey &&
                                window.currentKey.id === key.id
                            ) {
                                className += " selected";
                            }
                            if (key.altLabel) {
                                className += " altlabel";
                            }
                            e.className = className;
                            e.style = `
                                background-color: ${color};
                                grid-column-start: ${currentColumn};
                                grid-column-end: ${currentColumn + width};
                                grid-row-start: ${currentRow + 1};
                                grid-row-end: ${currentRow + 1};
                                ${e.id == "__spacer" ? "display: none;" : ""}
                            `;
                            e.onclick = onClickKey;
                            e.setAttribute("data", JSON.stringify(key));
                            currentColumn += width;
                            e.appendChild(
                                n("span", (e) => {
                                    e.style = `text-shadow: 0 0 0 ${labelColor};`;
                                    e.innerHTML = key.altLabel
                                        ? `${key.altLabel} <br /> ${key.label}`
                                        : key.label;
                                }),
                            );
                            if (remapEntry ?? false) {
                                let badgeText = formatRemapEntry(remapEntry);
                                e.title = `${key.name} → ${badgeText}`;
                                e.appendChild(
                                    n("span", (badge) => {
                                        badge.className = "remap-badge";
                                        // textContent: badgeText derives from
                                        // the (possibly loaded) config.
                                        badge.textContent = `→ ${badgeText}`;
                                    }),
                                );
                            }
                        }),
                    );
                }
            }
        }),
    );

    g(".keyboard-caption").innerHTML =
        "Editing the <b>" +
        (window.mode === "mac" ? "Mac" : "Windows") +
        "</b> keymap — the one that's live depends on the keyboard's physical side switch.";
}

function renderKeyEditor(container, key, alt) {
    let remap = window.config.getRemap(window.mode);
    let id = alt ? key.altID : key.id;
    let name = alt ? key.altName : key.name;
    let defaultMapping = alt ? key.altDefaultMapping : key.defaultMapping;
    let defaultModifiers = alt ? key.altDefaultModifiers : key.defaultModifiers;

    let currentRemap = remap[id] ?? {};
    let currentModifiers = remap[id]
        ? (currentRemap.modifiers ?? [])
        : defaultModifiers;
    let isRaw = currentRemap.raw !== undefined && currentRemap.raw !== null;
    let value = currentRemap.key ?? defaultMapping;
    let rawLabel = isRaw
        ? `0x${currentRemap.raw.toString(16).padStart(8, "0")}`
        : null;

    container.appendChild(
        n("div", (row) => {
            row.className = "editor-row";
            row.appendChild(
                n("span", (l) => {
                    l.className = "editor-key-name";
                    l.innerHTML = name;
                }),
            );
            row.appendChild(
                n("span", (a) => {
                    a.className = "editor-arrow";
                    a.innerHTML = "→";
                }),
            );
            row.appendChild(
                n("button", (pickerButton) => {
                    pickerButton.id = alt
                        ? "keycode-selector-alt"
                        : "keycode-selector";
                    pickerButton.className = "keycode-picker-button";
                    if (isRaw) {
                        // Raw (unnameable) word: show the hex and remember it,
                        // with no named value. Picking a keycode replaces it.
                        pickerButton.classList.add("raw");
                        pickerButton.setAttribute("data-value", "");
                        pickerButton.setAttribute(
                            "data-raw",
                            String(currentRemap.raw),
                        );
                        pickerButton.textContent = rawLabel;
                        pickerButton.title =
                            "Raw value — choose a keycode to replace it";
                    } else {
                        pickerButton.setAttribute("data-value", value);
                        pickerButton.textContent = keycodeLabel(value);
                        pickerButton.title = "Choose a keycode";
                    }
                    pickerButton.onclick = () => openKeycodePicker(alt);
                }),
            );
            row.appendChild(
                n("button", (captureButton) => {
                    captureButton.className = "icon-button";
                    captureButton.innerHTML = "⌨";
                    captureButton.title = "Press a key to capture";
                    captureButton.onclick = () =>
                        startKeyCapture(alt, captureButton);
                }),
            );
            row.appendChild(
                n("div", (chips) => {
                    chips.className = "modifier-chips";
                    for (let modifierID of Object.keys(modifiers)) {
                        chips.appendChild(
                            n("button", (chip) => {
                                chip.id = alt
                                    ? `modifier-${modifierID}-alt`
                                    : `modifier-${modifierID}`;
                                chip.className =
                                    currentModifiers.indexOf(modifierID) !== -1
                                        ? "modifier-chip selected"
                                        : "modifier-chip";
                                chip.innerHTML = modifierLabel(modifierID);
                                chip.onclick = onClickModifier;
                            }),
                        );
                    }
                }),
            );
            if (key.remappable && id !== "fn") {
                row.appendChild(remapResetButton(key, id, name, alt));
            }
        }),
    );
}

function remapResetButton(key, id, name, alt) {
    const labels = isRussian() ? resetWords.ru : resetWords.en;
    const mode = window.mode;
    const session = bridge.currentSession();
    const removal = window.config.resetUndo;
    const canUndo = removal?.mode === mode && removal.id === id;
    const control = button(canUndo ? labels.undo : labels.clear, () => {
        if (
            window.keyboardInfo === null ||
            window.mode !== mode ||
            window.currentKey !== key ||
            bridge.currentSession() !== session
        )
            return;
        const changed = canUndo
            ? window.config.undoRemoval(removal)
            : window.config.removeOverride(mode, id);
        if (!changed) return;
        render();
        g(`#${control.id}`)?.focus?.();
    });
    control.id = alt ? "editor-reset-alt" : "editor-reset";
    control.disabled =
        !canUndo && !Object.hasOwn(window.config.getRemap(mode), id);
    control.title = canUndo ? labels.removed : labels.help;
    control.setAttribute(
        "aria-label",
        `${canUndo ? labels.undo : labels.clear}: ${name}`,
    );
    return control;
}

function renderEditor() {
    let container = g(".editor-container");
    container.innerHTML = "";
    let key = window.currentKey;
    let remappable = (key && key.remappable) || window.unsafe;

    if (!key) {
        container.appendChild(
            n("div", (e) => {
                e.className = "editor-hint card";
                e.innerHTML =
                    "Click a key to edit the local profile. Use <b>Save</b> to download your changes.";
            }),
        );
        return;
    }
    if (!remappable) {
        container.appendChild(
            n("div", (e) => {
                e.className = "editor-hint card";
                e.innerHTML = `The <b>${key.name}</b> key cannot be remapped.`;
            }),
        );
        return;
    }

    container.appendChild(
        n("div", (card) => {
            card.className = "editor-card card";
            renderKeyEditor(card, key, false);
            if (key.altID) {
                card.appendChild(
                    n("div", (d) => (d.className = "editor-divider")),
                );
                renderKeyEditor(card, key, true);
            }
            if (key.remappable) {
                const labels = isRussian() ? resetWords.ru : resetWords.en;
                const removal = window.config.resetUndo;
                const removedHere =
                    removal?.mode === window.mode &&
                    (removal.id === key.id || removal.id === key.altID);
                card.appendChild(
                    n("p", (p) => {
                        p.className = "editor-reset-note";
                        p.setAttribute("aria-live", "polite");
                        p.textContent = removedHere
                            ? labels.removed
                            : labels.help;
                    }),
                );
            }
        }),
    );
}

function renderActionBar() {
    let bar = g(".action-bar");
    bar.innerHTML = "";
    let count = computeDiff().length;

    bar.appendChild(
        n("span", (status) => {
            status.className = count > 0 ? "sync-status dirty" : "sync-status";
            status.innerHTML =
                count === 0
                    ? "Read-only · YAML exports may be incomplete"
                    : `Read-only · ${count} local change${count > 1 ? "s" : ""}`;
        }),
    );
    bar.appendChild(
        n("div", (group) => {
            group.className = "action-buttons";
            let revert = button("Revert", revertChanges);
            revert.disabled = count === 0;
            group.appendChild(revert);
            group.appendChild(disabledWriteButton("Write"));
        }),
    );
}

/** Master render: toggles onboarding vs workspace and repaints dynamic parts. */
function render() {
    // Any pending key-capture is tied to the editor being rebuilt here; cancel
    // it so a late keypress can't land on a different key (or a null one).
    if (window.captureCleanup) {
        window.captureCleanup();
    }
    let connected = window.keyboardInfo !== null;
    g(".onboarding").style.display = connected ? "none" : "flex";
    g(".workspace").style.display = connected ? "block" : "none";
    g(".action-bar").style.display = connected ? "flex" : "none";
    renderStatus();
    if (connected) {
        renderToolbar();
        renderKeyboard();
        renderEditor();
        renderActionBar();
    } else {
        renderOnboarding();
    }
}

// --- editing events -----------------------------------------------------

function setsEqual(lhs, rhs) {
    const diff = new Set(lhs);
    for (const elem of rhs) {
        if (diff.has(elem)) {
            diff.delete(elem);
        } else {
            diff.add(elem);
        }
    }
    return diff.size == 0;
}

function readEditorInto(
    remap,
    id,
    selectorID,
    modifierSuffix,
    defaultMapping,
    defaultModifiers,
) {
    let currentRemap = remap[id] ?? {};
    let selectorNode = g(`#${selectorID}`);
    let incomingID = selectorNode.getAttribute("data-value");
    let rawAttr = selectorNode.getAttribute("data-raw");
    // A raw value left untouched (no keycode chosen) is preserved as-is.
    if (rawAttr !== null && !incomingID) {
        remap[id] = { raw: Number(rawAttr) };
        return;
    }
    let incomingModifiers = new Set();
    for (let modifier of Object.keys(modifiers)) {
        let node = g(`#modifier-${modifier}${modifierSuffix}`);
        if (node && node.className.includes("selected")) {
            incomingModifiers.add(modifier);
        }
    }
    let modifiersEqual = setsEqual(
        incomingModifiers,
        new Set(defaultModifiers),
    );
    if (incomingID == defaultMapping && modifiersEqual) {
        delete remap[id];
    } else {
        // Choosing a keycode replaces a raw value; drop it so it doesn't win
        // in normalize/format/marshal (all of which check `raw` first).
        delete currentRemap.raw;
        currentRemap.key = incomingID;
        currentRemap.modifiers = [...incomingModifiers];
        // Only omit the field when there are truly no modifiers. Stripping it
        // whenever it merely equals the defaults dropped the modifiers from
        // the written keycode and produced phantom "unwritten change" diffs
        // for keys whose default mapping carries modifiers (e.g. screenshot).
        if (incomingModifiers.size === 0) {
            delete currentRemap.modifiers;
        }
        remap[id] = currentRemap;
    }
}

function updateKeymap() {
    let remap = window.config.getRemap(window.mode);
    let key = window.currentKey;

    readEditorInto(
        remap,
        key.id,
        "keycode-selector",
        "",
        key.defaultMapping,
        key.defaultModifiers,
    );
    if (key.altID) {
        readEditorInto(
            remap,
            key.altID,
            "keycode-selector-alt",
            "-alt",
            key.altDefaultMapping,
            key.altDefaultModifiers,
        );
    }
    window.config.setRemap(window.mode, remap);
    render();
}

function onClickModifier(event) {
    event.currentTarget.classList.toggle("selected");
    updateKeymap();
}

function onClickKey(event) {
    window.lastKey = window.currentKey;
    window.currentKey = JSON.parse(event.currentTarget.getAttribute("data"));
    if (window.lastKey && window.lastKey.id == window.currentKey.id) {
        window.clickCount += 1;
    } else {
        window.clickCount = 1;
    }
    if (!window.currentKey.remappable) {
        let remap = window.config.getRemap(window.mode);
        if (remap[window.currentKey.id]) {
            safetyOff(true);
        } else if (window.clickCount == 5) {
            safetyOff();
        }
    }
    render();
}

function safetyOff(silent = false) {
    if (!silent) {
        toast(
            "Advanced remapping enabled. If you remap Fn, this changes even your factory-reset shortcut — be careful!",
            "warning",
            8000,
        );
    }
    window.unsafe = true;
    render();
}

// --- keyboard test area -------------------------------------------------

// A scratch input to physically try out remaps. It shows what the OS
// actually receives (character + physical position) for the last key, which
// is the ground truth once a keymap is written to the keyboard.
function buildTestArea() {
    let readout;
    return n("div", (card) => {
        card.className = "test-area card";
        card.appendChild(
            n("div", (headerRow) => {
                headerRow.className = "test-header";
                headerRow.appendChild(
                    n("span", (l) => {
                        l.className = "test-label";
                        l.innerHTML = "Try your keyboard";
                    }),
                );
                headerRow.appendChild(
                    n("span", (hint) => {
                        hint.className = "test-hint";
                        hint.innerHTML =
                            "Type here to see current keyboard input. Local edits do not affect it.";
                    }),
                );
            }),
        );
        card.appendChild(
            n("textarea", (ta) => {
                ta.className = "test-input";
                ta.setAttribute("rows", "3");
                ta.setAttribute("placeholder", "Click here and type…");
                ta.setAttribute("spellcheck", "false");
                ta.onkeydown = (ev) => {
                    // Build with textContent: ev.key is arbitrary text.
                    readout.innerHTML = "";
                    readout.append(
                        document.createTextNode("character "),
                        n(
                            "b",
                            (b) =>
                                (b.textContent =
                                    ev.key === " " ? "space" : ev.key),
                        ),
                        document.createTextNode(" · physical position "),
                        n("b", (b) => (b.textContent = ev.code || "—")),
                    );
                };
            }),
        );
        card.appendChild(
            n("p", (e) => {
                readout = e;
                e.className = "test-readout";
                e.innerHTML = "Last key: —";
            }),
        );
    });
}

// --- bootstrap ----------------------------------------------------------

function main() {
    let app = g(".app");
    app.innerHTML = "";

    app.appendChild(
        n("header", (header) => {
            header.className = "app-header";
            header.appendChild(
                n("div", (brand) => {
                    brand.className = "brand";
                    brand.appendChild(
                        n("span", (mark) => {
                            mark.className = "brand-mark";
                            mark.textContent = "NL";
                        }),
                    );
                    brand.appendChild(
                        n("span", (title) => {
                            title.className = "brand-title";
                            title.textContent = "NuPhy Legacy · Unofficial";
                        }),
                    );
                }),
            );
            header.appendChild(
                n("div", (right) => {
                    right.className = "header-right";
                    right.appendChild(
                        n("a", (link) => {
                            link.className = "github-link";
                            link.href = "https://github.com/apelleti/nupsi";
                            link.target = "_blank";
                            link.rel = "noopener noreferrer";
                            link.title =
                                "View the upstream Nupsi project on GitHub";
                            link.textContent = "Upstream Nupsi";
                        }),
                    );
                    right.appendChild(
                        n("div", (pill) => (pill.className = "status-pill")),
                    );
                }),
            );
        }),
    );

    app.appendChild(n("div", (e) => (e.className = "onboarding")));

    app.appendChild(
        n("main", (workspace) => {
            workspace.className = "workspace";
            workspace.appendChild(n("div", (e) => (e.className = "toolbar")));
            workspace.appendChild(
                n("div", (e) => (e.className = "keyboard-container")),
            );
            workspace.appendChild(
                n("p", (e) => (e.className = "keyboard-caption")),
            );
            workspace.appendChild(
                n("div", (e) => (e.className = "editor-container")),
            );
            workspace.appendChild(buildTestArea());
        }),
    );

    app.appendChild(n("footer", (e) => (e.className = "action-bar")));

    // Offline snapshot checks must never trigger even previously granted reads.
    if (bridge.isSupported()) {
        navigator.hid.addEventListener("disconnect", (event) => {
            if (!bridge.disconnect(event.device)) return;
            window.config.resetUndo = null;
            window.keyboardInfo = null;
            render();
        });
    }
    render();
}

main();
