// SPDX-License-Identifier: GPL-3.0-or-later
// Private entry only. Editor controls call the bridge; this module has no HID handle.
import * as bridge from "./privateBridge.ts";
import { localizedText } from "./uiLanguage.js";
import "./privateEdition.css";
import { privateHelp } from "./privateHelp.js";
import { rgbBar, openRgb } from "./privateRgb.js";

const LIMIT = 65536;
const modeName = (mode) => (mode === "mac" ? "Mac" : "Windows");
const id = (node, name) => Object.assign(node, { id: name });
const make = (tag, en, ru) =>
    localizedText(document.createElement(tag), en, ru);
const show = (node, pair) => localizedText(node, ...pair);
const hex = (word) => "0x" + word.toString(16).padStart(8, "0");
const createButton = (ui, name, text, action) =>
    id(ui.editorButton(...text, action), name);
const errors = {
    "backup": [
        "Select the unmodified full JSON backup downloaded from this session. Both layouts must match.",
        "Выбери неизменённую полную копию JSON, скачанную в этом сеансе. Обе раскладки должны совпасть.",
    ],
    "size": [
        "Choose a nonempty snapshot no larger than 64 KiB.",
        "Выбери непустой снимок размером не более 64 КиБ.",
    ],
    "markers": [
        "The layout cannot be identified conservatively. Check the Mac/Windows mode keys; their assignments must not change.",
        "Не удалось надёжно различить карты. Проверь служебные позиции Mac/Windows: менять их назначения нельзя.",
    ],
    "mode": [
        "Select the same layout you intend to review.",
        "Выбери ту же раскладку, изменения которой проверяешь.",
    ],
    "protected": [
        "A protected key cannot be changed.",
        "Защищённую клавишу нельзя менять.",
    ],
    "ambiguous": [
        "This key or chord has more than one encoding or slot. Choose another assignment.",
        "У клавиши или сочетания неоднозначный код или позиция. Выбери другое назначение.",
    ],
    "raw": [
        "An unknown word cannot be edited or safely restored. Leave this position untouched.",
        "Неизвестное значение нельзя безопасно менять и возвращать. Оставь эту позицию без изменений.",
    ],
    "conflict": [
        "The draft or device data conflicts with its baseline. Nothing was sent.",
        "Черновик или данные клавиатуры не совпадают с исходными. Передачи не было.",
    ],
    "baseline": [
        "The current layouts differ from the expected pair. Stop and keep the original backup.",
        "Текущие раскладки не совпали с ожидаемыми. Остановись и сохрани исходную копию.",
    ],
    "no-recovery": [
        "This edit would prevent a checked return to the original data.",
        "Эта правка помешает проверяемому возврату исходных данных.",
    ],
    "no-change": [
        "No changes in this layout. Nothing was sent.",
        "В этой раскладке нет изменений. Передачи не было.",
    ],
    "restore": [
        "Restore requires the matching previous operation in the same session and its original backup.",
        "Для возврата нужны проверенная предыдущая операция в этом же сеансе и её исходная копия.",
    ],
    "stale": [
        "The draft, selection or session changed. The old review cannot be used.",
        "Изменился черновик, выбор или сеанс. Предыдущее согласие недействительно.",
    ],
    "lock-unavailable": [
        "This browser cannot coordinate access across tabs. Use a supported browser with the local launcher.",
        "Браузер не может согласовать доступ между вкладками. Открой локальную бету в поддерживаемом браузере.",
    ],
    "busy": [
        "Another operation is active. No second operation was started.",
        "Другая операция уже выполняется. Вторая не запущена.",
    ],
    "stopped": [
        "This workflow is stopped. Keep your original backup; do not retry, reconnect to resume, or restore.",
        "Операция остановлена. Сохрани исходную копию; не повторяй, не переподключайся для продолжения и не запускай возврат.",
    ],
    "device": [
        "H01 · The USB identifiers or product name do not match the wired Air75 V1.",
        "H01 · Имя устройства или USB-идентификаторы не совпадают с проводной Air75 V1.",
    ],
    "hid-collection": [
        "H02 · No matching top-level Air75 HID collection remains.",
        "H02 · Браузер больше не видит подходящую коллекцию HID для Air75.",
    ],
    "hid-report-5": [
        "H51 · No feature report 5 in a matching Air75 collection.",
        "H51 · В подходящих коллекциях Air75 нет отчёта HID 5.",
    ],
    "hid-size-5": [
        "H52 · Invalid description of HID report 5. Expected 5 payload bytes.",
        "H52 · Некорректное описание отчёта HID 5. Ожидаемый объём данных в байтах — 5.",
    ],
    "hid-shared-5": [
        "H53 · HID feature report 5 appears more than once.",
        "H53 · Отчёт HID 5 встречается несколько раз.",
    ],
    "hid-report-6": [
        "H61 · No feature report 6 in a matching Air75 collection.",
        "H61 · В подходящих коллекциях Air75 нет отчёта HID 6.",
    ],
    "hid-size-6": [
        "H62 · Invalid description of HID report 6. Expected 1031 payload bytes.",
        "H62 · Некорректное описание отчёта HID 6. Ожидаемый объём данных в байтах — 1031.",
    ],
    "hid-shared-6": [
        "H63 · HID feature report 6 appears more than once.",
        "H63 · Отчёт HID 6 встречается несколько раз.",
    ],
    "selection": [
        "Select one supported wired Air75 V1 only.",
        "Выбери только одну поддерживаемую проводную Air75 V1.",
    ],
    "profile": [
        "The draft contains an unsupported assignment.",
        "В черновике есть неподдерживаемое назначение.",
    ],
    "frame": [
        "A keyboard report did not have the expected format.",
        "Формат отчёта клавиатуры не совпал с ожидаемым.",
    ],
    "timeout": [
        "A keyboard operation did not finish in time.",
        "Клавиатура не завершила операцию вовремя.",
    ],
    "readback": [
        "The returned layout data did not match.",
        "Прочитанные данные раскладки не совпали.",
    ],
    "io": [
        "The keyboard operation did not complete.",
        "Операцию с клавиатурой не удалось завершить.",
    ],
    "origin": [
        "Use the private launcher at its local address.",
        "Открой бету по локальному адресу из её программы запуска.",
    ],
    "refused": [
        "The review could not be verified. No configuration was sent.",
        "Проверка не пройдена. Настройки не отправлены.",
    ],
};
const reason = (err) => {
    const code = typeof err === "string" ? err : (err?.code ?? err?.message);
    return Object.hasOwn(errors, code) ? errors[code] : errors.refused;
};
const risk = [
    "One whole 256-word layout will be sent, not just the listed keys. Use wired USB, leave the mode switch unchanged and close other configurators and tabs. An interruption can leave the keyboard unusable. Keep the backup and another input device. Physical recovery is unproven.",
    "Передаётся целая раскладка из 256 слов, а не только перечисленные клавиши. Используй проводной USB, не трогай переключатель режима, закрой другие конфигураторы и вкладки. При обрыве клавиатура может перестать работать. Сохрани копию и оставь доступным другой способ ввода. Восстановление на устройстве не проверено.",
];
const limit = [
    "Matching reads do not prove freshness, physical mode identity or persistence after power loss. Other software can interfere. Restore is a separate operation, available only after matching reads in this session; it is not emergency recovery.",
    "Совпадение чтений не доказывает их свежесть, идентичность физических режимов или сохранение после отключения питания. Другие программы могут вмешаться. Возврат доступен отдельно после совпадения чтений в этом сеансе. Это не аварийное восстановление.",
];
const unknown = [
    "Outcome unknown: transmission may have started. Stop. Keep the original backup. Do not retry, restore, reset, or reconnect to resume.",
    "Исход неизвестен: передача могла начаться. Остановись и сохрани исходную копию. Не повторяй операцию, не запускай возврат или сброс и не переподключайся для продолжения.",
];
const matched = (kind) =>
    kind === "restore"
        ? [
              "Restore readback: all 512 words matched the original backup. Physical persistence is unverified.",
              "После возврата все 512 прочитанных слов совпали с исходной копией. Сохранение на устройстве не доказано.",
          ]
        : [
              "Apply readback: all 512 words matched the reviewed result. Physical persistence is unverified. Restore requires a separate review.",
              "После применения все 512 прочитанных слов совпали с проверенным результатом. Сохранение на устройстве не доказано. Для возврата нужна отдельная проверка.",
          ];
