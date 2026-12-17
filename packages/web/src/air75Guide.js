// SPDX-License-Identifier: GPL-3.0-or-later
import { n } from "./tinydom.js";
import {
    bindLanguage,
    language,
    languageSelect,
    localizedText,
} from "./uiLanguage.js";

const officialManual =
    "https://cdn.shopify.com/s/files/1/0268/7297/1373/files/NuPhy_Air75_Quick_Guide.pdf?v=1701332157";

const words = {
    en: {
        title: "Air75 V1 Guide",
        scope: "Original NuPhy Air75 only, not V2, V3 or HE. The shortcuts below are built into the keyboard. NuPhy Legacy can read settings only over wired USB and does not apply lighting changes.",
        search: "Find a shortcut or setting",
        placeholder: "Try Bluetooth, brightness, or Fn",
        empty: "No matches.",
        count: (shown, total) => `${shown} of ${total} entries`,
        source: "Official NuPhy Air75 Quick Guide (PDF, opens externally)",
        close: "Close guide",
    },
    ru: {
        title: "Справочник Air75 V1",
        scope: "Только для первой NuPhy Air75, не для V2, V3 или HE. Сочетания работают на самой клавиатуре. NuPhy Legacy читает настройки только по USB и не меняет подсветку.",
        search: "Найти сочетание или настройку",
        placeholder: "Например: Bluetooth, яркость или Fn",
        empty: "Ничего не найдено.",
        count: (shown, total) => `Показано ${shown} из ${total}`,
        source: "Официальное руководство NuPhy Air75 (PDF, откроется отдельно)",
        close: "Закрыть справочник",
    },
};

const entries = [
    {
        id: "system-mode",
        en: [
            "Mac or Windows",
            "Set the keyboard’s system switch to match your computer. The app’s editing mode does not move that switch.",
            "layout Win macOS Apple",
        ],
        ru: [
            "Mac или Windows",
            "Выбери нужную систему физическим переключателем на клавиатуре. Выбор раскладки в приложении не меняет его положение.",
            "раскладка виндовс мак macOS",
        ],
    },
    {
        id: "wired",
        en: [
            "Wired USB",
            "Set the connection switch to wired mode and use a USB cable that carries data, not a charging-only cable.",
            "wired cable USB-C connect",
        ],
        ru: [
            "По USB",
            "Поставь переключатель подключения в проводной режим и используй USB-кабель с передачей данных, а не только зарядкой.",
            "проводное подключение кабель USB-C",
        ],
    },
    {
        id: "bluetooth",
        keys: "Fn + 1 / 2 / 3",
        en: [
            "Bluetooth slots",
            "In wireless mode, tap the combination to select a slot. Hold it for about three seconds to pair.",
            "BT wireless pair pairing channel",
        ],
        ru: [
            "Каналы Bluetooth",
            "В беспроводном режиме нажми сочетание, чтобы выбрать канал. Для сопряжения удерживай его около трёх секунд.",
            "блютуз беспроводное подключение pairing",
        ],
    },
    {
        id: "receiver",
        keys: "Fn + 4",
        en: [
            "2.4 GHz receiver",
            "Use wireless mode and the supplied USB receiver. This shortcut selects the receiver connection.",
            "dongle wireless 2.4G 2,4",
        ],
        ru: [
            "Приёмник 2,4 ГГц",
            "Включи беспроводной режим и подключи комплектный USB-приёмник. Это сочетание выбирает подключение через него.",
            "донгл адаптер беспроводное 2.4G",
        ],
    },
    {
        id: "backlight-brightness",
        keys: "Fn + ↑ / ↓",
        en: [
            "Key backlight brightness",
            "Use the up or down arrow to increase or decrease the brightness.",
            "lighting lights LED RGB up down brighter dimmer",
        ],
        ru: [
            "Яркость подсветки клавиш",
            "Стрелки вверх и вниз повышают и понижают яркость подсветки.",
            "освещение RGB LED up down",
        ],
    },
    {
        id: "backlight-effect",
        keys: "Fn + ←",
        en: [
            "Key backlight effect",
            "Use the left arrow to cycle through effects.",
            "lighting RGB mode left animation",
        ],
        ru: [
            "Эффект подсветки клавиш",
            "Стрелка влево переключает эффекты.",
            "режим анимация RGB left",
        ],
    },
    {
        id: "backlight-color",
        keys: "Fn + →",
        en: [
            "Key backlight color",
            "Use the right arrow to cycle through colors.",
            "lighting RGB colour right",
        ],
        ru: [
            "Цвет подсветки клавиш",
            "Стрелка вправо переключает цвета.",
            "окраска RGB right цвет",
        ],
    },
];

