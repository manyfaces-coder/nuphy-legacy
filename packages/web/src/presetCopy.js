// SPDX-License-Identifier: GPL-3.0-or-later

// Display text by stable preset and option IDs. Never use the labels to apply a preset.
const commonOptions = {
    cut: ["Вырезать", "Ctrl+X в Windows, ⌘X на Mac."],
    copy: ["Копировать", "Ctrl+C в Windows, ⌘C на Mac."],
    paste: ["Вставить", "Ctrl+V в Windows, ⌘V на Mac."],
    lock: ["Заблокировать экран", "Win+L в Windows и Linux, ⌃⌘Q на Mac."],
    emoji: ["Панель эмодзи", "Win+. в Windows, ⌃⌘Пробел на Mac."],
    search: [
        "Поиск",
        "В Windows открывает «Пуск», в GNOME клавиша Super открывает обзор, на Mac — Spotlight (⌘Пробел).",
    ],
};

const groups = {
    "shortcut-modifier": {
        text: [
            "Клавиша для сочетаний",
            "Сделай копирование и вставку одной и той же физической клавишей в Windows и Mac. Модификаторы меняются местами.",
        ],
        options: {
            "default": [
                "По умолчанию",
                "Ctrl в Windows, ⌘ на Mac. Клавиши находятся в разных местах.",
            ],
            "cmd-position": [
                "Рядом с пробелом (позиция ⌘)",
                "В Windows клавиша рядом с пробелом становится Ctrl, Alt переходит в левый нижний угол. На Mac ⌘ остаётся на месте.",
            ],
            "ctrl-position": [
                "В левом нижнем углу (позиция Ctrl)",
                "На Mac нижняя левая клавиша становится ⌘, а Control переходит к пробелу. В Windows Ctrl остаётся на месте.",
            ],
        },
    },
    "letters": {
        text: [
            "Буквенные клавиши",
            "Меняет буквы местами в профиле. Подходит, если в системе выбрана US QWERTY. Если в ОС уже стоит французская AZERTY, оставь здесь QWERTY.",
        ],
        options: {
            qwerty: ["QWERTY", "Буквы соответствуют надписям на клавишах."],
            azerty: [
                "AZERTY",
                "Меняет местами A и Q, Z и W, M и точку с запятой. Это не полная французская AZERTY: точка с запятой остаётся доступной.",
            ],
        },
    },
    "capslock": {
        text: [
            "Caps Lock",
            "Доступной клавише Caps Lock можно дать другое назначение.",
        ],
        options: {
            default: ["Caps Lock", "Оставить без изменений."],
            esc: [
                "Escape",
                "Дополнительная клавиша Esc ближе к руке, удобно для Vim и терминала.",
            ],
            ctrl: ["Control", "Дополнительная клавиша Control под мизинцем."],
        },
    },
    "f-row": {
        text: [
            "Ряд F1–F12",
            "Только раскладка Windows. На Mac F5 и F6 по умолчанию управляют подсветкой.",
        ],
        options: {
            "f-keys-first": [
                "F1–F12 без Fn",
                "Мультимедиа и яркость доступны с Fn. У Fn+F3 и Fn+F4 в Windows нет назначения в обоих вариантах.",
            ],
            "media-first": [
                "Мультимедиа без Fn",
                "Громкость, воспроизведение, яркость и подсветка доступны без Fn; функциональные клавиши работают с Fn.",
            ],
        },
    },
    "scissors-key": {
        text: ["Клавиша ✂️", "Верхний ряд, слева от 🐱."],
        options: {
            ...commonOptions,
            default: ["Снимок экрана", "Print Screen в Windows, ⌘⇧4 на Mac."],
        },
    },
    "assistant-key": {
        text: [
            "Клавиша 🐱",
            "По умолчанию отправляет Win+C в Windows и Fn+Пробел на Mac. Действие зависит от системы.",
        ],
        options: {
            ...commonOptions,
            default: ["Ассистент", "Оставить без изменений."],
        },
    },
    "right-ctrl-key": {
        text: [
            "Правый Ctrl",
            "Правый Ctrl можно использовать для другого действия, сохранив левый Ctrl.",
        ],
        options: {
            ...commonOptions,
            default: ["Правый Control", "Оставить без изменений."],
        },
    },
};

export function presetCopy(group, option) {
    const source = option ?? group;
    const ru = option
        ? groups[group.id]?.options[option.id]
        : groups[group.id]?.text;
    return {
        title: [source.label, ru?.[0] ?? source.label],
        hint: [source.hint, ru?.[1] ?? source.hint],
    };
}