let dialogController = null;
let resultNode;
let sending = false;
// A boundary exception is just as inconclusive as a reported post-send fault.
let inconclusive = false;
let rgbStop = null;
const stopped = () => inconclusive || bridge.privateStatus().stopped;
function report(status, pair) {
    if (!resultNode) return;
    resultNode.dataset.status = status;
    show(resultNode, pair);
}
function invalidate() {
    bridge.invalidatePrivateReview();
    dialogController?.clear();
}
function disconnected() {
    invalidate();
    if (stopped()) report("uncertain", rgbStop ?? unknown);
    else if (!sending) report("", ["", ""]);
}
// The RGB modal can finish without an editor render. Reflect the existing
// workflow stop immediately, keeping the draft and the invoking control intact.
function showRgbStop(reason) {
    rgbStop = reason;
    report("uncertain", reason);
    for (const control of document.querySelectorAll(
        "#editor-apply, #editor-restore",
    )) {
        control.disabled = true;
    }
    const hint = document.getElementById("editor-apply-note");
    if (hint) show(hint, reason);
}
function banner(app, modal) {
    const note = make(
        "aside",
        "Private beta 15B · Wired Air75 V1 only. Editing does not write. A separately confirmed action can change the physical keyboard.",
        "Приватная бета 15B · Только проводная Air75 V1. Правки черновика не записываются. Отдельно подтверждённая операция может изменить физическую клавиатуру.",
    );
    note.className = "private-banner";
    resultNode = id(document.createElement("p"), "private-result");
    resultNode.className = "private-result";
    resultNode.tabIndex = -1;
    resultNode.setAttribute("role", "status");
    resultNode.setAttribute("aria-live", "polite");
    app.append(rgbBar(note, modal, showRgbStop), resultNode);
}
function backupSteps() {
    const list = document.createElement("ol");
    list.className = "private-backup-steps";
    list.append(
        make(
            "li",
            "Download the full JSON backup.",
            "Скачай полную резервную копию в JSON.",
        ),
        make("li", "Select the downloaded file.", "Выбери скачанный файл."),
        make(
            "li",
            "Review the changes before writing.",
            "Проверь изменения перед записью.",
        ),
    );
    return list;
}

