// SPDX-License-Identifier: GPL-3.0-or-later
// Display-only translation of the manual's printed legends. These are physical
// Air75 positions, not output mappings. Never parse operating-system setup prose.
const positions = {
    "Fn": "fn",
    "Tab": "tab",
    "S": "s",
    "W": "w",
    "R": "r",
    "1": "num1",
    "2": "num2",
    "3": "num3",
    "4": "num4",
    "←": "left",
    "→": "right",
    "↑": "up",
    "↓": "down",
    "?": "fwdslash",
    "|": "backslash",
    "]": "rbracket",
    "✂": "screenshot",
};

export function guideVariants(entry) {
    if (entry.id === "assistant") {
        return [
            {
                ids: ["assistant"],
                label: ["Assistant key", "Клавиша ассистента"],
            },
        ];
    }
    if (!entry.keys) return [];
    const parts = entry.keys.split(" + ");
    const alternatives = parts.pop().split(" / ");
    return alternatives.map((last) => {
        const tokens = [...parts, last];
        const phrase = tokens.join(" + ");
        return {
            ids: tokens.map((token) => positions[token]),
            label: [phrase, phrase],
        };
    });
}
