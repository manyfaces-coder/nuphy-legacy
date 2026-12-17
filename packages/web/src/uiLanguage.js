// SPDX-License-Identifier: GPL-3.0-or-later
import { n } from "./tinydom.js";

let activeLanguage = navigator.language?.toLowerCase().startsWith("ru")
    ? "ru"
    : "en";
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
    if ((next !== "en" && next !== "ru") || next === activeLanguage) return;
    activeLanguage = next;
    applyDocumentLanguage();
    for (const element of document.querySelectorAll("[data-ui-language]")) {
        bindings.get(element)?.(activeLanguage);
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