function openReview(kind, ui, opener) {
    if (sending || dialogController || stopped()) return;
    invalidate();
    const session = bridge.currentSession(),
        mode = ui.getMode(),
        display = modeName(mode);
    const sameSession = () =>
        session === bridge.currentSession() && mode === ui.getMode();
    const restoring = kind === "restore";
    let closed = false,
        serial = 0,
        plan = null,
        selected = null,
        busy = false,
        issued = restoring;
    let confirmedDraft = null,
        ownController;
    ui.modal(
        (card, close) => {
            card.append(
                make(
                    "h3",
                    restoring
                        ? "Review restore from backup"
                        : "Review keyboard changes",
                    restoring
                        ? "Проверка возврата из копии"
                        : "Проверка изменений клавиатуры",
                ),
            );
            const panel = document.createElement("div");
            panel.className = "private-panel";
            panel.id = "private-review-panel";
            const selectedCount = ui.changes.filter(
                (c) => c.mode === display,
            ).length;
            const other = ui.changes.length - selectedCount;
            const title = make(
                "p",
                `Layout: ${display}. Draft changes here: ${selectedCount}. Other layout draft changes left untouched: ${other}.`,
                `Раскладка: ${display}. Здесь правок черновика: ${selectedCount}. Правок другой раскладки, которые останутся в черновике: ${other}.`,
            );
            const file = id(
                document.createElement("input"),
                "private-backup-file",
            );
            file.type = "file";
            file.accept = ".json,application/json";
            const label = make(
                "label",
                "Select the original full JSON backup from disk",
                "Выбери исходную полную копию JSON с диска",
            );
            label.htmlFor = file.id;
            const status = id(make("p", "", ""), "private-message");
            status.setAttribute("role", "status");
            const diff = id(document.createElement("ul"), "private-diff");
            diff.className = "private-diff";
            const score = id(make("strong", "", ""), "private-change-count");
            const controls = document.createElement("div");
            controls.className = "private-review-actions";
            const download = createButton(
                ui,
                "private-backup-download",
                [
                    "Download original JSON backup",
                    "Скачать исходную копию JSON",
                ],
                async () => {
                    if (busy || restoring || closed) return;
                    invalidate();
                    const ticket = serial;
                    issued = false;
                    try {
                        const text = await bridge.exportSnapshot();
                        if (closed || ticket !== serial || !sameSession())
                            return;
                        ui.downloadText(
                            "air75-v1-original.keymap.json",
                            text,
                            "application/json",
                        );
                        bridge.markPrivateDownloadIssued(text);
                        issued = true;
                        show(status, [
                            "Select the file you just saved. A YAML profile is not a backup.",
                            "Выбери только что сохранённый файл. Профиль YAML не является резервной копией.",
                        ]);
                    } catch (e) {
                        if (!closed && ticket === serial)
                            show(status, reason(e));
                    }
                    sync();
                },
            );
            const review = createButton(
                ui,
                "private-review",
                [
                    "Verify file and review changes",
                    "Проверить файл и изменения",
                ],
                async () => {
                    if (
                        closed ||
                        busy ||
                        !issued ||
                        !file.files[0] ||
                        !sameSession()
                    )
                        return;
                    const f = file.files[0];
                    invalidatePlan(false);
                    const ticket = serial,
                        draft = structuredClone(ui.getDraft());
                    const signature = JSON.stringify(draft);
                    const owns = () =>
                        !closed &&
                        ticket === serial &&
                        sameSession() &&
                        file.files[0] === f &&
                        signature === JSON.stringify(ui.getDraft());
                    if (
                        !Number.isSafeInteger(f.size) ||
                        f.size < 1 ||
                        f.size > LIMIT
                    ) {
                        show(status, errors.size);
                        return;
                    }
                    busy = true;
                    sync();
                    try {
                        const text = await f.text();
                        if (!owns()) return;
                        const candidate = await bridge.preparePrivateReview(
                            kind,
                            mode,
                            draft,
                            text,
                        );
                        if (!owns()) return;
                        if (!candidate.diff.length) {
                            bridge.invalidatePrivateReview();
                            show(status, errors["no-change"]);
                            return;
                        }
                        plan = candidate;
                        confirmedDraft = signature;
                        selected = f;
                        show(score, [
                            `${display} · Changes: ${candidate.diff.length}`,
                            `${display} · Изменений: ${candidate.diff.length}`,
                        ]);
                        for (const {
                            key,
                            index,
                            before,
                            after,
                        } of candidate.diff) {
                            const value = (word) =>
                                `${ui.formatPreviewWord(word, mode)} (${hex(word)})`;
                            const li = document.createElement("li");
                            li.textContent = `${ui.formatPreviewKey(key, mode)} [${index}]: ${value(before)} → ${value(after)}`;
                            diff.append(li);
                        }
                        show(status, [
                            "Original backup and review verified. Nothing has been sent.",
                            "Исходная копия и план проверены. Настройки ещё не отправлялись.",
                        ]);
                    } catch (e) {
                        if (owns()) show(status, reason(e));
                    } finally {
                        if (ticket === serial) {
                            busy = false;
                            sync();
                        }
                    }
                },
            );
            const confirm = createButton(
                ui,
                "private-confirm",
                restoring
                    ? [
                          "Restore original assignments",
                          "Вернуть исходные назначения",
                      ]
                    : ["Apply to keyboard", "Применить к клавиатуре"],
                async () => {
                    if (
                        !plan ||
                        sending ||
                        busy ||
                        closed ||
                        !sameSession() ||
                        selected !== file.files[0] ||
                        confirmedDraft !== JSON.stringify(ui.getDraft())
                    ) {
                        if (!sending) invalidate();
                        return;
                    }
                    const accepted = plan;
                    // Consume synchronously. No stale button, double click, or detached
                    // panel can issue this action again.
                    plan = null;
                    sending = true;
                    busy = true;
                    sync();
                    report("pending", [
                        "Checking and comparing both full layouts…",
                        "Проверяем и сравниваем обе полные раскладки…",
                    ]);
                    let outcome;
                    try {
                        outcome = await bridge.confirmPrivateReview(accepted);
                    } catch {
                        outcome = { status: "uncertain", code: "io" };
                    }
                    sending = false;
                    busy = false;
                    if (!closed) close();
                    if (
                        outcome.status === "matched" &&
                        bridge.currentSession() === session
                    ) {
                        const current = bridge.currentPrivateRemaps();
                        if (current) ui.updateObserved(mode, current);
                        report("matched", matched(kind));
                    } else if (outcome.status === "not-attempted") {
                        const [en, ru] = reason(outcome.code);
                        report("not-attempted", [
                            "No transmission attempted. " + en,
                            "Попытки передачи не было. " + ru,
                        ]);
                    } else {
                        inconclusive = true;
                        report("uncertain", unknown);
                    }
                    ui.render();
                    resultNode?.focus({ preventScroll: false });
                },
            );
            const cancel = createButton(
                ui,
                "private-cancel",
                ["Cancel / close", "Отмена / закрыть"],
                close,
            );
            const sync = () => {
                const locked = stopped();
                file.disabled = busy || !issued || locked;
                review.disabled = busy || !issued || !file.files[0] || locked;
                download.disabled = restoring || busy || locked;
                confirm.disabled = !plan || busy || sending || locked;
            };
            function invalidatePlan(clearFile) {
                serial++;
                if (!sending) busy = false;
                plan = null;
                selected = null;
                confirmedDraft = null;
                bridge.invalidatePrivateReview();
                diff.replaceChildren();
                show(score, ["", ""]);
                if (clearFile) file.value = "";
                sync();
            }
            ownController = dialogController = {
                clear() {
                    invalidatePlan(true);
                    show(status, [
                        "The previous review is no longer valid.",
                        "Предыдущая проверка больше не действует.",
                    ]);
                },
            };
            file.onclick = () => {
                invalidatePlan(true);
                show(status, [
                    "Select the original JSON backup.",
                    "Выбери исходную копию JSON.",
                ]);
            };
            file.onchange = () => {
                invalidatePlan(false);
                show(status, ["", ""]);
            };
            file.addEventListener("cancel", (event) => {
                // File-picker cancellation bubbles. Do not let it masquerade as
                // cancelling the enclosing native dialog.
                event.stopPropagation();
                invalidatePlan(true);
                show(status, ["No file selected.", "Файл не выбран."]);
            });
            controls.append(review, confirm, cancel);
            const steps = restoring
                ? make(
                      "p",
                      "Re-select the ORIGINAL backup you downloaded before applying. This operation returns the values actually read, not factory defaults.",
                      "Повторно выбери ИСХОДНУЮ копию, скачанную до применения. Будут возвращены ранее прочитанные значения, а не заводские назначения.",
                  )
                : backupSteps();
            panel.append(title, steps);
            if (!restoring) panel.append(download);
            panel.append(
                label,
                file,
                make("p", ...risk),
                make("p", ...limit),
                score,
                diff,
                status,
                controls,
            );
            card.append(panel);
            sync();
        },
        () => {
            closed = true;
            serial++;
            plan = null;
            selected = null;
            confirmedDraft = null;
            if (dialogController === ownController) dialogController = null;
            bridge.invalidatePrivateReview();
        },
        { opener },
    );
}
function actions(section, ui) {
    const s = { ...bridge.privateStatus(), stopped: stopped() },
        name = modeName(ui.getMode());
    const count = ui.changes.filter((d) => d.mode === name).length;
    const apply = createButton(
        ui,
        "editor-apply",
        ["Review changes…", "Проверить изменения…"],
        (e) => openReview("apply", ui, e.currentTarget),
    );
    const restore = createButton(
        ui,
        "editor-restore",
        ["Restore from backup…", "Вернуть из резервной копии…"],
        (e) => openReview("restore", ui, e.currentTarget),
    );
    apply.disabled = s.stopped || s.busy || sending || s.canRestore;
    restore.disabled =
        !s.canRestore ||
        s.restoreMode !== ui.getMode() ||
        count !== 0 ||
        s.busy ||
        sending ||
        s.stopped;
    const hint = id(make("small", "", ""), "editor-apply-note");
    const pair = s.stopped
        ? (rgbStop ?? unknown)
        : s.canRestore
          ? [
                `To restore, select ${modeName(s.restoreMode)} and remove pending edits in that layout. Other layout edits are kept.`,
                `Для возврата выбери ${modeName(s.restoreMode)} и отмени правки черновика этой раскладки. Черновик другой раскладки сохранится.`,
            ]
          : [
                `${name}: ${count} draft changes. Review only this layout; nothing is sent automatically.`,
                `${name}: правок в черновике — ${count}. Проверяется только эта раскладка; автоматической записи нет.`,
            ];
    show(hint, pair);
    apply.setAttribute("aria-describedby", hint.id);
    restore.setAttribute("aria-describedby", hint.id);
    section.append(apply, restore, hint);
}
export default {
    help: privateHelp,
    openRgb: (modal, opener) => openRgb(modal, opener, showRgbStop),
    lightingHelp: [
        "Review a Static preset edit or preview Reaction offline.",
        "Проверь цвет постоянного света или посмотри реакцию на схеме.",
    ],
    actions,
    banner,
    invalidate,
    disconnected,
    editorNote: [
        "Private beta. Edits stay in the draft until you confirm a reviewed operation.",
        "Приватная бета. Правки остаются в черновике до подтверждения проверенной операции.",
    ],
    backupNote: [
        "Download both original layouts captured in this session. Draft edits and RGB are excluded.",
        "Скачать обе исходные раскладки, прочитанные в этом сеансе. Без правок черновика и RGB.",
    ],
    undoNote: [
        "Undo discards local edits in both layouts and returns the draft to the last observed data. It does not write to the keyboard.",
        "Отмена убирает локальные правки обеих раскладок и возвращает черновик к последним прочитанным данным. Ничего не записывается на клавиатуру.",
    ],
    stopped,
    problem: (err) => {
        const code = err?.code ?? err?.message;
        if (!Object.hasOwn(errors, code)) return null;
        const detail = err?.hidLayout;
        if (
            typeof detail === "string" &&
            /^V[0-9]+\/[0-9]+[ VXN0-9Bb=.,?\[\]-]{0,150}$/.test(detail) &&
            code.startsWith("hid-")
        )
            return errors[code].map((line) => line + " · " + detail);
        return errors[code];
    },
    isLocal: () =>
        location.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname),
    refuseOrigin: () =>
        document
            .querySelector(".app")
            ?.replaceChildren(
                make(
                    "p",
                    "Private beta: open the local launcher. / Приватная бета: используй локальный запуск.",
                    "Приватная бета: используй локальный запуск. / Private beta: open the local launcher.",
                ),
            ),
};
