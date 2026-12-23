// SPDX-License-Identifier: GPL-3.0-or-later
import { n } from "./tinydom.js";

const preferenceKey = "nuphy-legacy.ui-language";
function supported(value) {
    return value === "ru" || value === "en";
}
function initialLanguage() {
    try {
        const saved = window.localStorage.getItem(preferenceKey);
        if (supported(saved)) return saved;
    } catch {
        // Storage can be unavailable or disabled.
    }
    return /^ru(?:-|$)/i.test(globalThis.navigator?.language ?? "")
        ? "ru"
        : "en";
}
let activeLanguage = initialLanguage();
const bindings = new WeakMap();

export function language() {
    return activeLanguage;
}

export function applyDocumentLanguage() {
    document.documentElement.lang = activeLanguage;
}

/** Only change live text or attributes. Do not rebuild the workspace. */
export function bindLanguage(element, update) {
    bindings.set(element, update);
    element.setAttribute("data-ui-language", "");
    update(activeLanguage);
    return element;
}

export function localizedText(element, en, ru) {
    return bindLanguage(element, (locale) => {
        element.textContent = locale === "ru" ? ru : en;
    });
}

function switchLanguage(next) {
    if (!supported(next)) return;
    try {
        window.localStorage.setItem(preferenceKey, next);
    } catch {
        // Keep this session usable even if preferences cannot be written.
    }
    if (next === activeLanguage) return;
    const panel = document.querySelector(
        "dialog.modal-overlay[open],dialog.picker-card[open],dialog.snapshot-preview[open]",
    );
    const scrollers = panel
        ? [
              panel,
              ...panel.querySelectorAll(
                  ".modal-card,.picker-groups,.effect-grid,.read-diagnostic-report",
              ),
          ]
        : [];
    const offsets = scrollers.map((el) => [el, el.scrollTop, el.scrollLeft]);
    activeLanguage = next;
    applyDocumentLanguage();
    for (const element of document.querySelectorAll("[data-ui-language]")) {
        bindings.get(element)?.(activeLanguage);
    }
    for (const [el, top, left] of offsets) {
        el.scrollTop = top;
        el.scrollLeft = left;
    }
}

export function languageSelect(id) {
    return n("select", (select) => {
        select.id = id;
        select.className = "ui-language";
        for (const [value, label] of [
            ["en", "English"],
            ["ru", "Русский"],
        ]) {
            select.appendChild(
                n("option", (option) => {
                    option.value = value;
                    option.lang = value;
                    option.textContent = label;
                }),
            );
        }
        select.onchange = () => switchLanguage(select.value);
        bindLanguage(select, (locale) => {
            if (select.value !== locale) select.value = locale;
            select.setAttribute(
                "aria-label",
                locale === "ru" ? "Язык интерфейса" : "Interface language",
            );
        });
    });
}
