// SPDX-License-Identifier: GPL-3.0-or-later
import { n } from "./tinydom.js";
import "./air75Guide.css";
import {
    createAir75LandingView,
    setAir75Highlights,
} from "./air75LandingView.js";
import { guideVariants } from "./air75GuideSelection.js";
import { guideEntries } from "./air75GuideData.js";
import { bindLanguage, localizedText } from "./uiLanguage.js";

import { officialManual, sections } from "./air75GuideSections.js";

const title = ["Air75 V1 Guide", "Справочник Air75 V1"];

export function air75GuideTitle(locale) {
    return title[locale?.toLowerCase().startsWith("ru") ? 1 : 0];
}

function text(tag, en, ru) {
    return n(tag, (node) => localizedText(node, en, ru));
}

function normalize(value) {
    return value.normalize("NFKC").toLowerCase().replaceAll("ё", "е");
}

// Only physical tokens participate in exact matching. A word such as
// "brightness" is prose, so "fn + brightness" remains a bilingual text search.
const arrowKeys = {
    left: "←",
    right: "→",
    up: "↑",
    down: "↓",
};

function physicalKey(token) {
    if (/^(?:\/|\?\s*\/|\/\s*\?)$/u.test(token)) return "?";
    const arrow = /^(?:arrow\s*)?(left|right|up|down)(?:\s+arrow)?$/u.exec(
        token,
    );
    if (arrow) return arrowKeys[arrow[1]];
    if (token === "\\") return "|";
    if (token === "✂️") return "✂";
    if (/^\S$/u.test(token)) return token;
    if (
        /^(?:fn|tab|shift|ctrl|control|alt|option|cmd|command|win|space|пробел|spacebar|enter|return|esc|escape|del|delete|backspace|caps\s?lock|home|end|pgup|pgdn|insert|f\d{1,2})$/u.test(
            token,
        )
    )
        return token;
}

// Parse the key field itself: A + B / C is a choice between A+B and A+C,
// never A+B+C. A slash occupying its own key position is the physical ?/ key.
// undefined means prose; an empty list is an invalid chord and never matches.
function shortcutSignatures(prefix, end) {
    if (!end) return [];
    const last = physicalKey(end);
    const choices = last
        ? [last]
        : end.split("/").map((p) => physicalKey(p.trim()));
    if (prefix.includes(undefined) || choices.includes(undefined)) return;
    if (new Set(choices).size !== choices.length) return [];
    const signatures = [];
    for (const choice of choices) {
        const keys = [...prefix, choice];
        if (new Set(keys).size !== keys.length) return [];
        signatures.push(keys.sort().join(" "));
    }
    return signatures;
}

// Index only printed combinations. Each index also selects the corresponding
// diagram, including alternatives on a single card.
const variants = new Map(
    guideEntries.map((entry) => [entry.id, guideVariants(entry)]),
);
const shortcuts = new Map();
for (const [id, options] of variants) {
    const chords = options.map(({ label }) => normalize(label[0]).split(" + "));
    if (chords.some((keys) => keys.length > 1)) {
        shortcuts.set(
            id,
            chords.map((keys) => ({
                keys,
                signature: [...keys].sort().join(" "),
            })),
        );
    }
}

const legends = new Set(
    [...shortcuts.values()].flatMap((chords) =>
        chords.flatMap((chord) => chord.keys),
    ),
);
function startsKey(key, token) {
    if (key.startsWith(token) || physicalKey(token) === key) return true;
    return Object.entries(arrowKeys).some(
        ([name, symbol]) =>
            symbol === key &&
            (name.startsWith(token) ||
                ("arrow" + name).startsWith(token.replaceAll(" ", ""))),
    );
}

