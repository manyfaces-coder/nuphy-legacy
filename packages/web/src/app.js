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
import "./editor.css";
import { installHelp } from "./contextHelp.js";

import { ConnectionAttempt } from "./connection.js";
import { LIGHTING_EFFECTS } from "@nuphy-legacy/core";
import * as bridge from "./bridge.js";
import edition from "./edition.js";
import keyboards from "./keyboards.js";
import { createAir75LandingView } from "./air75LandingView.js";
import modifiers from "./modifiers.js";
import {
    PRESET_GROUPS,
    activeOptionID,
    applyOption,
    usableGroups,
} from "./presets.js";
import { g, n } from "./tinydom.js";
import { air75GuideTitle, openAir75Guide } from "./air75Guide.js";
import {
    copy,
    effectLabelRu,
    fileProblem,
    keyboardProblem,
    connectionMessage,
} from "./workflowCopy.js";
import { presetCopy } from "./presetCopy.js";
import {
    applyDocumentLanguage,
    bindLanguage,
    language,
    languageSelect,
    localizedText,
} from "./uiLanguage.js";

// --- state --------------------------------------------------------------

class Config {
    constructor() {
        this.winRemap = {};
        this.macRemap = {};
        this.explicitEmpty = [];
        this.resetUndo = null;
    }
    getRemap(mode) {
        return Object.assign(
            {},
            mode === "mac" ? this.macRemap : this.winRemap,
        );
    }
    setRemap(mode, incoming) {
        edition?.invalidate();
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
    unmarshall(config, explicitEmpty = []) {
        edition?.invalidate();
        this.resetUndo = null;
        this.winRemap = config.keys ?? {};
        this.macRemap = config.mackeys ?? {};
        this.explicitEmpty = explicitEmpty;
    }
    marshall() {
        return { keys: this.winRemap, mackeys: this.macRemap };
    }
    profileForSave() {
        return Object.fromEntries(
            Object.entries(this.marshall()).filter(
                ([section, entries]) =>
                    Object.keys(entries).length > 0 ||
                    this.explicitEmpty.includes(section),
            ),
        );
    }
}

window.mode = "win";
window.keyboardInfo = null;
window.currentKey = null;
window.config = new Config();
// Named entries from the initial read, used to compare local edits.
window.deviceState = { keys: {}, mackeys: {} };
const keyTabStop = { win: null, mac: null };

function canEditKey(key) {
    return key?.remappable && key.id !== "fn" && key.id !== "__spacer";
}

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

function languageButton(getLabel, action, className) {
    const control = button("", action, className);
    return bindLanguage(control, (locale) => {
        control.textContent = getLabel(locale);
    });
}

function editorButton(en, ru, action, className) {
    return languageButton(
        (locale) => (locale === "ru" ? ru : en),
        action,
        className,
    );
}

function toastRegion() {
    let container = g(".toast-container");
    if (!container) {
        container = n("div", (e) => {
            e.className = "toast-container";
            e.setAttribute("role", "status");
            e.setAttribute("aria-live", "polite");
            e.setAttribute("aria-relevant", "additions text");
        });
        document.body.appendChild(container);
    }
    return container;
}

function toast(message, kind = "info", timeout = 4000) {
    toastRegion().appendChild(
        n("div", (e) => {
            e.className = `toast ${kind}`;
            if (Array.isArray(message)) localizedText(e, ...message);
            else e.textContent = message;
            setTimeout(() => e.remove(), timeout);
        }),
    );
}

let editorPanelSequence = 0;
// A menu item may have been folded or replaced while a file was read.
function returnToControl(opener, menu) {
    if (g("dialog[open]")) return;
    const usable = (el) =>
        el &&
        el.isConnected !== false &&
        el !== document.body &&
        el !== document.documentElement &&
        !el.disabled &&
        (!el.checkVisibility || el.checkVisibility());
    const current = opener?.id ? g("#" + opener.id) : null;
    const group = menu ? g("#" + menu) : null;
    for (const el of [
        current,
        opener,
        group,
        g(".landing-connect"),
        g("#editor-tools"),
        guideEntry,
        g("#app-language"),
    ]) {
        if (usable(el)) {
            el.focus({ preventScroll: true });
            return;
        }
    }
}

function containPanelTab(e, panel, heading) {
    if (e.key !== "Tab" || e.altKey || e.metaKey || e.ctrlKey) return;
    const controls = [
        ...panel.querySelectorAll(
            "button,input,select,textarea,a[href],[tabindex]",
        ),
    ].filter((el) => el.tabIndex >= 0 && !el.disabled && el.checkVisibility());
    if (!controls.length) return;
    const first = controls[0],
        last = controls.at(-1);
    if (e.shiftKey && [heading, first].includes(document.activeElement)) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
}

const sessionPanelCallbacks = new Set();
function modal(
    build,
    onDismiss,
    { opener = document.activeElement, onSessionEnd } = {},
) {
    const token = bridge.currentSession();
    const menu =
        opener
            ?.closest?.(".editor-menu-panel")
            ?.getAttribute("aria-labelledby") ||
        (opener?.id &&
        /^(editor-(import|check|export)|editor-save)/.test(opener.id)
            ? "editor-files"
            : null);
    const overlay = n("dialog", (e) => {
        e.className = "modal-overlay";
    });
    const sessionEnd = () => {
        if (token === bridge.currentSession()) return;
        if (onSessionEnd) onSessionEnd();
        else dismiss();
    };
    let closed = false;
    const dismiss = () => {
        if (closed) return;
        closed = true;
        sessionPanelCallbacks.delete(sessionEnd);
        overlay.close();
        overlay.remove();
        onDismiss?.();
        returnToControl(opener, menu);
    };
    const card = n("div", (e) => {
        e.className = "modal-card card";
    });
    const seq = ++editorPanelSequence;
    build(card, dismiss);
    const heading = card.querySelector?.("h3");
    if (heading) {
        heading.id = "editor-tool-title-" + seq;
        heading.tabIndex = -1;
        overlay.setAttribute("aria-labelledby", heading.id);
    }
    overlay.appendChild(card);
    overlay.oncancel = (e) => {
        e.preventDefault();
        dismiss();
    };
    overlay.onkeydown = (e) => containPanelTab(e, overlay, heading);
    let outside = false;
    overlay.onpointerdown = (e) => {
        outside = e.target === overlay && e.button === 0;
    };
    overlay.onpointercancel = () => {
        outside = false;
    };
    overlay.onclick = (e) => {
        if (outside && e.target === overlay) dismiss();
        outside = false;
    };
    document.body.appendChild(overlay);
    if (window.keyboardInfo !== null) sessionPanelCallbacks.add(sessionEnd);
    overlay.showModal();
    heading?.focus({ preventScroll: true });
    return overlay;
}

function showErrorPanel(title, detail, opener) {
    // Render trusted UI copy only, not raw parser or browser exceptions.
    modal(
        (card, close) => {
            card.appendChild(n("h3", (h) => localizedText(h, ...title)));
            card.appendChild(n("p", (p) => localizedText(p, ...detail)));
            card.appendChild(
                n("p", (row) => {
                    row.className = "modal-buttons";
                    row.appendChild(editorButton(...copy.close, close));
                }),
            );
        },
        undefined,
        { opener },
    );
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

let dismissKeycodePicker;

function openKeycodePicker(alt) {
    const selectorId = alt ? "#keycode-selector-alt" : "#keycode-selector";
    const selector = g(selectorId);
    if (
        !selector ||
        !canEditKey(window.currentKey) ||
        window.keyboardInfo === null
    )
        return;
    if (dismissKeycodePicker) return;
    window.captureCleanup?.();

    const keycodes = keyboards[window.keyboardInfo.kind].keycodes;
    const current = selector.getAttribute("data-value");
    const key = window.currentKey;
    const mode = window.mode;
    const session = bridge.currentSession();
    const isCurrent = () =>
        window.keyboardInfo !== null &&
        window.currentKey === key &&
        window.mode === mode &&
        bridge.currentSession() === session;

    const dialog = n("dialog", (node) => {
        node.className = "modal-card picker-card card";
        node.setAttribute("aria-labelledby", "keycode-picker-title");
        node.setAttribute("aria-describedby", "keycode-picker-help");
    });
    let dismissed = false;
    const restoreFocus = () => {
        if (isCurrent()) g(selectorId)?.focus({ preventScroll: true });
    };
    const dismiss = (restore = true) => {
        if (dismissed) return;
        dismissed = true;
        dismissKeycodePicker = undefined;
        dialog.close();
        dialog.remove();
        if (restore) restoreFocus();
    };
    dismissKeycodePicker = dismiss;
    const pick = (name) => {
        if (dismissed || !Object.hasOwn(keycodes, name)) return;
        if (!isCurrent() || g(selectorId) !== selector) {
            dismiss(false);
            return;
        }
        dismiss(false);
        editAssignment(alt, { key: name });
        restoreFocus();
    };
    dialog.onkeydown = (event) => {
        if (event.key === "Tab") {
            containPanelTab(event, dialog);
            return;
        }
        if (event.key !== "Escape" || event.isComposing) return;
        event.preventDefault();
        dismiss();
    };
    dialog.oncancel = (event) => {
        event.preventDefault();
        dismiss();
    };
    const outsideDialog = (event) => {
        if (event.target !== dialog) return false;
        const { left, right, top, bottom } = dialog.getBoundingClientRect();
        return (
            event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom
        );
    };
    let backdropPress = false;
    dialog.onpointerdown = (event) => {
        backdropPress = event.button === 0 && outsideDialog(event);
    };
    dialog.onpointercancel = () => {
        backdropPress = false;
    };
    dialog.onclick = (event) => {
        const shouldDismiss = backdropPress && outsideDialog(event);
        backdropPress = false;
        if (shouldDismiss) dismiss();
    };
    dialog.appendChild(
        n("h3", (title) => {
            title.id = "keycode-picker-title";
            localizedText(title, "Choose a keycode", "Выбрать код клавиши");
        }),
    );
    dialog.appendChild(
        n("p", (help) => {
            help.id = "keycode-picker-help";
            help.className = "picker-help";
            localizedText(
                help,
                "Search by name or code (e.g. Esc or 0x29000000). ↑/↓ to move, Enter to select, Esc to cancel.",
                "Ищи по названию или коду (Esc или 0x29000000). ↑/↓ — переход, Enter — выбор, Esc — отмена.",
            );
        }),
    );

    const results = [];
    let tabResult;
    const setTabResult = (item) => {
        if (tabResult) tabResult.tabIndex = -1;
        tabResult = item;
        item.tabIndex = 0;
    };
    const isPlainKey = (event) =>
        !event.isComposing &&
        !event.shiftKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey;
    const input = n("input", (field) => {
        field.className = "picker-search";
        field.type = "search";
        bindLanguage(field, (locale) => {
            field.placeholder =
                locale === "ru" ? "Поиск по кодам клавиш…" : "Search keycodes…";
            field.setAttribute(
                "aria-label",
                locale === "ru" ? "Поиск по кодам клавиш" : "Search keycodes",
            );
        });
        field.oninput = () => renderGroups(field.value);
        field.onkeydown = (event) => {
            if (!isPlainKey(event)) return;
            if (event.key === "Enter") {
                event.preventDefault();
                if (results[0]) pick(results[0].getAttribute("data-value"));
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const result =
                    event.key === "ArrowDown" ? results[0] : results.at(-1);
                result?.focus();
            }
        };
    });
    const groupsContainer = n("div", (node) => {
        node.className = "picker-groups";
    });
    function renderGroups(filter) {
        groupsContainer.textContent = "";
        results.length = 0;
        tabResult = undefined;
        const needle = filter.trim().toLowerCase();
        for (const group of groupKeycodes(keycodes)) {
            const names = group.names.filter(
                (name) =>
                    keycodeMatches(name, needle) ||
                    (needle !== "" &&
                        [
                            String(keycodes[name]),
                            keycodes[name].toString(16).padStart(8, "0"),
                            "0x" + keycodes[name].toString(16).padStart(8, "0"),
                        ].includes(needle)),
            );
            if (names.length === 0) continue;
            groupsContainer.appendChild(
                n("h4", (h) => {
                    const ru = {
                        "Letters": "Буквы",
                        "Numbers": "Цифры",
                        "Function keys": "Функциональные клавиши",
                        "Modifiers": "Модификаторы",
                        "Navigation & editing": "Навигация и редактирование",
                        "Punctuation": "Знаки препинания",
                        "Backlight": "Подсветка",
                        "Media & system": "Медиа и система",
                    };
                    localizedText(h, group.title, ru[group.title]);
                }),
            );
            groupsContainer.appendChild(
                n("div", (grid) => {
                    grid.className = "picker-grid";
                    for (const name of names) {
                        const item = n("button", (item) => {
                            item.type = "button";
                            item.className =
                                name === current
                                    ? "picker-item current"
                                    : "picker-item";
                            if (name === current)
                                item.setAttribute("aria-current", "true");
                            item.setAttribute("data-value", name);
                            item.textContent = keycodeLabel(name);
                            item.title =
                                "0x" +
                                keycodes[name].toString(16).padStart(8, "0");
                            item.tabIndex = -1;
                            item.onclick = () => pick(name);
                            item.onfocus = () => setTabResult(item);
                            item.onkeydown = (event) => {
                                if (!isPlainKey(event)) return;
                                const index = results.indexOf(item);
                                if (index < 0) return;
                                if (event.key === "ArrowDown") {
                                    event.preventDefault();
                                    results[index + 1]?.focus();
                                } else if (event.key === "ArrowUp") {
                                    event.preventDefault();
                                    (results[index - 1] ?? input).focus();
                                } else if (
                                    event.key === "Home" ||
                                    event.key === "End"
                                ) {
                                    event.preventDefault();
                                    (event.key === "Home"
                                        ? results[0]
                                        : results.at(-1)
                                    )?.focus();
                                }
                                // Native result buttons handle Enter and Space.
                            };
                        });
                        results.push(item);
                        grid.appendChild(item);
                    }
                }),
            );
        }
        if (results[0]) setTabResult(results[0]);
        empty.hidden = results.length !== 0;
        groupsContainer.scrollTop = 0;
    }

    const empty = n("p", (node) => {
        node.className = "picker-empty";
        node.setAttribute("role", "status");
        localizedText(
            node,
            "No keycode matches.",
            "Подходящих кодов клавиш нет.",
        );
    });
    dialog.appendChild(input);
    dialog.appendChild(groupsContainer);
    dialog.appendChild(empty);
    dialog.appendChild(
        n("p", (buttons) => {
            buttons.className = "modal-buttons";
            buttons.appendChild(
                editorButton("Cancel", "Отмена", () => dismiss()),
            );
        }),
    );
    renderGroups("");
    document.body.appendChild(dialog);
    dialog.showModal();
    input.focus();
}

function paintCapture(control, locale) {
    const listening = control.getAttribute("aria-pressed") === "true";
    control.textContent =
        locale === "ru"
            ? listening
                ? "Жду нажатия…"
                : "Нажать клавишу"
            : listening
              ? "Listening…"
              : "Press a key";
}

function startKeyCapture(alt, captureButton) {
    if (!canEditKey(window.currentKey) || window.keyboardInfo === null) return;
    if (window.captureCleanup) {
        window.captureCleanup();
    }
    // Mouse, keyboard and programmatic activation all get one explicit owner.
    // The selected keycap is also a valid focus target for grid-based capture.
    captureButton.focus({ preventScroll: true });
    const keycap = g("#" + window.currentKey.id);
    const owns = (target) =>
        target === captureButton || (keycap !== null && target === keycap);
    const leave = (event) => {
        if (!owns(event.target)) cleanup();
    };
    const leavingFocus = (event) => {
        if (!owns(event.relatedTarget)) cleanup();
    };
    const visibility = () => {
        if (document.hidden) cleanup();
    };
    const lifetime = new AbortController();
    captureButton.classList.add("listening");
    captureButton.setAttribute("aria-pressed", "true");
    paintCapture(captureButton, language());

    let timeoutID;
    let cleanup = () => {
        if (window.captureCleanup !== cleanup) return;
        lifetime.abort();
        document.removeEventListener("keydown", handler, true);
        clearTimeout(timeoutID);
        captureButton.classList.remove("listening");
        captureButton.setAttribute("aria-pressed", "false");
        paintCapture(captureButton, language());
        window.captureCleanup = null;
    };
    let pendingModifier = null;
    let handler = (ev) => {
        if (window.captureCleanup !== cleanup) return;
        if (
            !owns(ev.target) ||
            !owns(document.activeElement) ||
            document.hidden
        ) {
            cleanup();
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        // On a modifier press the next nonmodifier distinguishes a chord
        // from a standalone modifier. Releasing that modifier alone selects it.
        const isModifier = /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(
            ev.code,
        );
        if (isModifier && ev.type !== "keyup") {
            pendingModifier = ev.code;
            return;
        }
        cleanup();
        if (ev.code === "Escape" || ev.key === "Escape") return;
        let name = Object.hasOwn(CAPTURE_CODE_MAP, ev.code)
            ? CAPTURE_CODE_MAP[ev.code]
            : null;
        let selector = g(alt ? "#keycode-selector-alt" : "#keycode-selector");
        if (!name || !selector) {
            toast(
                [
                    "No mapping for this key.",
                    "Для этой клавиши нет назначения.",
                ],
                "warning",
            );
            return;
        }
        let keycodes = keyboards[window.keyboardInfo.kind].keycodes;
        if (!Object.hasOwn(keycodes, name)) {
            toast(
                [
                    "This code is not available on this keyboard.",
                    "Этот код недоступен для данной клавиатуры.",
                ],
                "warning",
            );
            return;
        }
        const held = Object.keys(modifiers).filter((id) => ev[id + "Key"]);
        // A bare captured output retains the visible chips, just like the picker.
        // A physically held chord supplies its own complete modifier set.
        editAssignment(alt, {
            key: name,
            ...(held.length ? { modifiers: held } : {}),
        });
        g(alt ? "#editor-capture-alt" : "#editor-capture")?.focus({
            preventScroll: true,
        });
        toast(
            [`Captured “${name}”.`, `Выбран код «${name}».`],
            "success",
            2000,
        );
    };
    window.captureCleanup = cleanup;
    const watch = { capture: true, signal: lifetime.signal };
    document.addEventListener("pointerdown", leave, watch);
    document.addEventListener("click", leave, watch);
    document.addEventListener("focusin", leave, watch);
    document.addEventListener("focusout", leavingFocus, watch);
    document.addEventListener("visibilitychange", visibility, watch);
    window.addEventListener("blur", cleanup, { signal: lifetime.signal });
    window.addEventListener("pagehide", cleanup, { signal: lifetime.signal });
    document.addEventListener(
        "keyup",
        (event) => {
            if (event.code === pendingModifier) handler(event);
        },
        watch,
    );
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

// Presentation follows the bridge session; it never starts or delays a HID operation.
const connectionLabels = {
    idle: ["Not connected", "Без подключения"],
    choosing: ["Choosing keyboard…", "Выбор клавиатуры…"],
    reading: ["Reading layout…", "Читаем раскладку…"],
    success: ["Layout loaded", "Раскладка загружена"],
    cancelled: ["No keyboard selected", "Клавиатура не выбрана"],
    error: ["Connection failed", "Ошибка подключения"],
    disconnected: ["Disconnected", "Связь прервана"],
};
const landingTitle = ["USB connection", "Подключение по USB"];
let phase = "idle";
let phaseTitle = landingTitle;
let phaseDetail;
let refreshLanding = () => {};
let activeAttempt = null;

let failure = null;
function setConnectionPhase(next, title = landingTitle, detail, report = null) {
    failure = report;
    phase = next;
    phaseTitle = title;
    phaseDetail = detail;
    refreshLanding(language());
}

// Both layouts have already been read before any visual dwell starts. Hidden
// tabs and canceled sessions skip it. Never wait on animationend or a frame.
function presentationHold(attempt, ms) {
    if (ms <= 0 || document.visibilityState !== "visible") return;
    return new Promise((resolve) => {
        const finish = () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", visibility);
            attempt.finishHold = null;
            resolve();
        };
        const visibility = () => {
            if (document.visibilityState !== "visible") finish();
        };
        const timer = setTimeout(finish, ms);
        attempt.finishHold = finish;
        document.addEventListener("visibilitychange", visibility);
    });
}

function showConnectionFailure(report) {
    const state =
        report.outcome === "cancelled"
            ? "cancelled"
            : report.reason === "disconnected"
              ? "disconnected"
              : "error";
    setConnectionPhase(
        state,
        state === "error" ? copy.keyboardError : landingTitle,
        undefined,
        report,
    );
}

async function connectKeyboard(event) {
    if (activeAttempt || window.keyboardInfo || event.currentTarget.disabled)
        return;
    event.currentTarget.disabled = true;
    // No await, timer, or render before the single user-gesture chooser.
    const trace = new ConnectionAttempt();
    const pending = bridge.connect(trace);
    const attempt = { trace, token: bridge.currentSession(), finishHold: null };
    activeAttempt = attempt;
    const owns = () =>
        activeAttempt === attempt && attempt.token === bridge.currentSession();
    setConnectionPhase("choosing");
    let info;
    try {
        info = await pending;
        if (!owns()) return;
        if (!info) {
            showConnectionFailure(trace.report());
            return;
        }
        setConnectionPhase("reading");
        const started = performance.now();
        trace.at("reservation");
        const current = await bridge.readCurrentRemaps(trace);
        if (!owns()) return;
        if (!current) {
            trace.fail("stale");
            throw new Error("No current keymaps.");
        }
        if (
            document.visibilityState === "visible" &&
            window.matchMedia?.("(prefers-reduced-motion: no-preference)")
                ?.matches
        ) {
            await presentationHold(
                attempt,
                360 - (performance.now() - started),
            );
        }
        if (!owns()) return;
        setConnectionPhase("success", landingTitle, [
            "Both layouts have been read. Opening the editor…",
            "Обе раскладки прочитаны. Открываем редактор…",
        ]);
        await presentationHold(attempt, 240);
        if (!owns()) return;
        trace.at("editor");
        // Publish device state and the matching draft together.
        window.keyboardInfo = info;
        window.currentKey = null;
        keyTabStop.win = keyTabStop.mac = null;
        window.deviceState = current;
        window.config.unmarshall(structuredClone(current));
        render();
    } catch (err) {
        if (!owns()) return;
        bridge.invalidateKeyboard();
        if (trace.stage === "editor") {
            window.keyboardInfo = null;
            window.deviceState = null;
            render();
        }
        showConnectionFailure(trace.report(err));
    } finally {
        // An old settlement may not unlock (or otherwise repaint) a newer attempt.
        if (activeAttempt === attempt) {
            activeAttempt = null;
            refreshLanding(language());
        }
    }
}

function disabledWriteButton(en, ru = en) {
    const control = button("", null, "button primary");
    control.disabled = true;
    return bindLanguage(control, (locale) => {
        control.textContent = locale === "ru" ? ru : en;
    });
}

function revertChanges() {
    if (
        computeDiff().length === 0 &&
        window.config.explicitEmpty.length === 0
    ) {
        return;
    }
    const session = bridge.currentSession();
    let open = true;
    modal(
        (card, close) => {
            card.appendChild(
                words("h3", "", "Undo all edits?", "Отменить все правки?"),
            );
            card.appendChild(
                words(
                    "p",
                    "",
                    ...(edition?.undoNote ?? [
                        "Both draft layouts will return to the start of this session. Your keyboard will stay unchanged.",
                        "Обе раскладки черновика вернутся к началу сеанса. Клавиатура не изменится.",
                    ]),
                ),
            );
            card.appendChild(
                n("p", (row) => {
                    row.className = "modal-buttons";
                    const cancel = editorButton(
                        "Keep editing",
                        "Продолжить редактирование",
                        close,
                    );
                    cancel.id = "editor-cancel-undo-all";
                    const confirm = editorButton(
                        "Undo all edits",
                        "Отменить все правки",
                        () => {
                            if (
                                !open ||
                                !window.keyboardInfo ||
                                bridge.currentSession() !== session
                            )
                                return;
                            close();
                            window.config.unmarshall(
                                structuredClone(window.deviceState),
                            );
                            window.currentKey = null;
                            toast(copy.reverted, "info", 2500);
                            render();
                            g("#editor-mode-" + window.mode)?.focus({
                                preventScroll: true,
                            });
                        },
                    );
                    confirm.id = "editor-confirm-undo-all";
                    row.append(cancel, confirm);
                }),
            );
        },
        () => {
            open = false;
        },
        { opener: g("#editor-undo-all") },
    );
}

function chooseBracketIds(onChoose, opener) {
    modal(
        (card, close) => {
            card.appendChild(
                n("h3", (h) =>
                    localizedText(
                        h,
                        "Which bracket keys did you mean?",
                        "Как обозначены клавиши со скобками?",
                    ),
                ),
            );
            card.appendChild(
                n("p", (p) => {
                    localizedText(
                        p,
                        "Older Air75 exports used rbracket for [ and lbracket for ]. Choose Old Nupsi to preserve those positions, or Literal IDs for lbracket = [ and rbracket = ].",
                        "В старых профилях Air75 код rbracket обозначал [, а lbracket — ]. Выбери «Старый Nupsi» для таких файлов или «Буквальные коды», если lbracket = [ и rbracket = ].",
                    );
                }),
            );
            card.appendChild(
                n("p", (p) => {
                    localizedText(
                        p,
                        "This replaces the local draft and applies to both modes. Output keys stay unchanged. Cancel if unsure or if the modes use different conventions.",
                        "Профиль заменит локальный черновик обеих раскладок. Выходные коды не изменятся. Если не уверен или правила в раскладках разные, нажми «Отмена».",
                    );
                }),
            );
            card.appendChild(
                n("p", (row) => {
                    row.className = "modal-buttons";
                    row.appendChild(editorButton(...copy.cancel, close));
                    for (const [en, ru, ids] of [
                        ["Old Nupsi", "Старый Nupsi", "nupsi-legacy"],
                        ["Literal IDs", "Буквальные коды", "literal"],
                    ]) {
                        row.appendChild(
                            editorButton(
                                en,
                                ru,
                                () => {
                                    close();
                                    onChoose(ids);
                                },
                                "button choice-action",
                            ),
                        );
                    }
                }),
            );
        },
        undefined,
        { opener },
    );
}

let profileOpenRevision = 0;

function isCurrentProfileOpen(token, revision) {
    return (
        token === bridge.currentSession() && revision === profileOpenRevision
    );
}

function loadProfile(value, token, revision, bracketIds, opener) {
    if (!isCurrentProfileOpen(token, revision)) return;
    try {
        const { profile, explicitEmpty } = bridge.validateConfig(
            value,
            bracketIds,
        );
        window.config.unmarshall(profile, explicitEmpty);
        window.currentKey = null;
        render();
        toast(copy.loaded, "success");
        returnToControl(opener, "editor-files");
    } catch (err) {
        if (err instanceof bridge.AmbiguousBracketsError) {
            chooseBracketIds(
                (ids) => loadProfile(value, token, revision, ids, opener),
                opener,
            );
        } else {
            showErrorPanel(
                copy.invalidYaml,
                fileProblem(err, copy.yamlProfile),
                opener,
            );
        }
    }
}

async function openConfigFile(file, token, revision, opener) {
    try {
        loadProfile(await file.text(), token, revision, undefined, opener);
    } catch {
        if (isCurrentProfileOpen(token, revision))
            showErrorPanel(copy.invalidYaml, copy.yamlRead, opener);
    }
}

function pickConfigFile(event) {
    const opener = event?.currentTarget;
    if (window.keyboardInfo === null) {
        toast(copy.connectToOpen, "warning");
        return;
    }
    const token = bridge.currentSession();
    edition?.invalidate();
    const revision = ++profileOpenRevision;
    let input = n("input", (e) => {
        e.setAttribute("type", "file");
        e.setAttribute("accept", ".yml,.yaml");
        e.setAttribute(
            "aria-label",
            copy.profileFile[language() === "ru" ? 1 : 0],
        );
        e.onchange = () => {
            if (input.files.length !== 0) {
                return openConfigFile(input.files[0], token, revision, opener);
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
    let downloading = false;
    try {
        const text = await bridge.exportSnapshot();
        if (token !== bridge.currentSession()) return;
        downloading = true;
        downloadText("air75-v1.keymap.json", text, "application/json");
        toast(copy.snapshotExported, "success");
    } catch (err) {
        if (token === bridge.currentSession())
            showErrorPanel(
                copy.snapshotExportFailed,
                downloading
                    ? copy.downloadProblem
                    : (edition?.problem(err) ?? keyboardProblem(err)),
            );
    }
}

function pickSnapshot(event) {
    const opener = event?.currentTarget;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.setAttribute(
        "aria-label",
        copy.snapshotFile[language() === "ru" ? 1 : 0],
    );
    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        let reading = true;
        try {
            const text = await file.text();
            reading = false;
            await bridge.checkSnapshot(text);
            toast(copy.snapshotChecked, "success", 8000);
        } catch (err) {
            showErrorPanel(
                copy.snapshotCheckFailed,
                reading
                    ? copy.snapshotRead
                    : fileProblem(err, copy.snapshotFormat),
                opener,
            );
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
        info: "Only keys listed in the profile are compared. Others keep their snapshot values. Fn is protected. Nothing is applied.",
        replacement:
            "Preview only. In the selected modes, omitted keys return to defaults. An empty section ({}) resets all configurable keys. Fn and unnamed slots stay unchanged.",
        missing: (section) =>
            `The profile needs a “${section}” map for this selection. Choose another mode or merge instead.`,
        protected: (section) =>
            `Fn is protected in “${section}” and cannot be changed. Check the profile.`,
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
        info: "Сравниваются только клавиши из профиля. Остальные остаются как в снимке. Клавиша Fn защищена. Настройки не применяются.",
        replacement:
            "Только предпросмотр. В выбранных раскладках пропущенные клавиши вернутся к значениям по умолчанию. Пустой раздел ({}) сбросит все настраиваемые клавиши. Fn и безымянные позиции не изменятся.",
        missing: (section) =>
            `В профиле нужен раздел «${section}» с назначениями. Выбери другую раскладку или объединение.`,
        protected: (section) =>
            `Клавиша Fn в разделе «${section}» защищена, её нельзя изменить. Проверь профиль.`,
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
    return language() === "ru";
}

const resetWords = {
    en: {
        undo: "Undo removal",
        help: "Removing an assignment returns just this layer to its base function in the draft. Other keys are unchanged.",
        removed:
            "Assignment removed from this layer. Undo removal restores it until the next edit.",
    },
    ru: {
        undo: "Отменить удаление",
        help: "Удаление возвращает базовую функцию только этому слою в черновике. Остальные клавиши не меняются.",
        removed:
            "Назначение этого слоя удалено. Его можно вернуть до следующей правки.",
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

// Localize only labels. File inputs, strategy, comparison rows and focus are
// retained as-is when a language or appearance preference changes.
function previewText(node, label) {
    return bindLanguage(node, (locale) => {
        node.textContent =
            typeof label === "function"
                ? label(compareWords[locale], locale)
                : compareWords[locale][label];
    });
}

function renderProfilePreview(container, changes, strategy) {
    container.textContent = "";
    for (const [mode, name] of [
        ["win", "windows"],
        ["mac", "mac"],
    ]) {
        container.appendChild(
            n("h4", (h) =>
                previewText(
                    h,
                    (labels) => `${labels[name]} (${changes[mode].length})`,
                ),
            ),
        );
        if (!changes[mode].length) {
            const skipped =
                strategy === (mode === "mac" ? "replace-win" : "replace-mac");
            container.appendChild(
                n("p", (p) => previewText(p, skipped ? "unchanged" : "empty")),
            );
            continue;
        }
        const table = n("table", (node) => {
            node.className = "snapshot-preview-table";
            bindLanguage(node, (locale) =>
                node.setAttribute("aria-label", compareWords[locale][name]),
            );
        });
        const head = n("thead", () => {});
        const header = n("tr", () => {});
        for (let i = 0; i < 3; i++) {
            header.appendChild(
                n("th", (th) => {
                    th.scope = "col";
                    previewText(th, (labels) =>
                        i === 2 && strategy !== "merge"
                            ? labels.result
                            : labels.labels[i],
                    );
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
                    const beforeText = formatPreviewWord(before, mode);
                    const afterText = formatPreviewWord(after, mode);
                    for (const value of [
                        `${formatPreviewKey(physicalKey, mode)} (${index})`,
                        beforeText,
                    ]) {
                        row.appendChild(
                            n("td", (td) => (td.textContent = value)),
                        );
                    }
                    row.appendChild(
                        n("td", (td) =>
                            previewText(td, (labels) =>
                                fromDefault
                                    ? `${afterText} (${labels.defaultValue})`
                                    : afterText,
                            ),
                        ),
                    );
                }),
            );
        }
        table.appendChild(body);
        container.appendChild(table);
    }
}

function openProfilePreview(event) {
    const opener = event.currentTarget;
    let revision = 0;
    let resultMessage;
    const dialog = n("dialog", (card) => {
        card.className = "snapshot-preview modal-card card";
        card.setAttribute("aria-labelledby", "snapshot-preview-title");
    });
    const heading = n("h3", (h) => {
        h.id = "snapshot-preview-title";
        h.tabIndex = -1;
        previewText(h, "open");
    });
    dialog.appendChild(heading);
    const dismiss = () => {
        revision++;
        dialog.close();
    };
    dialog.oncancel = (e) => {
        e.preventDefault();
        dismiss();
    };
    dialog.onclose = () => {
        dialog.remove();
        returnToControl(opener, "editor-files");
    };
    // Match the prior overlay's outside-click dismissal, but do not dismiss
    // a drag that started inside the dialog.
    const isOutside = (e) => {
        if (e.target !== dialog) return false;
        const bounds = dialog.getBoundingClientRect();
        return (
            e.clientX < bounds.left ||
            e.clientX > bounds.right ||
            e.clientY < bounds.top ||
            e.clientY > bounds.bottom
        );
    };
    let backdropPress = false;
    dialog.onpointerdown = (e) => {
        backdropPress = e.button === 0 && isOutside(e);
    };
    dialog.onpointercancel = () => {
        backdropPress = false;
    };
    dialog.onclick = (e) => {
        const outsideClick = backdropPress && isOutside(e);
        backdropPress = false;
        if (outsideClick) dismiss();
    };

    const results = n("div", (node) => {
        node.className = "snapshot-preview-results";
        node.setAttribute("aria-live", "polite");
        bindLanguage(node, (locale) => {
            if (resultMessage)
                node.textContent = resultMessage(compareWords[locale], locale);
        });
    });
    const report = (message) => {
        resultMessage = message;
        const locale = language();
        results.textContent = message(compareWords[locale], locale);
    };
    const reset = () => {
        revision++;
        resultMessage = undefined;
        results.textContent = "";
    };
    const field = (title, control) => {
        dialog.appendChild(
            n("label", (label) => {
                label.className = "snapshot-preview-field";
                label.append(
                    n("span", (span) => previewText(span, title)),
                    control,
                );
            }),
        );
        control.onchange = reset;
        return control;
    };
    // Keep an actual keyboard-accessible file control and its FileList in place.
    // Native chooser chrome follows the OS, not the selected app language.
    const showFileNames = new Map();
    const file = (title, accept) => {
        const input = n("input", (el) => {
            el.type = "file";
            el.accept = accept;
        });
        const fileText = (locale) =>
            input.files?.[0]?.name?.split(/[\\/]/).at(-1) ||
            (locale === "ru" ? "Файл не выбран" : "No file selected");
        const name = n("span", (el) => {
            el.className = "file-name";
            el.id = "compare-name-" + title;
            bindLanguage(el, (locale) => {
                el.textContent = fileText(locale);
            });
        });
        showFileNames.set(input, () => {
            name.textContent = fileText(language());
        });
        const label = n("label", (el) => {
            el.className = "snapshot-preview-field";
            const caption = n("span", (span) => {
                span.id = "compare-label-" + title;
                previewText(span, title);
            });
            input.setAttribute("aria-labelledby", caption.id);
            input.setAttribute("aria-describedby", name.id);
            el.append(
                caption,
                n("span", (control) => {
                    control.className = "file-pick";
                    control.append(
                        n("span", (text) =>
                            localizedText(text, "Choose file", "Выбрать файл"),
                        ),
                        input,
                    );
                }),
                name,
            );
        });
        dialog.appendChild(label);
        return input;
    };
    const snapshot = file("snapshot", ".json");
    const profile = file("profile", ".yml,.yaml");
    const menu = (title, options) =>
        field(
            title,
            n("select", (select) => {
                select.dataset.comparison = title;
                for (const [value, label] of options) {
                    select.appendChild(
                        n("option", (option) => {
                            option.value = value;
                            previewText(option, label);
                        }),
                    );
                }
            }),
        );
    const brackets = menu("convention", [
        ["", "automatic"],
        ["nupsi-legacy", "old"],
        ["literal", "literal"],
    ]);
    const strategy = menu("strategy", [
        ["merge", "merge"],
        ["replace-win", "replaceWin"],
        ["replace-mac", "replaceMac"],
        ["replace-both", "replaceBoth"],
    ]);
    const explanation = n("p", (p) => {
        p.id = "preview-policy";
        p.setAttribute("aria-live", "polite");
        previewText(p, (labels) =>
            strategy.value === "merge" ? labels.info : labels.replacement,
        );
    });
    dialog.appendChild(explanation);
    strategy.setAttribute("aria-describedby", explanation.id);
    strategy.onchange = () => {
        reset();
        const labels = compareWords[language()];
        explanation.textContent =
            strategy.value === "merge" ? labels.info : labels.replacement;
    };
    // Don't carry replacement intent over to a different pair of files.
    const startMerged = () => {
        strategy.value = "merge";
        strategy.onchange();
    };
    for (const input of [snapshot, profile]) {
        input.onchange = () => {
            startMerged();
            showFileNames.get(input)();
        };
    }
    startMerged();

    dialog.appendChild(
        languageButton(
            (locale) => compareWords[locale].compare,
            async () => {
                const token = ++revision;
                const snapshotFile = snapshot.files?.[0];
                const profileFile = profile.files?.[0];
                if (!snapshotFile || !profileFile) {
                    report((_labels, locale) =>
                        locale === "ru"
                            ? "Выбери оба файла: снимок JSON и профиль YAML."
                            : "Choose both files: a JSON snapshot and a YAML profile.",
                    );
                    return;
                }
                report((labels) => labels.pending);
                const choice = brackets.value || undefined;
                const comparison = strategy.value;
                let reading = true;
                try {
                    const [snapshotText, profileText] = await Promise.all([
                        snapshotFile.text(),
                        profileFile.text(),
                    ]);
                    reading = false;
                    const changes = await bridge.compareProfileFiles(
                        snapshotText,
                        profileText,
                        choice,
                        comparison,
                    );
                    if (revision !== token) return;
                    resultMessage = undefined;
                    renderProfilePreview(results, changes, comparison);
                } catch (err) {
                    if (revision !== token) return;
                    if (err instanceof bridge.ProtectedFnError) {
                        report((labels) => labels.protected(err.section));
                    } else if (err instanceof bridge.ReplacementError) {
                        report((labels) => labels[err.reason](err.section));
                    } else if (err instanceof bridge.AmbiguousBracketsError) {
                        report((labels) => labels.ambiguous);
                    } else {
                        const problem = reading
                            ? copy.comparisonRead
                            : fileProblem(err, copy.yamlProfile);
                        report(
                            (labels, locale) =>
                                `${labels.failed} ${problem[locale === "ru" ? 1 : 0]}`,
                        );
                    }
                }
            },
            "button primary",
        ),
    );
    const close = languageButton(
        (locale) => compareWords[locale].close,
        dismiss,
    );
    dialog.append(close, results);
    // Native showModal makes the background inert. Wrap the two tab
    // boundaries explicitly so focus stays on the comparison controls.
    dialog.onkeydown = (e) => {
        if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
        if (
            e.shiftKey &&
            [heading, snapshot].includes(document.activeElement)
        ) {
            e.preventDefault();
            close.focus();
        } else if (!e.shiftKey && document.activeElement === close) {
            e.preventDefault();
            snapshot.focus();
        }
    };
    document.body.appendChild(dialog);
    dialog.showModal();
    heading.focus();
}

const diagnosticWords = {
    en: {
        open: "Read diagnostics",
        rgbSizes: "Check RGB report sizes",
        rgbIntro:
            "This compares browser metadata with the sizes expected by the app’s RGB code. No requests are sent.",
        rgbPayload: "Payload size in bytes (excluding the report ID)",
        rgbColumns: ["ID", "Browser", "App expects", "Comparison"],
        rgbComparison: {
            "matches-visible": "Sizes match",
            "exceeds-visible": "App expects more",
            "below-visible": "App expects less",
            "not-visible": "Report not listed",
            "unknown": "Size unknown",
            "ambiguous": "Ambiguous data",
        },
        rgbLimits:
            "A match does not prove Chrome, macOS or the keyboard will accept the report. A difference does not identify the cause.",
        rgbReport: "RGB report size summary",
        start: "Run four reads",
        startBoth: "Run eight reads",
        both: "Compare both orders in one run (8 reads)",
        close: "Close",
        copy: "Copy report",
        copied: "Report copied.",
        select: "Select and copy the report text.",
        pending: "Reading…",
        stale: "This keyboard session has ended. Close this window and reopen diagnostics after connecting to start a new check.",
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
        rgbSizes: "Проверить размеры RGB",
        rgbIntro:
            "Сравниваем данные браузера с размерами, которые ожидает код RGB в приложении. Запросы не отправляются.",
        rgbPayload: "Размер данных в байтах (без ID отчёта)",
        rgbColumns: ["ID", "Браузер", "Ожидает приложение", "Сравнение"],
        rgbComparison: {
            "matches-visible": "Размеры совпадают",
            "exceeds-visible": "Приложению нужно больше",
            "below-visible": "Приложению нужно меньше",
            "not-visible": "Нет в списке",
            "unknown": "Размер неизвестен",
            "ambiguous": "Данные неоднозначны",
        },
        rgbLimits:
            "Совпадение не гарантирует, что Chrome, macOS или клавиатура примут отчёт. Расхождение не доказывает причину сбоя.",
        rgbReport: "Сводка размеров RGB-отчётов",
        start: "Запустить 4 чтения",
        startBoth: "Запустить 8 чтений",
        both: "Сравнить оба порядка за один прогон (8 чтений)",
        close: "Закрыть",
        copy: "Скопировать отчёт",
        copied: "Отчёт скопирован.",
        select: "Выдели и скопируй текст отчёта.",
        pending: "Читаю раскладки…",
        stale: "Этот сеанс завершён. Для новой проверки закрой окно, подключись и снова открой диагностику.",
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

function rgbSizeSummary(reports, labels) {
    function cell(text, scope) {
        return n(scope ? "th" : "td", (node) => {
            if (scope) node.setAttribute("scope", scope);
            node.textContent = String(text);
        });
    }
    const table = n("table", (node) => {
        node.className = "rgb-size-summary";
    });
    table.appendChild(n("caption", (c) => (c.textContent = labels.rgbPayload)));
    const header = n("tr", () => {});
    for (const label of labels.rgbColumns)
        header.appendChild(cell(label, "col"));
    table.appendChild(n("thead", (head) => head.appendChild(header)));
    const body = n("tbody", () => {});
    for (const report of reports) {
        const row = n("tr", () => {});
        row.appendChild(cell(report.reportId, "row"));
        row.appendChild(cell(report.visiblePayloadBytes ?? "—"));
        row.appendChild(cell(report.appPayloadBytes.join(", ")));
        row.appendChild(cell(labels.rgbComparison[report.comparison]));
        body.appendChild(row);
    }
    table.appendChild(body);
    return table;
}

function openRgbSizeCheck() {
    const labels = diagnosticWords[language()];
    const result = bridge.inspectRgbReportSizes();
    modal((card, close) => {
        card.appendChild(n("h3", (h) => (h.textContent = labels.rgbSizes)));
        if (result) {
            card.appendChild(n("p", (p) => (p.textContent = labels.rgbIntro)));
            card.appendChild(rgbSizeSummary(result.reports, labels));
            card.appendChild(n("p", (p) => (p.textContent = labels.rgbLimits)));
            const report = JSON.stringify(result, null, 2);
            const field = n("textarea", (area) => {
                area.className = "read-diagnostic-report";
                area.setAttribute("aria-label", labels.rgbReport);
                area.readOnly = true;
                area.rows = 10;
                area.value = report;
            });
            const status = n("p", (p) => p.setAttribute("role", "status"));
            card.appendChild(field);
            card.appendChild(
                button(labels.copy, async () => {
                    try {
                        await navigator.clipboard.writeText(report);
                        status.textContent = labels.copied;
                    } catch {
                        field.select();
                        status.textContent = labels.select;
                    }
                }),
            );
            card.appendChild(status);
        } else {
            card.appendChild(
                n("p", (p) => (p.textContent = labels.errors["not-connected"])),
            );
        }
        card.appendChild(button(labels.close, close));
    });
}

function openReadDiagnostics(event) {
    const session = bridge.currentSession();
    const controller = new AbortController();
    const word = (el, key) =>
        bindLanguage(el, (locale) => {
            el.textContent = diagnosticWords[locale][key];
        });
    let endSession;
    modal(
        (card, close) => {
            card.appendChild(n("h3", (h) => word(h, "open")));
            for (const key of ["intro", "limits"]) {
                card.appendChild(n("p", (p) => word(p, key)));
            }
            const checkbox = (id, key) => {
                const input = n("input", (el) => {
                    el.type = "checkbox";
                    el.id = id;
                    el.checked = false;
                });
                card.appendChild(
                    n("label", (label) => {
                        label.className = "diagnostic-choice";
                        label.append(
                            input,
                            n("span", (text) => word(text, key)),
                        );
                    }),
                );
                return input;
            };
            const startMac = checkbox("read-diagnostic-start-mac", "startMac");
            const both = checkbox("read-diagnostic-both", "both");
            const sequence = () =>
                both.checked ? "both" : startMac.checked ? "mac" : "win";
            const orderText = () =>
                bridge
                    .diagnosticOrder(sequence())
                    .map((mode) => (mode === "mac" ? "Mac" : "Windows"))
                    .join(" → ");
            let statusKey,
                errorKey,
                stale = false;
            const order = n("p", (p) => {
                p.setAttribute("aria-live", "polite");
                bindLanguage(p, (locale) => {
                    p.textContent =
                        diagnosticWords[locale].order + " " + orderText();
                });
            });
            card.appendChild(order);
            // A previous report remains identified as such if the session ends.
            const updateStatus = (el, locale) => {
                const d = diagnosticWords[locale];
                const msg = errorKey
                    ? d.errors[errorKey]
                    : stale && statusKey === "pending"
                      ? ""
                      : d[statusKey];
                el.textContent = [stale && d.stale, msg]
                    .filter(Boolean)
                    .join(" ");
            };
            const status = n("p", (p) => {
                p.setAttribute("role", "status");
                bindLanguage(p, (locale) => updateStatus(p, locale));
            });
            const reportStatus = (key, error) => {
                statusKey = key;
                errorKey = error;
                updateStatus(status, language());
            };
            const run = languageButton(
                (locale) =>
                    diagnosticWords[locale][
                        both.checked ? "startBoth" : "start"
                    ],
                async () => {
                    if (run.disabled || controller.signal.aborted) return;
                    run.disabled = true;
                    startMac.disabled = true;
                    both.disabled = true;
                    if (
                        session !== bridge.currentSession() ||
                        window.keyboardInfo === null
                    ) {
                        endSession();
                        return;
                    }
                    reportStatus("pending");
                    const result = await bridge.diagnoseReads(
                        controller.signal,
                        sequence(),
                    );
                    if (controller.signal.aborted) return;
                    reportStatus(result.error ? null : "success", result.error);
                    const report = JSON.stringify(result, null, 2);
                    const field = n("textarea", (area) => {
                        area.className = "read-diagnostic-report";
                        bindLanguage(area, (locale) =>
                            area.setAttribute(
                                "aria-label",
                                diagnosticWords[locale].report,
                            ),
                        );
                        area.readOnly = true;
                        area.rows = 10;
                        area.value = report;
                    });
                    card.appendChild(field);
                    card.appendChild(
                        languageButton(
                            (locale) => diagnosticWords[locale].copy,
                            async () => {
                                if (controller.signal.aborted) return;
                                try {
                                    await navigator.clipboard.writeText(report);
                                    if (!controller.signal.aborted)
                                        reportStatus("copied");
                                } catch {
                                    if (controller.signal.aborted) return;
                                    field.select();
                                    reportStatus("select");
                                }
                            },
                        ),
                    );
                },
                "button primary",
            );
            run.classList.add("read-run");
            const updateSelection = () => {
                if (run.disabled) return;
                startMac.disabled = both.checked;
                const labels = diagnosticWords[language()];
                order.textContent = labels.order + " " + orderText();
                run.textContent = both.checked
                    ? labels.startBoth
                    : labels.start;
            };
            endSession = () => {
                if (stale) return;
                stale = true;
                run.disabled = startMac.disabled = both.disabled = true;
                updateStatus(status, language());
            };
            both.onchange = startMac.onchange = updateSelection;
            updateSelection();
            card.appendChild(
                n("div", (row) => {
                    row.className = "modal-buttons";
                    row.append(run, editorButton(...copy.close, close));
                }),
            );
            card.appendChild(status);
        },
        () => controller.abort(),
        { opener: event?.currentTarget, onSessionEnd: () => endSession() },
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
    try {
        downloadYaml("nuphy-legacy.yml", window.config.profileForSave());
        toast(copy.saved, "success");
    } catch {
        showErrorPanel(copy.saveFailed, copy.downloadProblem);
    }
}

async function exportRemaps() {
    if (window.keyboardInfo === null) {
        toast(copy.connectFirst, "warning");
        return;
    }
    const token = bridge.currentSession();
    let downloading = false;
    try {
        let current = await bridge.readCurrentRemaps();
        if (token !== bridge.currentSession()) return;
        if (current === null) {
            toast(copy.unplugged, "warning");
            return;
        }
        let kind = window.keyboardInfo.kind.toLowerCase();
        let date = new Date().toISOString().slice(0, 10);
        downloading = true;
        downloadYaml(`${kind}-remaps-${date}.yml`, current);
        toast(copy.remapsExported, "warning", 8000);
    } catch (err) {
        if (token === bridge.currentSession())
            showErrorPanel(
                copy.exportFailed,
                downloading
                    ? copy.downloadProblem
                    : (edition?.problem(err) ?? keyboardProblem(err)),
            );
    }
}

// --- rendering ----------------------------------------------------------

function segmented(options, current, onSelect) {
    return n("div", (seg) => {
        seg.className = "segmented";
        for (let [value, label] of options) {
            const item = button(
                label,
                () => {
                    if (value !== current) onSelect(value);
                },
                value === current ? "seg-item active" : "seg-item",
            );
            item.id = "editor-mode-" + value;
            item.setAttribute("aria-pressed", String(value === current));
            seg.appendChild(item);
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
            if (connected) label.textContent = window.keyboardInfo.kind;
            else localizedText(label, "Not connected", "Не подключена");
        }),
    );
}

// Appearance is independent of device/session state. A system change is never
// persisted and a manual choice never rebuilds or moves focus in the editor.
const themeKey = "nuphy-legacy.ui-theme";
let explicitTheme;
let lightPreference;
function paintTheme() {
    const theme =
        explicitTheme ?? (lightPreference?.matches ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", theme);
}
function startTheme() {
    try {
        const saved = window.localStorage.getItem(themeKey);
        if (saved === "light" || saved === "dark") explicitTheme = saved;
    } catch {
        // Private mode may deny reads independently of writes.
    }
    try {
        lightPreference = window.matchMedia?.("(prefers-color-scheme: light)");
        lightPreference?.addEventListener?.("change", paintTheme);
    } catch {
        // A missing or restricted media-query API falls back to dark.
    }
    paintTheme();
}
function themeControl() {
    return n("button", (control) => {
        control.type = "button";
        control.className = "appearance-toggle";
        control.setAttribute("data-theme-toggle", "");
        // Both icons are decorative. The action has a localized stable name.
        control.innerHTML =
            '<svg aria-hidden="true" viewBox="0 0 24 24"><g class="sun-icon"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g><path class="moon-icon" d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13z"/></svg>';
        bindLanguage(control, (locale) => {
            const label = locale === "ru" ? "Сменить тему" : "Toggle theme";
            control.setAttribute("aria-label", label);
        });
        control.onclick = () => {
            explicitTheme =
                document.documentElement.getAttribute("data-theme") === "light"
                    ? "dark"
                    : "light";
            paintTheme();
            try {
                window.localStorage.setItem(themeKey, explicitTheme);
            } catch {
                // The user's selection still works for this session.
            }
        };
    });
}

// The same opener moves between landing and editor, so a guide that spans a
// connection transition can still restore focus to its exact invoking element.
let guideEntry;
function guideButton(className = "button") {
    guideEntry ??= languageButton(air75GuideTitle, (event) => {
        openAir75Guide(event.currentTarget);
    });
    guideEntry.className = className;
    return guideEntry;
}

function renderOnboarding() {
    const container = g(".onboarding");
    container.innerHTML = "";
    const insecure = globalThis.isSecureContext === false;
    const supported = !insecure && bridge.isSupported();
    const environment = new ConnectionAttempt();
    environment.at("environment");
    environment.fail(insecure ? "insecure" : "unavailable");
    let details, code, copyStatus;
    const defaultDetail = [
        "Connect by cable to read your layout. The guide works without USB.",
        "Подключи кабель, чтобы прочитать раскладку. Справочник доступен без USB.",
    ];
    let status, title, subtitle, connect;
    container.appendChild(
        n("section", (stage) => {
            stage.className = "landing-stage";
            stage.appendChild(
                n("div", (meta) => {
                    meta.className = "landing-model";
                    meta.appendChild(
                        n("strong", (model) => {
                            model.textContent = "Air75 V1";
                        }),
                    );
                    meta.appendChild(
                        n("span", (node) => {
                            status = node;
                            status.className = "landing-status";
                            status.setAttribute("role", "status");
                            status.setAttribute("aria-live", "polite");
                        }),
                    );
                }),
            );
            stage.appendChild(createAir75LandingView());
            stage.appendChild(
                n("span", (caption) => {
                    caption.className = "landing-example";
                    localizedText(
                        caption,
                        "Example layout · Mac",
                        "Пример раскладки · Mac",
                    );
                }),
            );
        }),
    );
    container.appendChild(
        n("section", (hero) => {
            hero.className = "landing-hero";
            hero.appendChild(
                n("h1", (node) => {
                    title = node;
                }),
            );
            hero.appendChild(
                n("p", (node) => {
                    subtitle = node;
                    subtitle.id = "usb-connection-detail";
                }),
            );
            hero.appendChild(
                n("div", (actions) => {
                    actions.className = "landing-actions";
                    if (supported) {
                        connect = editorButton(
                            "Connect keyboard",
                            "Подключить клавиатуру",
                            connectKeyboard,
                            "button primary landing-connect",
                        );
                        connect.setAttribute(
                            "aria-describedby",
                            "usb-connection-detail",
                        );
                        actions.appendChild(connect);
                    } else {
                        actions.appendChild(
                            n("span", (note) => {
                                note.className = "landing-unavailable";
                                localizedText(
                                    note,
                                    "USB unavailable",
                                    "USB недоступен",
                                );
                            }),
                        );
                    }
                    actions.appendChild(
                        guideButton(
                            supported
                                ? "button landing-guide"
                                : "button primary landing-guide",
                        ),
                    );
                }),
            );
            details = n("details", (node) => {
                node.id = "connection-details";
                node.appendChild(
                    words(
                        "summary",
                        "",
                        "Connection details",
                        "Сведения о подключении",
                    ),
                );
                code = n("pre", (e) => {
                    e.id = "connection-report";
                });
                copyStatus = n("span", (e) => e.setAttribute("role", "status"));
                node.appendChild(code);
                node.appendChild(
                    editorButton(
                        "Copy diagnostic",
                        "Скопировать сведения",
                        async () => {
                            const text = code.textContent;
                            if (!text) return;
                            let copied = false;
                            try {
                                await navigator.clipboard.writeText(text);
                                copied = true;
                            } catch {
                                /* Manual selection remains possible. */
                            }
                            if (code.textContent === text)
                                copyStatus.textContent = copied
                                    ? language() === "ru"
                                        ? "Скопировано"
                                        : "Copied"
                                    : language() === "ru"
                                      ? "Выдели текст вручную"
                                      : "Select the text manually";
                        },
                    ),
                );
                node.appendChild(copyStatus);
            });
            hero.appendChild(details);
        }),
    );
    refreshLanding = (locale) => {
        const index = locale === "ru" ? 1 : 0;
        container.dataset.connectionPhase = phase;
        status.textContent = connectionLabels[phase][index];
        title.textContent = phaseTitle[index];
        const report = failure ?? (supported ? null : environment.report());
        const detail = report?.admission
            ? edition?.problem({ code: report.admission })
            : null;
        subtitle.textContent = [
            detail?.[index],
            (report
                ? connectionMessage(report)
                : (phaseDetail ?? defaultDetail))[index],
        ]
            .filter(Boolean)
            .join(" ");
        details.hidden = !report;
        if (!report) details.open = false;
        code.textContent = report ? JSON.stringify(report, null, 2) : "";
        copyStatus.textContent = "";
        if (connect)
            connect.disabled =
                Boolean(activeAttempt) || Boolean(edition?.stopped());
    };
    bindLanguage(container, refreshLanding);
}

// Editor disclosures stay in document flow, including at 200% zoom.
let expandedEditorMenu = null;
let testArea;
function words(tag, cls, en, ru) {
    return n(tag, (el) => {
        el.className = cls;
        localizedText(el, en, ru);
    });
}

function renderToolbar() {
    const toolbar = g(".toolbar");
    toolbar.innerHTML = "";
    const heading = n("div", (el) => {
        el.className = "editor-heading";
        el.append(
            words(
                "span",
                "editor-eyebrow",
                "AIR75 V1  /  USB",
                "AIR75 V1  /  USB",
            ),
            words("h1", "", "Layout editor", "Редактор раскладки"),
            words(
                "p",
                "",
                ...(edition?.editorNote ?? [
                    "Keyboard is read-only. Edits stay in the draft.",
                    "Клавиатура доступна только для чтения. Правки остаются в черновике.",
                ]),
            ),
        );
    });
    const group = n("div", (el) => {
        el.className = "toolbar-group toolbar-actions";
    });
    const nav = n("div", (el) => {
        el.className = "editor-mode";
        el.appendChild(
            words("span", "toolbar-label", "Edit layout", "Раскладка"),
        );
        el.appendChild(
            segmented(
                [
                    ["win", "Windows"],
                    ["mac", "Mac"],
                ],
                window.mode,
                (value) => {
                    if (window.mode !== value) edition?.invalidate();
                    window.mode = value;
                    window.currentKey = null;
                    render();
                    g("#editor-mode-" + value)?.focus({ preventScroll: true });
                },
            ),
        );
    });
    const panels = n("div", (el) => {
        el.className = "editor-disclosures";
    });
    const menus = {};
    function toggle(id) {
        expandedEditorMenu = id;
        for (const [name, { control, panel }] of Object.entries(menus)) {
            const open = name === id;
            control.setAttribute("aria-expanded", String(open));
            panel.hidden = !open;
        }
        panels.hidden = !id;
    }
    function menu(id, en, ru, items) {
        const control = editorButton(
            en,
            ru,
            () => toggle(expandedEditorMenu === id ? null : id),
            "button editor-disclosure-button",
        );
        control.id = "editor-" + id;
        const panel = n("section", (el) => {
            el.id = control.id + "-panel";
            el.className = "editor-menu-panel";
            el.setAttribute("aria-labelledby", control.id);
        });
        control.setAttribute("aria-controls", panel.id);
        group.appendChild(control);
        menus[id] = { control, panel };
        for (const [itemID, title, description, action] of items) {
            const article = n("div", (el) => {
                el.className = "editor-menu-item";
            });
            const item = editorButton(
                ...title,
                (event) => {
                    if (itemID === "editor-test") {
                        testArea.hidden = false;
                        g(".test-input")?.focus();
                        return;
                    }
                    // Leave the actual invoking item visible under dialogs so focus
                    // can return there. Opening a menu itself never performs a read.
                    return action(event);
                },
                "button",
            );
            item.id = itemID;
            const help = words("span", "", ...description);
            help.id = itemID + "-help";
            item.setAttribute("aria-describedby", help.id);
            article.append(item, help);
            panel.appendChild(article);
        }
        panels.appendChild(panel);
    }
    group.appendChild(guideButton());
    menu("files", "Files", "Файлы", [
        [
            "editor-import",
            ["Import YAML", "Импорт YAML"],
            [
                "Replace the local draft with a file.",
                "Заменить черновик профилем из файла.",
            ],
            pickConfigFile,
        ],
        [
            "editor-export-remaps",
            ["Export remaps", "Экспорт переназначений"],
            [
                "Read named remaps again. This YAML may be incomplete.",
                "Заново прочитать именованные назначения. YAML может быть неполным.",
            ],
            exportRemaps,
        ],
        [
            "editor-export-snapshot",
            ["Export snapshot", "Экспорт снимка"],
            [
                ...(edition?.backupNote ?? [
                    "Read both raw maps again. JSON excludes draft edits and RGB.",
                    "Заново прочитать обе сырые карты. В JSON нет правок черновика и RGB.",
                ]),
            ],
            exportSnapshot,
        ],
        [
            "editor-check",
            ["Check snapshot", "Проверить снимок"],
            [
                "Check a local JSON file, not the current keyboard state.",
                "Проверить файл JSON, а не текущее состояние клавиатуры.",
            ],
            pickSnapshot,
        ],
        [
            "editor-compare",
            [compareWords.en.open, compareWords.ru.open],
            [
                "Compare saved JSON and YAML offline. Nothing is applied.",
                "Сравнить сохранённые JSON и YAML без устройства. Ничего не применяется.",
            ],
            openProfilePreview,
        ],
    ]);
    menu("tools", "Tools", "Инструменты", [
        [
            "presets-opener",
            ["Presets", "Пресеты"],
            [
                "Choose assignments for the local draft.",
                "Выбрать набор назначений для черновика.",
            ],
            openPresetsPanel,
        ],
        [
            "editor-lighting",
            ["Lighting", "Подсветка"],
            edition?.lightingHelp ?? [
                "View lighting options. Apply is disabled.",
                "Посмотреть эффекты. Применение отключено.",
            ],
            openLightingPanel,
        ],
        [
            "editor-diagnostics",
            [diagnosticWords.en.open, diagnosticWords.ru.open],
            [
                "Reads start only when you run a check.",
                "Чтения начнутся только при запуске проверки.",
            ],
            openReadDiagnostics,
        ],
        [
            "editor-rgb-sizes",
            [diagnosticWords.en.rgbSizes, diagnosticWords.ru.rgbSizes],
            [
                "Compare browser metadata without sending requests.",
                "Сравнить данные браузера без отправки запросов.",
            ],
            openRgbSizeCheck,
        ],
        [
            "editor-test",
            ["Test input", "Проверить ввод"],
            [
                "Try the browser’s input field; the draft does not change it.",
                "Открыть поле ввода браузера. Черновик на него не влияет.",
            ],
            null,
        ],
    ]);
    testArea ??= buildTestArea();
    testArea.hidden = true;
    menus.tools.panel.appendChild(testArea);
    const write = n("div", (el) => {
        el.className = "editor-write-note";
        el.append(
            disabledWriteButton("Write", "Запись"),
            words(
                "span",
                "",
                "Writing to the keyboard is disabled.",
                "Запись настроек на клавиатуру отключена.",
            ),
        );
    });
    if (!edition) menus.tools.panel.appendChild(write);
    toolbar.append(heading);
    toolbar.appendChild(group);
    toolbar.append(nav, panels);
    toolbar.onkeydown = (ev) => {
        if (ev.key !== "Escape" || !expandedEditorMenu || ev.defaultPrevented)
            return;
        const opener = menus[expandedEditorMenu].control;
        toggle(null);
        ev.preventDefault();
        opener.focus();
    };
    toggle(expandedEditorMenu);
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

function openPresetsPanel(event) {
    if (window.keyboardInfo === null) {
        toast(copy.connectFirst, "warning");
        return;
    }
    const session = bridge.currentSession();
    let closePresets;
    let groups = usableGroups(PRESET_GROUPS, {
        keys: layoutKeyIDs(window.keyboardInfo.kind, "win"),
        mackeys: layoutKeyIDs(window.keyboardInfo.kind, "mac"),
    });

    let body;
    // Rebuilt after every click: applying a preset can change which option is
    // active in *other* groups too (they can share keys).
    let renderGroups = (focusGroup, focusOption) => {
        body.innerHTML = "";
        let nextFocus;
        let config = window.config.marshall();
        for (let group of groups) {
            const words = presetCopy(group);
            let active = activeOptionID(group, config);
            let activeOption = group.options.find(
                (option) => option.id === active,
            );
            body.appendChild(
                n("div", (section) => {
                    section.className = "preset-group";
                    section.setAttribute("data-preset-group", group.id);
                    section.appendChild(
                        n("label", (l) => localizedText(l, ...words.title)),
                    );
                    section.appendChild(
                        n("p", (p) => {
                            p.className = "preset-hint";
                            localizedText(p, ...words.hint);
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
                                        item.setAttribute(
                                            "data-preset-option",
                                            option.id,
                                        );
                                        item.setAttribute(
                                            "aria-pressed",
                                            String(option.id === active),
                                        );
                                        localizedText(
                                            item,
                                            ...presetCopy(group, option).title,
                                        );
                                        if (
                                            group.id === focusGroup &&
                                            option.id === focusOption
                                        )
                                            nextFocus = item;
                                        item.onclick = () => {
                                            if (
                                                bridge.currentSession() !==
                                                    session ||
                                                window.keyboardInfo === null
                                            ) {
                                                closePresets();
                                                return;
                                            }
                                            applyPreset(group, option.id);
                                            renderGroups(group.id, option.id);
                                        };
                                    }),
                                );
                            }
                        }),
                    );
                    section.appendChild(
                        n("p", (p) => {
                            p.className = "preset-detail";
                            localizedText(
                                p,
                                ...(activeOption
                                    ? presetCopy(group, activeOption).hint
                                    : copy.customPreset),
                            );
                        }),
                    );
                }),
            );
        }
        nextFocus?.focus({ preventScroll: true });
    };

    let overlay = modal(
        (card, close) => {
            closePresets = close;
            card.appendChild(
                n("h3", (h) => localizedText(h, "Presets", "Пресеты")),
            );
            card.appendChild(
                n("p", (p) => {
                    p.className = "lighting-note";
                    localizedText(
                        p,
                        "Presets edit your local Windows and Mac keymaps. Save a YAML file to keep your changes.",
                        "Пресеты меняют локальные раскладки Windows и Mac. Сохрани файл YAML, чтобы не потерять изменения.",
                    );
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
                    buttons.appendChild(editorButton(...copy.close, close));
                }),
            );
        },
        undefined,
        { opener: event?.currentTarget || g("#presets-opener") },
    );

    renderGroups();
    return overlay;
}

function applyPreset(group, optionID) {
    window.config.unmarshall(
        applyOption(window.config.marshall(), group, optionID),
        window.config.explicitEmpty,
    );
    // The editor below may be showing a key this preset just rewrote.
    window.currentKey = null;
    render();
}

function openLightingPanel(event) {
    if (edition?.openRgb) return edition.openRgb(modal, event?.currentTarget);
    if (window.keyboardInfo === null) {
        toast(copy.connectFirst, "warning");
        return;
    }
    let selectedEffectId = LIGHTING_EFFECTS[0].id;
    let overlay = modal((card, close) => {
        card.appendChild(
            n("h3", (h) => localizedText(h, "Backlight", "Подсветка")),
        );
        card.appendChild(
            n("p", (p) => {
                p.className = "lighting-note";
                localizedText(
                    p,
                    "Experimental settings. Lighting writes are disabled.",
                    "Экспериментальные настройки. Запись подсветки отключена.",
                );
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
                    n("label", (l) => localizedText(l, "Effect", "Эффект")),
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
                                    localizedText(
                                        item,
                                        fx.name,
                                        effectLabelRu[fx.id],
                                    );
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
                row.appendChild(
                    n("label", (l) => localizedText(l, "Colour", "Цвет")),
                );
                row.appendChild(
                    n("input", (e) => {
                        e.setAttribute("type", "color");
                        e.className = "lighting-color";
                        bindLanguage(e, (locale) =>
                            e.setAttribute(
                                "aria-label",
                                locale === "ru" ? "Цвет" : "Colour",
                            ),
                        );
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
                buttons.appendChild(editorButton(...copy.close, close));
                buttons.appendChild(disabledWriteButton("Apply", "Применить"));
            }),
        );
    });
    return overlay;
}

// A roving tab stop on editable keycaps. Use the rendered key geometry,
// not the encoded keymap indices, to find the closest key in an adjacent row.
function adjacentKeycap(rows, cell, direction) {
    const row = rows[cell.row];
    const index = row.indexOf(cell);
    if (direction === "ArrowLeft") return row[index - 1];
    if (direction === "ArrowRight") return row[index + 1];
    if (direction === "Home") return row[0];
    if (direction === "End") return row[row.length - 1];
    const step = direction === "ArrowUp" ? -1 : 1;
    const center = (cell.start + cell.end) / 2;
    for (let i = cell.row + step; i >= 0 && i < rows.length; i += step) {
        let closest;
        let distance = Infinity;
        for (const candidate of rows[i]) {
            const gap = Math.abs(
                (candidate.start + candidate.end) / 2 - center,
            );
            if (gap < distance) {
                closest = candidate;
                distance = gap;
            }
        }
        if (closest) return closest;
    }
}

const macModifierNames = {
    shift: "Shift",
    alt: "Option",
    ctrl: "Control",
    meta: "Command",
};
function modifierName(id, mode) {
    return (
        (mode === "mac" ? macModifierNames[id] : modifiers[id]?.winLabel) ?? id
    );
}
function compactAssignment(entry, mode) {
    if (!entry.key || !entry.modifiers?.length)
        return describeKeycapRemap(entry, mode);
    return formatPreviewKey(entry.key, mode) + " +" + entry.modifiers.length;
}
function describeKeycapRemap(entry, mode) {
    if (typeof entry === "string") return formatPreviewKey(entry, mode);
    if (Object.hasOwn(entry, "raw")) return formatRemapEntry(entry);
    return [
        ...(entry.modifiers ?? []).map((id) => modifierName(id, mode)),
        formatPreviewKey(entry.key, mode),
    ].join(" + ");
}

const physicalArrows = { left: "←", right: "→", up: "↑", down: "↓" };
function physicalLegend(key) {
    if (Object.hasOwn(physicalArrows, key.id)) return physicalArrows[key.id];
    if (key.id === "pgup") return "PgUp";
    if (key.id === "pgdn") return "PgDn";
    if (key.id === "del" && key.label === "DEL") return "Del";
    return /^[A-Z]{2,}$/.test(key.label)
        ? key.label[0] + key.label.slice(1).toLowerCase()
        : key.label;
}
function readEntries(mode) {
    return window.deviceState[mode === "mac" ? "mackeys" : "keys"] ?? {};
}
function differs(read, draft) {
    return (
        (read ? normalizeRemapEntry(read) : null) !==
        (draft ? normalizeRemapEntry(draft) : null)
    );
}
function effectiveEntry(key, alt, entry) {
    return (
        entry ?? {
            key: alt ? key.altDefaultMapping : key.defaultMapping,
            modifiers: alt ? key.altDefaultModifiers : key.defaultModifiers,
        }
    );
}
function stateOf(key, alt, remap, read) {
    const id = alt ? key.altID : key.id;
    return differs(read[id], remap[id]) ? "local" : read[id] ? "read" : "base";
}
function paintPhysicalLegend(node, key) {
    const glyphs = {
        screenshot:
            "M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 8l12 12M8 16 20 4",
        assistant: "M4 9 5 4l4 3h6l4-3 1 5q4 11-8 11T4 9M9 12v1m6-1v1m-4 3h2",
    };
    if (Object.hasOwn(glyphs, key.id)) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", glyphs[key.id]);
        svg.appendChild(path);
        node.appendChild(svg);
    } else {
        const label = physicalLegend(key);
        node.appendChild(
            n("span", (el) => {
                el.className =
                    "cap-legend" + (label.length > 3 ? " cap-small" : "");
                if (key.altLabel?.trim())
                    el.appendChild(
                        n("small", (mark) => {
                            mark.textContent = key.altLabel;
                        }),
                    );
                el.append(document.createTextNode(label));
            }),
        );
    }
}

function paintKeycapLabel(
    node,
    key,
    regular,
    alternate,
    selected,
    mode,
    states,
) {
    node.setAttribute("aria-pressed", String(selected));
    bindLanguage(node, (locale) => {
        const descriptions = [key.name];
        if (regular) {
            const label = locale === "ru" ? "Переназначена" : "Remapped";
            descriptions.push(
                `${label}: ${describeKeycapRemap(regular, mode)}`,
            );
        }
        if (alternate) {
            const label =
                locale === "ru"
                    ? "Переназначен дополнительный слой"
                    : "Alternate layer remapped";
            descriptions.push(
                `${label}: ${key.altName} → ${describeKeycapRemap(alternate, mode)}`,
            );
        }
        for (const [alt, state] of states.entries()) {
            if (state === "base") continue;
            const layer = key.altID
                ? (alt
                      ? locale === "ru"
                          ? "Дополнительный слой"
                          : "Alternate layer"
                      : locale === "ru"
                        ? "Основной слой"
                        : "Main layer") + ": "
                : "";
            const source =
                state === "local"
                    ? locale === "ru"
                        ? "Правка черновика"
                        : "Draft edit"
                    : locale === "ru"
                      ? "Считанное назначение"
                      : "Read assignment";
            const entry = effectiveEntry(key, alt, alt ? alternate : regular);
            descriptions.push(
                layer + source + " → " + describeKeycapRemap(entry, mode),
            );
        }
        node.title = descriptions.join(". ");
        node.setAttribute("aria-label", descriptions.join(". "));
    });
}

// Reveal only along the board's X axis; never scroll the page or a dialog.
function revealPhysicalKey(container, cap) {
    if (!cap?.getBoundingClientRect || !container.getBoundingClientRect) return;
    const viewport = container.getBoundingClientRect(),
        key = cap.getBoundingClientRect();
    if (key.left < viewport.left + 3)
        container.scrollLeft += key.left - viewport.left - 3;
    else if (key.right > viewport.right - 3)
        container.scrollLeft += key.right - viewport.right + 3;
}
let observedBoard;
function observeBoardWidth(container) {
    if (observedBoard || typeof ResizeObserver === "undefined") return;
    let last = container.clientWidth;
    observedBoard = new ResizeObserver(() => {
        const width = container.clientWidth;
        if (width === last) return;
        last = width;
        if (!width || !window.keyboardInfo) return;
        const focused = document.activeElement;
        const cap = focused?.classList.contains("key")
            ? focused
            : window.currentKey && g("#" + window.currentKey.id);
        revealPhysicalKey(container, cap);
    });
    observedBoard.observe(container);
}

function renderKeyboard() {
    let keyboard = keyboards[window.keyboardInfo.kind];
    let container = g(".keyboard-container");
    let remap = window.config.getRemap(window.mode);
    observeBoardWidth(container);
    const scrollLeft = container.scrollLeft;
    const read = readEntries(window.mode);
    container.innerHTML = "";
    container.appendChild(
        n("div", (e) => {
            e.className = "keyboard card";
            const mode = window.mode;
            const layout = keyboard.getLayout(mode);
            const columns = layout[0].reduce((sum, k) => sum + k.width * 4, 0);
            e.style.setProperty("--board-columns", String(columns));
            e.style.setProperty("--board-rows", String(layout.length));
            const rows = layout.map(() => []);
            const preferred = keyTabStop[mode] ?? window.currentKey?.id;
            let tabCell;
            const setTabCell = (cell) => {
                if (tabCell) tabCell.node.tabIndex = -1;
                cell.node.tabIndex = 0;
                tabCell = cell;
                keyTabStop[mode] = cell.node.id;
            };
            e.setAttribute("role", "group");
            e.setAttribute("aria-describedby", "keycap-navigation-help");
            bindLanguage(e, (locale) =>
                e.setAttribute(
                    "aria-label",
                    locale === "ru"
                        ? "Раскладка клавиатуры"
                        : "Keyboard layout",
                ),
            );
            for (let currentRow in layout) {
                currentRow = Number(currentRow);
                let row = layout[currentRow];
                let currentColumn = 1;
                for (let key of row) {
                    const spacer = key.id === "__spacer";
                    // Clicking protected Fn only opens a read-only explanation.
                    const editable = canEditKey(key);
                    e.appendChild(
                        n(editable ? "button" : "div", (e) => {
                            e.id = key.id;
                            let width = key.width * 4;
                            e.setAttribute("data-color", key.color);
                            let className = "key";
                            const regular = remap[key.id];
                            const alternate = key.altID
                                ? remap[key.altID]
                                : null;
                            const states = [stateOf(key, false, remap, read)];
                            if (key.altID)
                                states.push(stateOf(key, true, remap, read));
                            const state = states.includes("local")
                                ? "local"
                                : states.includes("read")
                                  ? "read"
                                  : "base";
                            e.setAttribute("data-state", state);
                            const selected = window.currentKey?.id === key.id;
                            if (state !== "base") {
                                className += " modified";
                            }
                            if (selected) {
                                className += " selected";
                            }
                            if (key.altLabel) {
                                className += " altlabel";
                            }
                            e.className = className;
                            e.style = `

                                grid-column-start: ${currentColumn};
                                grid-column-end: ${currentColumn + width};
                                grid-row-start: ${currentRow + 1};
                                grid-row-end: ${currentRow + 2};
                                ${spacer ? "display: none;" : ""}
                            `;
                            if (spacer) {
                                e.setAttribute("aria-hidden", "true");
                            } else {
                                e.onclick = onClickKey;
                                e.setAttribute("data", JSON.stringify(key));
                            }
                            if (editable) {
                                e.type = "button";
                                e.tabIndex = -1;
                                paintKeycapLabel(
                                    e,
                                    key,
                                    regular,
                                    alternate,
                                    selected,
                                    mode,
                                    states,
                                );
                                const cell = {
                                    node: e,
                                    row: currentRow,
                                    start: currentColumn,
                                    end: currentColumn + width,
                                };
                                rows[currentRow].push(cell);
                                e.onfocus = () => {
                                    setTabCell(cell);
                                    revealPhysicalKey(container, e);
                                };
                                e.onkeydown = (event) => {
                                    if (
                                        window.captureCleanup ||
                                        event.altKey ||
                                        event.ctrlKey ||
                                        event.metaKey ||
                                        ![
                                            "ArrowLeft",
                                            "ArrowRight",
                                            "ArrowUp",
                                            "ArrowDown",
                                            "Home",
                                            "End",
                                        ].includes(event.key)
                                    )
                                        return;
                                    event.preventDefault();
                                    adjacentKeycap(
                                        rows,
                                        cell,
                                        event.key,
                                    )?.node.focus();
                                };
                            }
                            currentColumn += width;
                            paintPhysicalLegend(e, key);
                            if (state !== "base") {
                                const alt = states.indexOf(state) === 1;
                                const entry = effectiveEntry(
                                    key,
                                    alt,
                                    alt ? alternate : regular,
                                );
                                const badgeText = compactAssignment(
                                    entry,
                                    mode,
                                );
                                e.appendChild(
                                    n("span", (badge) => {
                                        badge.className = "remap-badge";
                                        badge.setAttribute(
                                            "aria-hidden",
                                            "true",
                                        );
                                        badge.textContent =
                                            (state === "local" ? "✎ " : "↳ ") +
                                            (alt ? "Fn·" : "") +
                                            badgeText;
                                    }),
                                );
                            }
                            if (!editable && !spacer) {
                                e.setAttribute("aria-label", key.name);
                                e.title = key.name;
                            }
                        }),
                    );
                }
            }
            const cells = rows.flat();
            const initial =
                cells.find((cell) => cell.node.id === preferred) ?? cells[0];
            if (initial) setTabCell(initial);
        }),
    );

    container.scrollLeft = scrollLeft ?? 0;
    const modeLabel = window.mode === "mac" ? "Mac" : "Windows";
    localizedText(
        g(".keyboard-caption"),
        `${modeLabel} draft · Tab to enter, arrows to move, Enter to select. The keyboard switch sets the active mode.`,
        `Черновик ${modeLabel} · Tab — на схему, стрелки — переход, Enter — выбор. Активный режим задаёт переключатель на клавиатуре.`,
    );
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

    const mode = window.mode;
    const read = readEntries(mode);
    const state = stateOf(key, alt, remap, read);
    const current = describeKeycapRemap(
        effectiveEntry(key, alt, remap[id]),
        mode,
    );
    const original = describeKeycapRemap(
        effectiveEntry(key, alt, read[id]),
        mode,
    );
    const title = key.id === "esc" ? "Esc" : key.name;
    const layer = n("section", (el) => {
        el.className = "editor-layer";
        el.setAttribute("data-state", state);
        const heading = key.altID
            ? alt
                ? ["Alternate layer · Fn", "Дополнительный слой · Fn"]
                : ["Main layer", "Основной слой"]
            : ["Selected key", "Выбранная клавиша"];
        const modeName = mode === "mac" ? "Mac" : "Windows";
        el.appendChild(
            words(
                "span",
                "editor-eyebrow",
                modeName + " · " + heading[0],
                modeName + " · " + heading[1],
            ),
        );
        const summary = words(
            "h3",
            "assignment-summary",
            title + " → " + current,
            title + " → " + current,
        );
        summary.id = alt ? "assignment-summary-alt" : "assignment-summary";
        summary.setAttribute("aria-live", "polite");
        el.appendChild(summary);
        const note =
            state === "local"
                ? [
                      "Draft edit · Initially read: " + original,
                      "Правка черновика · При чтении: " + original,
                  ]
                : state === "read"
                  ? ["Initially read: " + original, "При чтении: " + original]
                  : ["Base assignment", "Базовое назначение"];
        el.appendChild(words("p", "assignment-source", ...note));
    });
    container.appendChild(layer);
    layer.appendChild(
        n("div", (row) => {
            row.className = "editor-row";
            const suffix = alt ? "-alt" : "";
            const field = words(
                "label",
                "assignment-label",
                "New key",
                "Новая клавиша",
            );
            field.setAttribute("for", "keycode-selector" + suffix);
            row.appendChild(field);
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
                    } else {
                        pickerButton.setAttribute("data-value", value);
                        pickerButton.textContent = formatPreviewKey(
                            value,
                            mode,
                        );
                    }
                    pickerButton.onclick = () => openKeycodePicker(alt);
                }),
            );
            row.appendChild(
                n("button", (captureButton) => {
                    captureButton.className = "button editor-capture-control";
                    captureButton.id = alt
                        ? "editor-capture-alt"
                        : "editor-capture";
                    captureButton.setAttribute("aria-pressed", "false");
                    captureButton.setAttribute(
                        "aria-describedby",
                        "capture-help" + suffix,
                    );
                    bindLanguage(captureButton, (locale) =>
                        paintCapture(captureButton, locale),
                    );
                    captureButton.onclick = () =>
                        startKeyCapture(alt, captureButton);
                }),
            );
            const hint = words(
                "p",
                "assignment-hint",
                "Choose a key from the list or press the capture button, then type a key or chord. Esc cancels.",
                "Выбери из списка или нажми кнопку захвата, затем клавишу или сочетание. Esc отменяет захват.",
            );
            hint.id = "capture-help" + suffix;
            row.appendChild(hint);
            const combine = words(
                "span",
                "assignment-label",
                "Combine with",
                "Добавить к клавише",
            );
            combine.id = "combine-label" + suffix;
            row.appendChild(combine);
            row.appendChild(
                n("div", (chips) => {
                    chips.className = "modifier-chips";
                    chips.setAttribute("role", "group");
                    chips.setAttribute("aria-labelledby", combine.id);
                    const keyText = isRaw ? "" : formatPreviewKey(value, mode);
                    const single = editorButton(
                        isRaw ? "Key only" : keyText + " only",
                        isRaw ? "Без модификаторов" : "Только " + keyText,
                        () => {
                            if (isRaw || !currentModifiers.length) return;
                            editAssignment(alt, { modifiers: [] });
                            g("#editor-single" + suffix)?.focus({
                                preventScroll: true,
                            });
                        },
                        "modifier-chip single-chip",
                    );
                    single.id = "editor-single" + suffix;
                    single.setAttribute(
                        "aria-describedby",
                        "assignment-summary" + suffix,
                    );
                    single.disabled = isRaw;
                    single.setAttribute(
                        "aria-pressed",
                        String(!isRaw && !currentModifiers.length),
                    );
                    chips.appendChild(single);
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
                                const name = modifierName(modifierID, mode);
                                chip.textContent =
                                    mode === "mac"
                                        ? modifiers[modifierID].label +
                                          " " +
                                          name
                                        : name;
                                chip.disabled = isRaw;
                                chip.setAttribute(
                                    "aria-describedby",
                                    "assignment-summary" + suffix,
                                );
                                chip.setAttribute(
                                    "aria-pressed",
                                    String(
                                        currentModifiers.includes(modifierID),
                                    ),
                                );
                                chip.onclick = () => {
                                    if (isRaw) return;
                                    const selected = new Set(currentModifiers);
                                    if (!selected.delete(modifierID))
                                        selected.add(modifierID);
                                    editAssignment(alt, {
                                        modifiers: [...selected],
                                    });
                                    g("#" + chip.id)?.focus({
                                        preventScroll: true,
                                    });
                                };
                            }),
                        );
                    }
                }),
            );
            row.appendChild(
                words(
                    "p",
                    "assignment-hint",
                    "A check marks a selection. Press a modifier again to remove it.",
                    "Галочка означает выбор. Нажми модификатор ещё раз, чтобы убрать его.",
                ),
            );
            if (key.remappable && id !== "fn") {
                row.appendChild(remapResetButton(key, id, name, alt));
            }
        }),
    );
}

function remapResetButton(key, id, name, alt) {
    const mode = window.mode;
    const session = bridge.currentSession();
    const removal = window.config.resetUndo;
    const canUndo = removal?.mode === mode && removal.id === id;
    const control = button("", () => {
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
    if (canUndo) control.dataset.undo = "";
    bindLanguage(control, (locale) => {
        const labels = resetWords[locale];
        const target = describeKeycapRemap(effectiveEntry(key, alt), mode);
        const title = canUndo
            ? labels.undo
            : (locale === "ru" ? "Вернуть " : "Restore ") + target;
        control.innerHTML =
            edition && !canUndo
                ? locale === "ru"
                    ? "Убрать переназначение"
                    : "Remove assignment"
                : title;
        control.setAttribute("aria-label", `${control.innerHTML}: ${name}`);
    });
    return control;
}

function renderEditor() {
    let container = g(".editor-container");
    container.innerHTML = "";
    let key = window.currentKey;

    if (!key) {
        container.appendChild(
            n("div", (e) => {
                e.className = "editor-hint card";
                localizedText(
                    e,
                    "Choose a key on the diagram to change its assignment.",
                    "Выбери клавишу на схеме, чтобы изменить её назначение.",
                );
            }),
        );
        return;
    }
    if (!canEditKey(key)) {
        container.appendChild(
            n("div", (e) => {
                e.className = "editor-hint card";
                if (key.id === "fn") {
                    localizedText(
                        e,
                        "Fn is protected and cannot be edited. An existing Fn value is preserved when you save the profile.",
                        "Клавиша Fn защищена. Её нельзя изменить. Если в профиле уже есть значение Fn, оно сохранится в YAML.",
                    );
                } else {
                    localizedText(
                        e,
                        `The ${key.name} key cannot be remapped.`,
                        `Клавишу ${key.name} нельзя переназначить.`,
                    );
                }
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
                const removal = window.config.resetUndo;
                const removedHere =
                    removal?.mode === window.mode &&
                    (removal.id === key.id || removal.id === key.altID);
                card.appendChild(
                    n("p", (p) => {
                        p.className = "editor-reset-note";
                        p.setAttribute("aria-live", "polite");
                        const field = removedHere ? "removed" : "help";
                        localizedText(
                            p,
                            resetWords.en[field],
                            resetWords.ru[field],
                        );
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

    const identity = n("div", (el) => {
        el.className = "draft-identity";
        el.appendChild(words("h2", "", "Local draft", "Локальный черновик"));
        const status = words(
            "span",
            count ? "sync-status dirty" : "sync-status",
            `Local changes: ${count}`,
            `Изменений в черновике: ${count}`,
        );
        status.setAttribute("role", "status");
        el.appendChild(status);
    });
    const actions = n("div", (el) => {
        el.className = "action-buttons";
        const save = editorButton(
            "Download YAML profile",
            "Скачать профиль YAML",
            saveConfigFile,
            "button primary",
        );
        save.id = "editor-save";
        const revert = editorButton(
            "Undo all edits",
            "Отменить все правки",
            revertChanges,
        );
        revert.id = "editor-undo-all";
        revert.disabled = !count && !window.config.explicitEmpty.length;
        bindLanguage(revert, (lc) => {
            revert.textContent =
                lc === "ru" ? "Отменить все правки" : "Undo all edits";
        });
        const destination = n("div", (section) => {
            section.className = "draft-destination";
            const hint = words(
                "small",
                "",
                "Saves the draft to a file on your computer.",
                "Сохраняет черновик в файл на компьютере.",
            );
            hint.id = "editor-save-note";
            save.setAttribute("aria-describedby", hint.id);
            section.append(save, hint);
        });
        const hardware = n("div", (section) => {
            section.className = "draft-destination";
            if (edition) {
                edition.actions(section, {
                    modal,
                    words,
                    editorButton,
                    downloadText,
                    formatPreviewKey,
                    formatPreviewWord,
                    getMode: () => window.mode,
                    getDraft: () => window.config.marshall(),
                    changes: computeDiff(),
                    updateObserved(mode, observed) {
                        // Only the mode actually observed as changed goes into the editor.
                        // Keep the offline edits and explicit-empty intent of the other map.
                        window.deviceState = structuredClone(observed);
                        window.config.setRemap(
                            mode,
                            structuredClone(
                                observed[mode === "mac" ? "mackeys" : "keys"],
                            ),
                        );
                    },
                    render,
                });
                return;
            }
            const apply = disabledWriteButton(
                "Apply to keyboard",
                "Применить к клавиатуре",
            );
            apply.className = "button";
            apply.id = "editor-apply";
            const reason = words(
                "small",
                "",
                "Writing is disabled in this version. Your keyboard will stay unchanged.",
                "Запись отключена в этой версии. Клавиатура не изменится.",
            );
            reason.id = "editor-apply-note";
            apply.setAttribute("aria-describedby", reason.id);
            section.append(apply, reason);
        });
        el.append(revert, destination, hardware);
    });
    const note = words(
        "p",
        "draft-file-note",
        ...(edition?.undoNote ?? [
            "Undo all restores both layouts to the start of this session.",
            "Общая отмена возвращает обе раскладки к началу сеанса.",
        ]),
    );
    bar.append(identity, actions, note);
}

/** Master render: toggles onboarding vs workspace and repaints dynamic parts. */
function render() {
    // A replaced assignment control must not remain editable from an old picker.
    const lostPicker = dismissKeycodePicker && window.keyboardInfo === null;
    dismissKeycodePicker?.(false);
    // Any pending key-capture is tied to the editor being rebuilt here; cancel
    // it so a late keypress can't land on a different key (or a null one).
    if (window.captureCleanup) {
        window.captureCleanup();
    }
    let connected = window.keyboardInfo !== null;
    g(".onboarding").style.display = connected ? "none" : "flex";
    g(".workspace").style.display = connected ? "block" : "none";
    g(".action-bar").style.display = connected ? "flex" : "none";
    g(".app").setAttribute("data-page", connected ? "editor" : "landing");
    if (connected) renderStatus();
    if (connected) {
        renderToolbar();
        renderKeyboard();
        renderEditor();
        renderActionBar();
    } else {
        expandedEditorMenu = null;
        testArea = null;
        renderOnboarding();
    }
    for (const refresh of sessionPanelCallbacks) refresh();
    if (lostPicker) returnToControl();
}

// --- editing events -----------------------------------------------------

// A single source of truth: every control is rendered from the local layer.
function editAssignment(alt, change) {
    const key = window.currentKey;
    if (!canEditKey(key) || !window.keyboardInfo || (alt && !key.altID)) return;
    const id = alt ? key.altID : key.id;
    const remaps = window.config.getRemap(window.mode);
    const base = effectiveEntry(key, alt);
    const current = effectiveEntry(key, alt, remaps[id]);
    const target = change.key ?? current.key;
    if (!target) return; // No chosen code for an untouched raw word.
    const selected = change.modifiers ?? current.modifiers ?? [];
    const mods = Object.keys(modifiers).filter((id) => selected.includes(id));
    const isBase =
        target === base.key &&
        mods.length === (base.modifiers ?? []).length &&
        mods.every((id) => base.modifiers.includes(id));
    if (isBase) delete remaps[id];
    else
        remaps[id] = mods.length
            ? { key: target, modifiers: mods }
            : { key: target };
    window.config.setRemap(window.mode, remaps);
    render();
}

function onClickKey(event) {
    const control = event.currentTarget;
    window.currentKey = JSON.parse(control.getAttribute("data"));
    const editable = canEditKey(window.currentKey);
    const refocus =
        editable && (document.activeElement === control || event.detail === 0);
    const scrollLeft = g(".keyboard-container").scrollLeft;
    if (editable) keyTabStop[window.mode] = window.currentKey.id;
    render();
    if (refocus) {
        g(".keyboard-container").scrollLeft = scrollLeft;
        g(`#${window.currentKey.id}`)?.focus({ preventScroll: true });
    }
}

// --- keyboard test area -------------------------------------------------

// A scratch input to physically try out remaps. It shows what the OS
// actually receives (character + physical position) for the last key, which
// is the ground truth once a keymap is written to the keyboard.
function buildTestArea() {
    let readout;
    let lastKey = null;
    const renderReadout = (locale) => {
        const ru = locale === "ru";
        if (!lastKey) {
            readout.textContent = ru ? "Последняя клавиша: —" : "Last key: —";
            return;
        }
        readout.textContent = "";
        readout.append(
            document.createTextNode(ru ? "Символ: " : "Character: "),
            n("b", (b) => {
                b.textContent =
                    lastKey.key === " "
                        ? ru
                            ? "пробел"
                            : "space"
                        : lastKey.key;
            }),
            document.createTextNode(
                ru ? " · Позиция: " : " · Physical position: ",
            ),
            n("b", (b) => {
                b.textContent = lastKey.code || "—";
            }),
        );
    };
    return n("div", (card) => {
        card.className = "test-area card";
        card.appendChild(
            n("div", (headerRow) => {
                headerRow.className = "test-header";
                headerRow.appendChild(
                    n("span", (l) => {
                        l.className = "test-label";
                        l.id = "tester-label";
                        localizedText(
                            l,
                            "Try your keyboard",
                            "Проверь клавиатуру",
                        );
                    }),
                );
                headerRow.appendChild(
                    n("span", (hint) => {
                        hint.className = "test-hint";
                        hint.id = "tester-hint";
                        localizedText(
                            hint,
                            "Type here to see current keyboard input. Local edits do not affect it.",
                            "Введи текст, чтобы проверить клавиатуру. Изменения в черновике на ввод не влияют.",
                        );
                    }),
                );
            }),
        );
        card.appendChild(
            n("textarea", (ta) => {
                ta.className = "test-input";
                ta.setAttribute("aria-labelledby", "tester-label");
                ta.setAttribute("aria-describedby", "tester-hint");
                ta.setAttribute("rows", "3");
                bindLanguage(ta, (locale) =>
                    ta.setAttribute(
                        "placeholder",
                        locale === "ru"
                            ? "Введи текст…"
                            : "Click here and type…",
                    ),
                );
                ta.setAttribute("spellcheck", "false");
                ta.onkeydown = (ev) => {
                    // Keep only the current observation, rendered as text.
                    lastKey = { key: ev.key, code: ev.code };
                    renderReadout(language());
                };
            }),
        );
        card.appendChild(
            n("p", (e) => {
                readout = e;
                e.className = "test-readout";
                bindLanguage(e, renderReadout);
            }),
        );
        const close = editorButton("Close tester", "Закрыть поле ввода", () => {
            card.hidden = true;
            returnToControl(g("#editor-test"), "editor-tools");
        });
        close.id = "tester-close";
        card.appendChild(close);
    });
}

// --- bootstrap ----------------------------------------------------------

function showRoadmap(opener) {
    modal(
        (card, close) => {
            card.classList.add("roadmap");
            for (const [tag, en, ru] of [
                ["h3", "What's next", "В планах"],
                ["h4", "RGB Studio", "RGB Studio"],
                [
                    "p",
                    "We want to build a visual lighting editor. Pick HEX or RGB colors for keys and groups, preview animations at different speeds and directions in the browser, and share lighting profiles.",
                    "Хотим создать визуальный редактор подсветки. В нём можно будет выбирать цвета HEX и RGB для клавиш и групп, смотреть анимации в браузере, менять их скорость и направление и делиться профилями подсветки.",
                ],
                [
                    "p",
                    "Can the original Air75 V1 display per-key colors or custom animations? Both are unverified. We need to study the firmware and USB protocol.",
                    "Поддерживает ли оригинальная Air75 V1 отдельные цвета клавиш и свои анимации? Пока это не подтверждено. Нужно изучить прошивку и протокол USB.",
                ],
                ["h4", "Other priorities", "Другие задачи"],
                [
                    "p",
                    "Explore safe settings writes, improve backups, recovery and accessibility, test real keyboards on Windows and Linux, and review community suggestions.",
                    "Изучить безопасную запись настроек, улучшить резервное копирование, восстановление и доступность, проверить работу клавиатуры в Windows и Linux и учесть предложения сообщества.",
                ],
            ]) {
                card.appendChild(n(tag, (el) => localizedText(el, en, ru)));
            }
            card.appendChild(
                n("div", (row) => {
                    row.className = "modal-buttons";
                    row.appendChild(
                        n("a", (link) => {
                            link.href =
                                "https://github.com/manyfaces-coder/nuphy-legacy/blob/main/ROADMAP.md";
                            link.target = "_blank";
                            link.rel = "noopener noreferrer";
                            localizedText(
                                link,
                                "Full roadmap on GitHub",
                                "Все планы на GitHub",
                            );
                        }),
                    );
                    row.appendChild(editorButton("Close", "Закрыть", close));
                }),
            );
        },
        undefined,
        { opener },
    );
}

function projectFooter() {
    const footer = g(".preview-notices-link");
    if (!footer) return;
    // Keep the packaged, local corresponding-source/licence link from HTML.
    const notices = g(".preview-notices-link a");
    localizedText(notices, "Source and licenses", "Исходники и лицензии");
    const links = n("div", (list) => {
        list.className = "project-links";
        list.appendChild(
            n("button", (open) => {
                open.type = "button";
                open.setAttribute("aria-haspopup", "dialog");
                localizedText(open, "What's next", "В планах");
                open.onclick = () => showRoadmap(open);
            }),
        );
        for (const [label, href] of [
            ["GitHub", "https://github.com/manyfaces-coder/nuphy-legacy"],
            ["Nupsi", "https://github.com/apelleti/nupsi"],
        ]) {
            list.appendChild(
                n("a", (link) => {
                    link.href = href;
                    link.textContent = label;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                }),
            );
        }
        list.appendChild(notices);
    });
    footer.appendChild(
        n("span", (note) =>
            localizedText(
                note,
                "Unofficial project · Not affiliated with NuPhy Studio",
                "Неофициальный проект · Не связан с NuPhy Studio",
            ),
        ),
    );
    footer.appendChild(links);
}

function main() {
    applyDocumentLanguage();
    startTheme();
    // Register the polite live region before its first status update.
    toastRegion();
    let app = g(".app");
    app.innerHTML = "";

    app.appendChild(
        n("header", (header) => {
            header.className = "app-header";
            header.appendChild(
                n("div", (brand) => {
                    brand.className = "brand";
                    brand.appendChild(
                        n("i", (mark) => {
                            mark.className = "brand-mark";
                            mark.setAttribute("aria-hidden", "true");
                        }),
                    );
                    brand.appendChild(
                        n("b", (title) => {
                            title.textContent = "NuPhy";
                        }),
                    );
                    brand.appendChild(
                        n("span", (title) => {
                            title.textContent = "Legacy";
                        }),
                    );
                }),
            );
            header.appendChild(
                n("nav", (nav) => {
                    nav.className = "landing-nav";
                    bindLanguage(nav, (locale) =>
                        nav.setAttribute(
                            "aria-label",
                            locale === "ru"
                                ? "Подключение и файлы"
                                : "Connection and files",
                        ),
                    );
                    nav.appendChild(
                        n("span", (self) => {
                            self.className = "nav-current";
                            self.setAttribute("aria-current", "page");
                            localizedText(self, "Connection", "Подключение");
                        }),
                    );
                    const check = editorButton(
                        "Check snapshot",
                        "Проверить снимок",
                        pickSnapshot,
                        "nav-action nav-check",
                    );
                    const compare = languageButton(
                        (locale) => compareWords[locale].open,
                        openProfilePreview,
                        "nav-action nav-preview",
                    );
                    nav.append(check, compare);
                }),
            );
            header.appendChild(
                n("div", (right) => {
                    right.className = "header-right";
                    right.appendChild(
                        n("div", (pill) => {
                            pill.className = "status-pill";
                        }),
                    );
                    right.appendChild(languageSelect("app-language"));
                    const theme = themeControl();
                    theme.id = "app-theme";
                    right.appendChild(theme);
                }),
            );
        }),
    );
    edition?.banner(app, modal);
    projectFooter();
    app.appendChild(
        n("main", (e) => {
            e.className = "onboarding";
        }),
    );

    app.appendChild(
        n("main", (workspace) => {
            workspace.className = "workspace";
            workspace.appendChild(n("div", (e) => (e.className = "toolbar")));
            workspace.appendChild(
                n("div", (e) => (e.className = "keyboard-container")),
            );
            workspace.appendChild(
                n("p", (e) => {
                    e.className = "keyboard-caption";
                    e.id = "keycap-navigation-help";
                }),
            );
            workspace.appendChild(
                n("div", (e) => (e.className = "action-bar")),
            );
            workspace.appendChild(
                n("div", (e) => (e.className = "editor-container")),
            );
        }),
    );

    // Offline snapshot checks must never trigger even previously granted reads.
    if (bridge.isSupported()) {
        navigator.hid.addEventListener("disconnect", (event) => {
            if (!bridge.disconnect(event.device)) return;
            edition?.disconnected();
            const wasEditing = window.keyboardInfo !== null;
            const trace = activeAttempt?.trace ?? new ConnectionAttempt();
            if (!activeAttempt) trace.at("session");
            activeAttempt?.finishHold?.();
            activeAttempt = null;
            window.config.resetUndo = null;
            window.keyboardInfo = null;
            showConnectionFailure({
                ...trace.report(),
                reason: "disconnected",
                outcome: "failed",
            });
            // Do not replace the landing/guide opener on a pending-read failure.
            if (wasEditing) render();
        });
    }
    render();
    installHelp(edition?.help);
}

if (!edition || edition.isLocal()) main();
else edition.refuseOrigin();