function guideLanguage(language) {
    return language?.toLowerCase().startsWith("ru") ? "ru" : "en";
}

function normalize(value) {
    return value.toLowerCase().replaceAll("ё", "е");
}

export function air75GuideTitle(language) {
    return words[guideLanguage(language)].title;
}

/** No bridge dependency, no permission prompt, no fetch. */
export function openAir75Guide(opener) {
    const dialog = n("dialog", (node) => {
        node.className = "air75-guide card";
        bindLanguage(node, (locale) => {
            node.lang = locale;
        });
        node.setAttribute("aria-labelledby", "air75-guide-title");
        node.setAttribute("aria-describedby", "air75-guide-scope");
    });
    const close = () => dialog.close();
    dialog.oncancel = (event) => {
        event.preventDefault();
        close();
    };
    dialog.onclose = () => {
        dialog.remove();
        if (opener?.isConnected !== false) opener?.focus();
    };
    dialog.appendChild(
        n("div", (header) => {
            header.className = "air75-guide-header";
            header.appendChild(
                n("h2", (title) => {
                    title.id = "air75-guide-title";
                    localizedText(title, words.en.title, words.ru.title);
                }),
            );
            header.appendChild(languageSelect("air75-guide-language"));
            header.appendChild(
                n("button", (button) => {
                    button.type = "button";
                    button.className = "button";
                    localizedText(button, words.en.close, words.ru.close);
                    button.onclick = close;
                }),
            );
        }),
    );
    dialog.appendChild(
        n("p", (scope) => {
            scope.id = "air75-guide-scope";
            localizedText(scope, words.en.scope, words.ru.scope);
        }),
    );
    const input = n("input", (field) => {
        field.id = "air75-guide-search";
        field.type = "search";
        bindLanguage(field, (locale) => {
            field.placeholder = words[locale].placeholder;
        });
        field.autocomplete = "off";
    });
    dialog.appendChild(
        n("label", (label) => {
            label.className = "air75-guide-filter";
            label.append(
                n("span", (text) =>
                    localizedText(text, words.en.search, words.ru.search),
                ),
                input,
            );
        }),
    );
    const status = n("p", (node) => {
        node.id = "air75-guide-status";
        node.setAttribute("role", "status");
    });
    const list = n("ul", (node) => {
        node.className = "air75-guide-list";
    });
    let shown = 0;
    const updateStatus = (locale) => {
        const labels = words[locale];
        status.textContent = shown
            ? labels.count(shown, entries.length)
            : labels.empty;
    };
    bindLanguage(status, updateStatus);
    input.oninput = () => {
        const terms = normalize(input.value)
            .split(/[\s+]+/)
            .filter(Boolean);
        list.textContent = "";
        shown = 0;
        for (const entry of entries) {
            const searchable = normalize(
                [entry.keys, ...entry.en, ...entry.ru].join(" "),
            );
            if (!terms.every((term) => searchable.includes(term))) continue;
            const row = n("li", (item) => {
                item.setAttribute("data-guide-entry", entry.id);
                item.appendChild(
                    n("strong", (node) => {
                        localizedText(node, entry.en[0], entry.ru[0]);
                    }),
                );
                if (entry.keys)
                    item.appendChild(
                        n("kbd", (node) => {
                            node.textContent = entry.keys;
                        }),
                    );
                item.appendChild(
                    n("p", (node) => {
                        localizedText(node, entry.en[1], entry.ru[1]);
                    }),
                );
            });
            list.appendChild(row);
            shown++;
        }
        updateStatus(language());
    };
    input.oninput();
    dialog.appendChild(status);
    dialog.appendChild(list);
    dialog.appendChild(
        n("a", (link) => {
            link.href = officialManual;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            localizedText(link, words.en.source, words.ru.source);
        }),
    );
    document.body.appendChild(dialog);
    dialog.showModal();
    input.focus();
}