// Undefined selects bilingual prose. An empty map rejects a malformed or
// impossible chord. Resolve exact matches globally before filtering by section.
function shortcutMatches(query) {
    if (!query.includes("+")) return;
    const found = new Map();
    const parts = query.split("+").map((part) => part.trim());
    const last = parts.pop();
    if (parts.some((part) => !part)) return found;
    const prefix = parts.map(physicalKey);
    // A caret edit may leave a partial legend before a separator. Once
    // all tokens look like keys, do not reinterpret that chord as prose.
    if (prefix.includes(undefined)) {
        const looksLikeKey = (part) =>
            physicalKey(part) ||
            [...legends].some((key) => startsKey(key, part));
        if ([...parts, last].every(looksLikeKey)) return found;
    }
    const exact = shortcutSignatures(prefix, last);
    if (exact?.length) {
        for (const [id, chords] of shortcuts) {
            if (exact.length !== 1 && exact.length !== chords.length) continue;
            const indices = exact.map((sig) =>
                chords.findIndex((c) => c.signature === sig),
            );
            if (!indices.includes(-1)) found.set(id, indices);
        }
        if (found.size || exact.length > 1) return found;
    }

    // While typing, follow the printed order. Only the final token may be
    // incomplete or blank. A separator always requires another key.
    for (const [id, chords] of shortcuts) {
        const indices = [];
        chords.forEach(({ keys }, index) => {
            const next = keys[prefix.length];
            if (
                next &&
                prefix.every((key, i) => key === keys[i]) &&
                startsKey(next, last)
            )
                indices.push(index);
        });
        if (indices.length) found.set(id, indices);
    }
    if (exact || found.size) return found;
}

function matches(entry, sectionNames, shortcutsFound, terms) {
    if (shortcutsFound) return shortcutsFound.has(entry.id);
    const fields = [entry.keys, entry.mode, ...sectionNames];
    for (const { title, description, aliases } of [entry.en, entry.ru]) {
        fields.push(title, description, ...aliases);
    }
    const corpus = normalize(fields.join(" "));
    return terms.every((term) => corpus.includes(term));
}

function guideRow(entry) {
    return n("li", (item) => {
        item.setAttribute("data-guide-entry", entry.id);
        item.appendChild(text("strong", entry.en.title, entry.ru.title));
        if (entry.keys)
            item.appendChild(n("kbd", (key) => (key.textContent = entry.keys)));
        if (entry.risk === "destructive") {
            const warning = text(
                "span",
                "Warning: resets your settings",
                "Внимание: настройки будут сброшены",
            );
            warning.className = "air75-guide-warning";
            item.appendChild(warning);
        }
        item.appendChild(text("p", entry.en.description, entry.ru.description));
    });
}

// Original text-only orientation sketch; meanings and colors are described
// in the two data-driven legend entries, not encoded by decorative colors.
function indicatorDiagram() {
    return n("div", (node) => {
        node.className = "air75-guide-diagram";
        node.append(
            text("span", "◀ Left side", "◀ Слева"),
            text("span", "Air75 V1", "Air75 V1"),
            text("span", "Right side ▶", "Справа ▶"),
        );
    });
}

/** Native modal. No bridge dependency, permission prompt or fetch. */
export function openAir75Guide(opener) {
    // A closed native dialog remains attached until its queued close event.
    if (document.querySelector("dialog.air75-guide")) return;
    let rememberPosition;
    let restorePosition;
    const dialog = n("dialog", (node) => {
        node.className = "air75-guide card";
        node.setAttribute("aria-labelledby", "air75-guide-title");
        node.setAttribute("aria-describedby", "air75-guide-scope");
        bindLanguage(node, (locale) => {
            restorePosition = rememberPosition?.();
            node.lang = locale;
        });
    });
    let closing = false;
    const close = () => {
        if (closing) return;
        closing = true;
        dialog.close();
    };
    // Backdrop events target the dialog itself, as do clicks in its padding.
    // Wait for the click so the page stays inert through pointer release.
    const outside = (event) => {
        if (event.target !== dialog) return false;
        const box = dialog.getBoundingClientRect();
        return (
            event.clientX < box.left ||
            event.clientX >= box.right ||
            event.clientY < box.top ||
            event.clientY >= box.bottom
        );
    };
    let backdropPointer = null;
    dialog.onpointerdown = (event) => {
        backdropPointer =
            event.isPrimary && event.button === 0 && outside(event)
                ? event.pointerId
                : null;
    };
    dialog.onpointercancel = () => {
        backdropPointer = null;
    };
    dialog.onclick = (event) => {
        const startedOutside =
            backdropPointer !== null && backdropPointer === event.pointerId;
        backdropPointer = null;
        if (startedOutside && outside(event)) close();
    };
    dialog.oncancel = (event) => {
        event.preventDefault();
        close();
    };
    dialog.onclose = () => {
        dialog.remove();
        if (
            opener?.isConnected !== false &&
            !document.querySelector("dialog[open]")
        )
            opener?.focus({ preventScroll: true });
    };
    const closeButton = n("button", (button) => {
        button.type = "button";
        button.className = "button air75-guide-close";
        button.textContent = "×";
        bindLanguage(button, (locale) =>
            button.setAttribute(
                "aria-label",
                locale === "ru" ? "Закрыть справочник" : "Close guide",
            ),
        );
    });
    closeButton.onclick = close;
    const heading = text("h2", ...title);
    heading.id = "air75-guide-title";
    dialog.appendChild(
        n("div", (header) => {
            header.className = "air75-guide-header";
            header.append(heading, closeButton);
        }),
    );
    const scope = text(
        "p",
        "Original Air75 only, not V2, V3 or HE. These are built-in keyboard controls. This guide works without a keyboard and never applies changes.",
        "Только для первой Air75, не для V2, V3 или HE. Здесь описаны функции самой клавиатуры. Справочник работает без подключения и не меняет настройки.",
    );
    scope.id = "air75-guide-scope";

    const input = n("input", (field) => {
        field.id = "air75-guide-search";
        field.type = "search";
        field.autocomplete = "off";
        field.setAttribute("aria-controls", "air75-guide-results");
        bindLanguage(field, (locale) => {
            field.placeholder =
                locale === "ru"
                    ? "Сон, заряд, Fn + 4…"
                    : "Sleep, battery, Fn + 4…";
        });
    });
    const selector = n("select", (select) => {
        select.id = "air75-guide-section";
        select.setAttribute("aria-controls", "air75-guide-results");
        for (const [id, en, ru] of [
            ["all", "All sections", "Все разделы"],
            ...sections,
        ]) {
            const prefix = /^\d+$/.test(id) ? `${id}. ` : "";
            const option = text("option", prefix + en, prefix + ru);
            option.value = id;
            select.appendChild(option);
        }
        select.value = "all";
    });
    const fieldLabel = (element, en, ru) =>
        n("label", (label) => {
            label.className = "air75-guide-filter";
            label.htmlFor = element.id;
            label.append(text("span", en, ru), element);
        });
    dialog.appendChild(
        n("div", (fields) => {
            fields.className = "air75-guide-fields";
            fields.append(
                fieldLabel(
                    input,
                    "Find a shortcut or setting",
                    "Найти сочетание или настройку",
                ),
                fieldLabel(selector, "Manual section", "Раздел инструкции"),
            );
        }),
    );

    const status = n("p", (node) => {
        node.id = "air75-guide-status";
        node.setAttribute("role", "status");
    });
    const clear = text("button", "Clear search", "Очистить поиск");
    clear.type = "button";
    clear.className = "air75-guide-clear button";
    clear.onclick = () => {
        input.value = "";
        updateResults();
        input.focus();
    };
    dialog.appendChild(
        n("div", (summary) => {
            summary.className = "air75-guide-summary";
            summary.append(status, clear);
        }),
    );

    const results = n("div", (node) => {
        node.id = "air75-guide-results";
        node.tabIndex = 0;
        node.setAttribute("role", "region");
        bindLanguage(node, (locale) =>
            node.setAttribute(
                "aria-label",
                locale === "ru" ? "Карточки справочника" : "Guide entries",
            ),
        );
    });
    // The reference and its physical diagram are independent of editor state.
    let active = null;
    let variant = 0;
    const board = createAir75LandingView({ cable: false, highlightedIds: [] });
    const detail = n("aside", (node) => {
        node.className = "air75-guide-detail";
        node.setAttribute("aria-labelledby", "air75-guide-current");
    });
    const eyebrow = text("p", "ON THE AIR75 V1", "НА СХЕМЕ AIR75 V1");
    eyebrow.className = "air75-guide-kicker";
    const current = n("h3", (node) => {
        node.id = "air75-guide-current";
    });
    const sequence = n("p", (node) => {
        node.id = "air75-guide-sequence";
    });
    const why = n("p", (node) => {
        node.className = "air75-guide-explanation";
    });
    const danger = text(
        "strong",
        "Warning: resets your settings",
        "Внимание: настройки будут сброшены",
    );
    danger.className = "air75-guide-detail-warning";
    const detailsText = n("div", (node) => {
        node.setAttribute("aria-live", "polite");
        node.setAttribute("aria-atomic", "true");
        node.append(eyebrow, current, sequence, danger, why);
    });
    detail.tabIndex = 0;
    const back = text(
        "button",
        "Back to selected entry",
        "К выбранной карточке",
    );
    back.type = "button";
    back.className = "air75-guide-back button";
    detail.append(detailsText, board, back);
    const renderDetail = (locale) => {
        const ru = locale === "ru";
        const opt = active && variants.get(active.id)[variant];
        current.textContent = active
            ? active[locale].title
            : ru
              ? "Нет выбранной карточки"
              : "No entry selected";
        sequence.textContent = opt
            ? opt.label[ru ? 1 : 0]
            : active
              ? ru
                  ? "Без сочетания клавиш"
                  : "No key combination"
              : "";
        sequence.hidden = !active;
        why.textContent = active
            ? active[locale].description
            : ru
              ? "Измени запрос или выбери другой раздел."
              : "Try another search or section.";
        danger.hidden = active?.risk !== "destructive";
        back.hidden = !active;
    };
    bindLanguage(detailsText, renderDetail);

    const choices = [];
    const singleColumn = () =>
        window.matchMedia?.("(max-width: 45rem), (max-height: 40rem)").matches;
    const show = (entry, index, explicitlySelected = false) => {
        const reveal =
            explicitlySelected || active !== entry || variant !== index;
        active = entry;
        variant = index;
        detail.dataset.activeEntry = entry?.id ?? "";
        detail.dataset.activeVariant = String(entry ? index : "");
        setAir75Highlights(
            board,
            entry ? (variants.get(entry.id)[index]?.ids ?? []) : [],
        );
        for (const { button, id, variantIndex, row } of choices) {
            const selected = id === entry?.id;
            button.setAttribute(
                "aria-pressed",
                String(selected && variantIndex === index),
            );
            row.dataset.selected = String(selected);
        }
        renderDetail(dialog.lang);
        // On desktop the board precedes the prose in its own scrollport.
        // Keep a reading position unless a newly requested key is clipped.
        if (reveal && detail.scrollTop > 0 && !singleColumn()) {
            const top = detail.getBoundingClientRect().top + detail.clientTop;
            const bottom = top + detail.clientHeight;
            for (const cap of board.querySelectorAll(
                '[data-highlighted="true"]',
            )) {
                const rect = cap.getBoundingClientRect();
                if (rect.top < top || rect.bottom > bottom) {
                    detail.scrollTop = 0;
                    break;
                }
            }
        }
    };
    back.onclick = () => {
        const selected = choices.find(
            (c) => c.id === active?.id && c.variantIndex === variant,
        );
        selected?.button.focus();
    };
    function choose(entry, i) {
        show(entry, i, true);
        // In the single-column layout the drawing can be many screens above
        // the chosen card. Bring the selected reference into view on an
        // explicit selection only, never while typing or switching language.
        if (singleColumn()) {
            detail.focus({ preventScroll: true });
            detail.scrollIntoView({ block: "start" });
        }
    }
    const choicesFor = (entry, row) => {
        const bar = n("div", (node) => {
            node.className = "air75-guide-choices";
        });
        const options = variants.get(entry.id);
        const labels = options.length
            ? options.map((v) => v.label)
            : [["Read entry", "О карточке"]];
        labels.forEach((label, i) => {
            const destructive = entry.risk === "destructive";
            const button = n("button", (node) => {
                node.type = "button";
                node.dataset.guideChoice = entry.id;
                node.dataset.variant = String(i);
                node.setAttribute(
                    "aria-controls",
                    "air75-guide-current air75-guide-sequence",
                );
                bindLanguage(node, (locale) => {
                    const ru = locale === "ru";
                    const chord = label[ru ? 1 : 0];
                    node.textContent = destructive
                        ? ru
                            ? "Показать на схеме"
                            : "Show on diagram"
                        : chord;
                    node.setAttribute(
                        "aria-label",
                        entry[locale].title +
                            ": " +
                            (ru ? "показать на схеме" : "show on diagram") +
                            (options.length ? " · " + chord : ""),
                    );
                });
                node.onclick = () => choose(entry, i);
            });
            choices.push({ button, id: entry.id, variantIndex: i, row });
            bar.appendChild(button);
        });
        return bar;
    };

    const groups = sections.map(([id, en, ru]) => {
        const container = n("section", (node) => {
            node.setAttribute("data-guide-section", id);
            const prefix = id === "indicators" ? "" : `${id}. `;
            const label = text("h3", prefix + en, prefix + ru);
            label.id = `air75-section-${id}`;
            node.setAttribute("aria-labelledby", label.id);
            node.appendChild(label);
            if (id === "indicators") node.appendChild(indicatorDiagram());
        });
        const list = n("ul", (node) => (node.className = "air75-guide-list"));
        const rows = guideEntries
            .filter((entry) => entry.section === id)
            .map((entry) => {
                const row = guideRow(entry);
                if (entry.risk !== "destructive") {
                    row.appendChild(choicesFor(entry, row));
                    row.onclick = (event) => {
                        if (!event.target.closest("button, a, input, select")) {
                            const first = choices.find(
                                (choice) =>
                                    choice.id === entry.id &&
                                    !choice.button.hidden,
                            );
                            if (first) choose(entry, first.variantIndex);
                        }
                    };
                }
                list.appendChild(row);
                return { entry, row };
            });
        container.appendChild(list);
        // The reset card is passive warning text only. Its separate, explicitly
        // named diagram selector is available even when browsing all sections.
        for (const { entry, row } of rows) {
            if (entry.risk === "destructive")
                container.appendChild(choicesFor(entry, row));
        }
        return { id, names: [en, ru], container, rows };
    });

    let shown = 0;
    const updateStatus = (locale) => {
        const total = guideEntries.length;
        status.textContent =
            locale === "ru"
                ? shown
                    ? `Показано ${shown} из ${total}`
                    : "Ничего не найдено."
                : shown
                  ? `${shown} of ${total} entries`
                  : "No matches.";
    };
    bindLanguage(status, updateStatus);
    function updateResults() {
        const query = normalize(input.value).trim();
        const found = shortcutMatches(query);
        const terms = query.split(/[\s+]+/u).filter(Boolean);
        const batteryFirst = /^(?:заряд|батаре|battery|charg)/u.test(query);
        const order = batteryFirst
            ? [
                  ...groups.filter((g) => g.id === "6"),
                  ...groups.filter((g) => g.id !== "6"),
              ]
            : groups;
        // Reorder only when filtering, never during a language change. Keep
        // the same controls, lists and rows, including for keyboard focus.
        results.textContent = "";
        shown = 0;
        const visible = [];
        for (const group of order) {
            const inSection =
                selector.value === "all" || selector.value === group.id;
            let groupCount = 0;
            for (const { entry, row } of group.rows) {
                row.hidden =
                    !inSection || !matches(entry, group.names, found, terms);
                if (!row.hidden) {
                    groupCount++;
                    visible.push(entry);
                }
            }
            group.container.hidden = groupCount === 0;
            // Keep hidden sections bound to the active language too.
            results.appendChild(group.container);
            shown += groupCount;
        }
        for (const { button, id, variantIndex, row } of choices) {
            button.hidden =
                row.hidden ||
                Boolean(found && !found.get(id)?.includes(variantIndex));
        }
        const next = visible.includes(active) ? active : (visible[0] ?? null);
        let index = next && next === active ? variant : 0;
        const eligible = next && found?.get(next.id);
        if (eligible && !eligible.includes(index)) index = eligible[0];
        show(next, index, Boolean(found?.size));
        results.scrollTop = 0;
        clear.disabled = !input.value;
        updateStatus(dialog.lang);
    }

    input.oninput = updateResults;
    selector.onchange = updateResults;
    updateResults();
    const reader = n("div", (node) => {
        node.className = "air75-guide-reader";
        node.append(detail, results);
    });
    dialog.append(reader, scope);
    // Reflowing translated text above a scrolled result should leave the
    // reader on the same card. The dialog's language binding runs first;
    // this last binding restores the card after descendant labels update.
    rememberPosition = () => {
        // Capture what is actually being read, whether the result list, the
        // detail panel, or (on a small viewport) the whole dialog scrolls.
        const restore = [];
        for (const [scroller, anchors] of [
            [
                dialog,
                ".air75-guide-header, .air75-guide-fields, .air75-guide-summary, #air75-guide-current, #air75-guide-sequence, .air75-guide-explanation, .air75-guide-detail .air75-landing-view, li:not([hidden]), #air75-guide-scope, a",
            ],
            [results, "li:not([hidden])"],
            [
                detail,
                ".air75-landing-view, #air75-guide-current, #air75-guide-sequence, .air75-guide-explanation",
            ],
        ]) {
            if (!(scroller.scrollTop > 0)) continue;
            const top = scroller.getBoundingClientRect().top;
            const anchor = [...scroller.querySelectorAll(anchors)].find(
                (el) => el.getBoundingClientRect().bottom > top,
            );
            if (!anchor) continue;
            const before = anchor.getBoundingClientRect().top;
            restore.push(() => {
                scroller.scrollTop +=
                    anchor.getBoundingClientRect().top - before;
            });
        }
        return () => restore.forEach((apply) => apply());
    };
    const source = n("a", (node) => {
        bindLanguage(node, (locale) => {
            node.textContent =
                locale === "ru"
                    ? "Официальное руководство NuPhy Air75 (PDF, откроется отдельно)"
                    : "Official NuPhy Air75 Quick Guide (PDF, opens externally)";
            restorePosition?.();
            restorePosition = undefined;
        });
    });
    source.href = officialManual;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    dialog.appendChild(source);
    dialog.onkeydown = (event) => {
        if (event.key === "Escape" && !event.isComposing) {
            event.preventDefault();
            close();
        } else if (
            event.key === "Tab" &&
            event.shiftKey &&
            document.activeElement === closeButton
        ) {
            event.preventDefault();
            source.focus();
        } else if (
            event.key === "Tab" &&
            !event.shiftKey &&
            document.activeElement === source
        ) {
            event.preventDefault();
            closeButton.focus();
        }
    };
    document.body.appendChild(dialog);
    dialog.showModal();
    input.focus();
}
