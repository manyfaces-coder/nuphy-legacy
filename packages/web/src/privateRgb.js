// SPDX-License-Identifier: GPL-3.0-or-later
// Task 14F14C · 2026-12-23. Private entry only. The visual preview never uses keyboard events.
import { createAir75LandingView } from "./air75LandingView.js";
import { localizedText } from "./uiLanguage.js";
import * as bridge from "./privateBridge.ts";
import {
    reviewStatic,
    staticDetails,
    stopMessage,
    uncertainMessage,
} from "./privateRgbReview.js";
import "./privateRgb.css";
import { receiptKey } from "./privateReceipt.ts";
import { receiptView } from "./privateReceiptView.js";

const rgbText = (tag, en, ru) =>
    localizedText(document.createElement(tag), en, ru);
const rgbButton = (id, en, ru, action) => {
    const button = rgbText("button", en, ru);
    button.type = "button";
    button.className = "button";
    button.id = id;
    button.onclick = action;
    return button;
};
let rgbMemory = { effect: 1, color: "#51E1C2" };
let rgbVisible = false;
let lastRgbWarning = null;

export function rgbBar(note, modal, onStop) {
    const bar = document.createElement("div");
    bar.className = "rgb-bar";
    const button = rgbButton("rgb-open", "RGB lighting", "Подсветка RGB", () =>
        openRgb(modal, button, onStop),
    );
    bar.append(note, button);
    return bar;
}

export function openRgb(modal, opener, onStop) {
    if (rgbVisible || bridge.privateStatus().busy) return;
    window.captureCleanup?.();
    rgbVisible = true;
    const session = bridge.currentSession();
    let plan = null,
        running = false,
        closed = false,
        onLost;
    let dirty = false;
    let live = null,
        verified = false,
        url = null,
        interrupt;
    const releaseFile = () => {
        if (url) URL.revokeObjectURL(url);
        url = null;
    };
    const lifetime = new AbortController();
    const sameSession = () => !closed && session === bridge.currentSession();
    const dialog = modal(
        (card, close) => {
            card.classList.add("rgb-card");
            const heading = rgbText(
                "h3",
                "Air75 V1 · RGB lighting",
                "Air75 V1 · Подсветка RGB",
            );
            const plate = document.createElement("div");
            plate.className = "rgb-plate";
            const board = createAir75LandingView({ cable: false });
            plate.append(board);
            const preview = rgbText("p", "", "");
            preview.className = "rgb-caption";
            const row = (name) => {
                const div = document.createElement("div");
                div.className = name;
                return div;
            };
            const group = row("rgb-controls");
            const modes = row("rgb-modes");
            const swatches = row("rgb-swatches");
            const colors = row("rgb-colors");
            const pick = document.createElement("input");
            pick.type = "color";
            pick.id = "rgb-color";
            const hex = document.createElement("input");
            hex.id = "rgb-hex";
            hex.maxLength = 7;
            hex.autocomplete = "off";
            hex.spellcheck = false;
            hex.value = rgbMemory.color;
            const label = rgbText("label", "Draft", "Черновик");
            label.htmlFor = pick.id;
            const hexLabel = rgbText("label", "HEX", "HEX");
            hexLabel.htmlFor = hex.id;
            colors.append(label, pick, hexLabel, hex);
            const feedback = rgbText("p", "", "");
            feedback.id = "rgb-status";
            feedback.setAttribute("role", "status");
            const check = row("rgb-review");
            check.hidden = true;
            const summary = rgbText("strong", "", "");
            summary.id = "rgb-summary";
            const warning = rgbText("p", "", "");
            const order = row("rgb-order");
            const diffs = row("rgb-diffs");
            const { receipt, refresh } = receiptView();
            window.addEventListener(
                "storage",
                (e) => {
                    if (!e.key || e.key.startsWith(receiptKey)) refresh();
                },
                { signal: lifetime.signal },
            );
            window.addEventListener("pageshow", refresh, {
                signal: lifetime.signal,
            });
            const buttons = row("rgb-actions");
            const editing = [pick, hex];
            const update = localizedText;
            const valid = () => /^#[0-9a-f]{6}$/i.test(hex.value);
            const available = () =>
                sameSession() &&
                !lastRgbWarning &&
                bridge.rgbAvailable() &&
                rgbMemory.effect === 1;
            const panel = row("rgb-live");
            const about = rgbText(
                "strong",
                "Experimental Static · Presets 1 and 2",
                "Постоянный свет · Эксперимент с цветами №1 и №2",
            );
            const checkbox = (id, en, ru) => {
                const box = document.createElement("input");
                box.id = id;
                box.type = "checkbox";
                const wrap = row("rgb-tick");
                const label = rgbText("label", en, ru);
                label.htmlFor = id;
                wrap.append(box, label);
                return { box, wrap, label };
            };
            const ready = checkbox(
                "rgb-ready",
                "One wired Air75 V1, Mac switch, steady single color. Other clients closed. Reading uses SET and can affect the keyboard.",
                "Одна Air75 V1 по USB, переключатель Mac, один постоянный цвет. Другие программы закрыты. Запросы SET при чтении могут повлиять на клавиатуру.",
            );
            const accepted = checkbox("rgb-accept", "", "");
            const manager = document.createElement("details");
            manager.className = "rgb-details";
            manager.id = "rgb-backups";
            const copies = row("rgb-copies");
            manager.append(
                rgbText(
                    "summary",
                    "Browser palette backups",
                    "Копии палитры в браузере",
                ),
                copies,
            );
            const facts = row("rgb-facts");
            const stored = rgbText("strong", "", ""),
                selected = rgbText("span", "", "");
            stored.id = "rgb-stored";
            selected.id = "rgb-position";
            facts.append(stored, selected);
            const seen = document.createElement("input");
            seen.id = "rgb-observed";
            seen.type = "text";
            seen.maxLength = 36;
            seen.autocomplete = "off";
            const seenLabel = rgbText(
                "label",
                "Color I see (local note)",
                "Видимый цвет (моя заметка)",
            );
            seenLabel.htmlFor = seen.id;
            const seenRow = row("rgb-seen");
            seenRow.append(seenLabel, seen);
            const file = document.createElement("input");
            file.id = "rgb-file";
            file.type = "file";
            const fileLabel = rgbText(
                "label",
                "Reselect the saved palette for a local byte check",
                "Выбери сохранённую палитру для побайтной сверки",
            );
            fileLabel.htmlFor = file.id;
            const backup = row("rgb-backup");
            const actions = row("rgb-actions");
            const flash = (target) => {
                if (!target || rgbMemory.effect !== 12) return;
                target.classList.add("rgb-pulse");
                setTimeout(() => target.classList.remove("rgb-pulse"), 560);
            };
            board.onclick = (event) =>
                flash(event.target.closest?.("[data-cap]"));
            const demo = rgbButton(
                "rgb-demo",
                "Test a key",
                "Показать на клавише",
                () => flash(board.querySelector('[data-cap="s"]')),
            );
            const sync = () => {
                const solid = rgbMemory.effect === 1;
                plate.dataset.effect = String(rgbMemory.effect);
                plate.style.setProperty("--rgb-color", rgbMemory.color);
                for (const [button, active] of [
                    [stat, solid],
                    [react, !solid],
                ])
                    button.setAttribute("aria-pressed", String(active));
                for (const [swatch, color] of palette)
                    swatch.setAttribute(
                        "aria-pressed",
                        String(color === rgbMemory.color && valid()),
                    );
                demo.hidden = solid;
                if (solid)
                    update(
                        preview,
                        "Preview · Steady backlight",
                        "Предпросмотр · Постоянный свет",
                    );
                else
                    update(
                        preview,
                        "Preview · Click a key on the diagram",
                        "Предпросмотр · Нажми клавишу на схеме",
                    );
                for (const field of editing) field.disabled = running;
                const connected = available() && !running;
                panel.hidden = !solid;
                read.disabled = !connected || !ready.box.checked || !!plan;
                ready.box.disabled = running || !connected;
                seen.disabled = running;
                actions.hidden = !live || !!plan || running || live.index > 1;
                facts.hidden = seenRow.hidden = !live;
                if (live) {
                    update(
                        stored,
                        "Stored #2 · " + live.stored,
                        "Сохранённый цвет №2 · " + live.stored,
                    );
                    const pos =
                        live.index === 7
                            ? ["Multicolor", "Многоцветный"]
                            : [
                                  "Position " + (live.index + 1),
                                  "Позиция " + (live.index + 1),
                              ];
                    update(
                        selected,
                        "Selected · " + pos[0],
                        "Выбрано · " + pos[1],
                    );
                }
                const blocked =
                    !connected ||
                    !ready.box.checked ||
                    !live ||
                    live.index > 1 ||
                    !!plan;
                red.hidden = live?.index !== 1;
                red.disabled = blocked || red.hidden;
                apply.disabled =
                    blocked ||
                    !valid() ||
                    (live.index === 1 && live.stored === rgbMemory.color);
                manager.hidden = running || !!plan || !!lastRgbWarning;
                accepted.box.disabled = !verified;
                done.disabled = running;
                check.hidden = !plan;
                backup.hidden = !plan?.replace;
                localBackup.disabled = verified || download.disabled;
                receipt.hidden = !!plan || running;
                confirm.disabled =
                    !connected ||
                    !plan ||
                    !verified ||
                    !accepted.box.checked ||
                    !ready.box.checked;
                cancel.disabled = running;
                halt.hidden = !running;
                hex.setAttribute("aria-invalid", String(!valid()));
            };
            const message = (en, ru, status = "") => {
                feedback.dataset.result = status;
                update(feedback, en, ru);
            };
            const availability = () => {
                if (lastRgbWarning) message(...lastRgbWarning, "uncertain");
                else if (!sameSession() || bridge.privateStatus().stopped)
                    message(
                        "Session stopped. Do not retry.",
                        "Сеанс остановлен. Не повторяй операцию.",
                    );
                else if (rgbMemory.effect !== 1)
                    message(
                        "Reaction is preview only.",
                        "Реакция доступна только на схеме.",
                    );
                else if (!bridge.rgbAvailable())
                    message(
                        "Preview only. Connect via USB and finish any pending keymap restore.",
                        "Только предпросмотр. Нужны подключение по USB и отсутствие ожидающего возврата раскладки.",
                    );
                else if (!valid())
                    message(
                        "Enter HEX like #0080FF.",
                        "Введи HEX в формате #0080FF.",
                    );
                else if (live?.index === 1 && live.stored === rgbMemory.color)
                    message(
                        "Preset 2 already matches the draft. Nothing to apply.",
                        "Уже выбран цвет №2 из черновика. Изменений нет.",
                    );
                else
                    message(
                        "The diagram shows the draft. Only you can check the light.",
                        "На схеме показан черновик. Видимый цвет проверь самостоятельно.",
                    );
            };
            const discard = () => {
                if (plan) bridge.discardRgbReview();
                plan = null;
                verified = false;
                manager.open = false;
                accepted.box.checked = false;
                releaseFile();
                file.value = "";
                file.disabled = true;
            };
            const stop = (reason) => {
                bridge.stopStatic();
                discard();
                lastRgbWarning ??= reason;
                onStop(lastRgbWarning);
                if (!closed) {
                    sync();
                    availability();
                    feedback.scrollIntoView?.({ block: "nearest" });
                }
            };
            const change = (effect, color, keepText = false) => {
                if (closed) return;
                if (running) return interrupt();
                if (keepText || color !== rgbMemory.color) dirty = true;
                discard();
                if (!keepText) hex.value = color.toUpperCase();
                rgbMemory = {
                    effect,
                    color: valid() ? hex.value.toUpperCase() : rgbMemory.color,
                };
                pick.value = rgbMemory.color.toLowerCase();
                sync();
                availability();
            };
            const stat = rgbButton("rgb-static", "Static", "Постоянный", () =>
                change(1, rgbMemory.color),
            );
            const react = rgbButton(
                "rgb-reaction",
                "Reaction",
                "Реакция",
                () => {
                    change(12, rgbMemory.color);
                    if (!running) demo.onclick();
                },
            );
            editing.push(stat, react);
            modes.append(stat, react);
            const palette = [
                "#FF5140",
                "#FF962B",
                "#FFD43D",
                "#6FE271",
                "#51E1C2",
                "#46B9FF",
                "#586BFF",
                "#AC71FF",
                "#FF69AC",
                "#FFFFFF",
            ].map((color, index) => {
                const swatch = rgbButton(
                    "rgb-swatch-" + index,
                    color,
                    color,
                    () => change(rgbMemory.effect, color),
                );
                swatch.setAttribute("aria-label", color);
                swatch.style.setProperty("--tone", color);
                swatches.append(swatch);
                editing.push(swatch);
                return [swatch, color];
            });
            pick.oninput = () => change(rgbMemory.effect, pick.value);
            hex.oninput = () => change(rgbMemory.effect, hex.value, true);
            const perform = async (choice) => {
                running = true;
                plan = null;
                releaseFile();
                sync();
                message(
                    "Checking the keyboard. Keep USB connected.",
                    "Проверка клавиатуры. Не отключай USB.",
                );
                halt.scrollIntoView?.({ block: "nearest" });
                const result = await (choice
                    ? bridge.confirmStatic(choice)
                    : bridge.readStatic());
                refresh();
                running = false;
                discard();
                live = null;
                if (result.status === "uncertain")
                    return stop(uncertainMessage(result, choice));
                if (result.status !== "matched")
                    return stop(
                        result.stage.startsWith("receipt")
                            ? stopMessage(
                                  "Receipt check failed. No settings write. Export the available history.",
                                  "Не удалось проверить отчёт. Записи настроек не было. Экспортируй доступную историю.",
                              )
                            : result.stage === "backup"
                              ? stopMessage(
                                    "Backup changed. No settings write.",
                                    "Копия изменилась. Записи настроек не было.",
                                )
                              : stopMessage(
                                    "Stopped before the first settings write.",
                                    "Остановлено до первой записи настроек.",
                                ),
                    );
                if (!sameSession())
                    return stop(
                        stopMessage("Session changed.", "Сеанс изменился."),
                    );
                live = result.live;
                if (live.index > 1)
                    return stop(
                        stopMessage(
                            "Unsupported position.",
                            "Эта позиция не поддерживается.",
                        ),
                    );
                seen.value = "";
                if (!choice && !dirty) {
                    change(1, live.stored);
                    dirty = false;
                } else availability();
                if (choice) {
                    message(
                        "Data verified. Check the LEDs.",
                        "Данные проверены. Проверь подсветку.",
                        "sent",
                    );
                }
                sync();
                feedback.scrollIntoView?.({ block: "nearest" });
            };
            const read = rgbButton(
                "rgb-read",
                "Read RGB",
                "Считать RGB",
                (e) => {
                    if (
                        e instanceof MouseEvent &&
                        e.isTrusted &&
                        !read.disabled &&
                        available() &&
                        !running &&
                        !plan &&
                        ready.box.checked
                    )
                        void perform(null);
                },
            );
            const review = (event, action) => {
                if (
                    !(event instanceof MouseEvent) ||
                    !event.isTrusted ||
                    !available() ||
                    !live ||
                    plan ||
                    running ||
                    !ready.box.checked
                )
                    return;
                if (
                    action === "red"
                        ? red.disabled
                        : apply.disabled ||
                          !valid() ||
                          hex.value.toUpperCase() !== rgbMemory.color ||
                          pick.value.toUpperCase() !== rgbMemory.color
                )
                    return;
                try {
                    plan = bridge.prepareStatic(action, rgbMemory.color);
                } catch {
                    live = null;
                    return stop(
                        stopMessage(
                            "Plan unavailable. No settings write.",
                            "План недоступен. Записи настроек не было.",
                        ),
                    );
                }
                verified = !plan.replace;
                download.disabled = false;
                file.hidden = fileLabel.hidden = true;
                reviewStatic(plan, live, summary, order, warning);
                diffs.replaceChildren(staticDetails(plan));
                update(
                    accepted.label,
                    (live.index === 0
                        ? "I see steady red. "
                        : "I see a steady single color. ") +
                        "Mac switch and conditions unchanged. I approve the listed steps and accept the risk.",
                    (live.index === 0
                        ? "Вижу постоянный красный. "
                        : "Вижу один постоянный цвет. ") +
                        "Режим Mac и условия не изменились. Подтверждаю указанные шаги и принимаю риск.",
                );
                message(
                    "Review the steps before confirming.",
                    "Проверь шаги перед подтверждением.",
                );
                sync();
                cancel.focus();
                check.scrollIntoView?.({ block: "nearest" });
            };
            const apply = rgbButton("rgb-apply", "Apply…", "Применить…", (e) =>
                review(e, "apply"),
            );
            const red = rgbButton(
                "rgb-red",
                "Select original red…",
                "Выбрать исходный красный…",
                (e) => review(e, "red"),
            );
            const cancel = rgbButton("rgb-cancel", "Cancel", "Отмена", () => {
                if (running) return;
                discard();
                sync();
                availability();
                read.focus();
            });
            const fileError = () =>
                stop(
                    stopMessage(
                        "Palette copy not verified. No settings write.",
                        "Копия палитры не подтверждена. Записи настроек не было.",
                    ),
                );
            const backedUp = () => {
                verified = true;
                download.disabled = true;
                file.hidden = fileLabel.hidden = true;
                releaseFile();
                sync();
                message("Palette copy verified.", "Копия палитры проверена.");
            };
            const localBackup = rgbButton(
                "rgb-local",
                "Save and verify in this browser",
                "Сохранить и проверить в браузере",
                async (e) => {
                    if (!e.isTrusted || localBackup.disabled || !plan?.replace)
                        return;
                    const choice = plan;
                    localBackup.disabled = download.disabled = true;
                    try {
                        await bridge.saveLocalPalette(choice);
                        if (choice === plan && sameSession()) backedUp();
                    } catch {
                        if (choice === plan) fileError();
                    }
                },
            );
            const download = rgbButton(
                "rgb-download",
                "Download original palette",
                "Скачать исходную палитру",
                (e) => {
                    if (
                        !(e instanceof MouseEvent) ||
                        !e.isTrusted ||
                        download.disabled ||
                        !plan?.replace
                    )
                        return;
                    download.disabled = true;
                    try {
                        localBackup.disabled = true;
                        url = URL.createObjectURL(bridge.paletteCopy(plan));
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "Air75-" + Date.now() + ".palette";
                        a.click();
                        file.hidden = fileLabel.hidden = false;
                        file.disabled = false;
                    } catch {
                        fileError();
                    }
                },
            );
            file.oncancel = () => {
                if (plan && !file.disabled) fileError();
            };
            file.onchange = async (e) => {
                if (!e.isTrusted || file.disabled || !plan?.replace) return;
                const choice = plan;
                file.disabled = true;
                try {
                    if (file.files.length !== 1) return fileError();
                    await bridge.checkPaletteCopy(choice, file.files[0]);
                    if (choice !== plan || !sameSession()) return;
                    backedUp();
                } catch {
                    if (choice === plan) fileError();
                }
            };
            const confirm = rgbButton(
                "rgb-confirm",
                "Confirm plan",
                "Подтвердить запись",
                (e) => {
                    if (
                        !(e instanceof MouseEvent) ||
                        !e.isTrusted ||
                        !plan ||
                        running ||
                        confirm.disabled ||
                        !verified ||
                        !ready.box.checked ||
                        !accepted.box.checked ||
                        !available()
                    )
                        return;
                    if (
                        plan.action === "apply" &&
                        (!valid() ||
                            plan.draft !== hex.value.toUpperCase() ||
                            plan.draft !== pick.value.toUpperCase())
                    ) {
                        discard();
                        sync();
                        availability();
                        return;
                    }
                    void perform(plan);
                },
            );
            ready.box.onchange = (e) => {
                if (!e.isTrusted) ready.box.checked = false;
                discard();
                live = null;
                bridge.invalidatePrivateReview();
                sync();
                availability();
            };
            accepted.box.onchange = (e) => {
                if (!e.isTrusted || !verified) accepted.box.checked = false;
                sync();
            };
            const done = rgbButton("rgb-close", "Close", "Закрыть", () => {
                if (!running) close();
            });
            interrupt = () => {
                if (closed) return;
                const interrupted = !!plan || !!live;
                bridge.invalidatePrivateReview();
                discard();
                live = null;
                ready.box.checked = false;
                sync();
                if (!running && interrupted && !lastRgbWarning)
                    return stop(
                        stopMessage(
                            "RGB session interrupted.",
                            "Сеанс RGB прерван.",
                        ),
                    );
                if (!running) availability();
            };
            const halt = rgbButton("rgb-stop", "Stop", "Стоп", interrupt);
            const watch = { signal: lifetime.signal };
            document.addEventListener(
                "visibilitychange",
                () => {
                    if (document.hidden) interrupt();
                },
                watch,
            );
            window.addEventListener("pagehide", interrupt, watch);
            window.addEventListener(
                "storage",
                (e) => {
                    if (
                        (running || plan) &&
                        bridge.paletteStorageChanged(e.key)
                    )
                        interrupt();
                },
                watch,
            );
            document.addEventListener("freeze", interrupt, watch);
            const listCopies = () => {
                copies.replaceChildren();
                if (!manager.open || manager.hidden) return;
                try {
                    const list = bridge.paletteBackups();
                    if (!list.length)
                        copies.append(
                            rgbText(
                                "p",
                                "No browser copies.",
                                "В браузере нет копий.",
                            ),
                        );
                    for (const { key, time, legacy } of list) {
                        const entry = row("rgb-actions");
                        const stamp = new Date(time).toLocaleString();
                        const failure = () =>
                            message(
                                "Could not access this copy.",
                                "Не удалось открыть копию.",
                            );
                        const save = rgbButton(
                            "rgb-export-" + key,
                            "Export",
                            "Экспорт",
                            async (e) => {
                                if (
                                    !e.isTrusted ||
                                    running ||
                                    plan ||
                                    save.disabled ||
                                    lastRgbWarning
                                )
                                    return;
                                save.disabled = true;
                                try {
                                    const blob =
                                        await bridge.exportPalette(key);
                                    if (
                                        closed ||
                                        running ||
                                        plan ||
                                        lastRgbWarning ||
                                        !save.isConnected
                                    )
                                        return;
                                    releaseFile();
                                    url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = "Air75-" + time + ".palette";
                                    a.click();
                                } catch {
                                    if (
                                        !closed &&
                                        !running &&
                                        !plan &&
                                        !lastRgbWarning
                                    )
                                        message(
                                            "Export blocked. Missing or corrupt copy or invalid SHA-256.",
                                            "Экспорт заблокирован. Копия отсутствует, повреждена или SHA-256 не совпадает.",
                                        );
                                } finally {
                                    save.disabled = false;
                                }
                            },
                        );
                        if (legacy) {
                            save.disabled = true;
                            update(
                                save,
                                "No original digest · Export blocked",
                                "Нет исходной контрольной суммы · Экспорт заблокирован",
                            );
                        }
                        let removing = false;
                        const remove = rgbButton(
                            "rgb-delete-" + key,
                            "Delete",
                            "Удалить",
                            (e) => {
                                if (
                                    !e.isTrusted ||
                                    running ||
                                    plan ||
                                    lastRgbWarning
                                )
                                    return;
                                if (!removing) {
                                    removing = true;
                                    update(
                                        remove,
                                        "Confirm deletion",
                                        "Подтвердить удаление",
                                    );
                                    return;
                                }
                                try {
                                    bridge.removePalette(key);
                                    listCopies();
                                } catch {
                                    failure();
                                }
                            },
                        );
                        entry.append(stamp, save, remove);
                        copies.append(entry);
                    }
                } catch {
                    copies.append(
                        rgbText(
                            "p",
                            "Storage unavailable.",
                            "Хранилище недоступно.",
                        ),
                    );
                }
            };
            manager.ontoggle = listCopies;
            backup.append(
                rgbText(
                    "p",
                    "Save a copy here or download a file. Browser copies contain only the original palette. Anyone using this browser profile on this site can read them. Clearing site data removes them. Export or delete below. Copies cannot restore RGB.",
                    "Сохрани копию в браузере или скачай файл. В браузере останется только исходная палитра для этого сайта и профиля. Её могут прочитать другие пользователи профиля. Очистка данных сайта удалит её. Экспорт и удаление — в разделе «Копии палитры в браузере». Восстановить RGB из копии нельзя.",
                ),
                localBackup,
                download,
                fileLabel,
                file,
            );
            check.append(
                summary,
                order,
                warning,
                diffs,
                backup,
                accepted.wrap,
                cancel,
                confirm,
            );
            buttons.append(halt, done);
            actions.append(apply, red);
            panel.append(about, ready.wrap, read, facts, seenRow, actions);
            group.append(modes, colors, swatches);
            const line = row("rgb-line");
            line.append(preview, demo);
            card.append(
                heading,
                plate,
                line,
                group,
                panel,
                feedback,
                check,
                receipt,
                manager,
                buttons,
            );
            const targetChanged = (e) => {
                if (
                    e.device.vendorId === 0x05ac &&
                    e.device.productId === 0x024f
                )
                    interrupt();
            };
            if (navigator.hid) {
                navigator.hid.addEventListener("connect", targetChanged, watch);
                navigator.hid.addEventListener(
                    "disconnect",
                    targetChanged,
                    watch,
                );
            }
            onLost = interrupt;
            change(rgbMemory.effect, rgbMemory.color);
        },
        () => {
            lifetime.abort();
            releaseFile();
            closed = true;
            rgbVisible = false;
            bridge.invalidatePrivateReview();
            plan = null;
        },
        { opener, onSessionEnd: () => onLost?.() },
    );
    const outside = dialog.onclick;
    dialog.onclick = (e) => {
        if (running && e.target === dialog) interrupt();
        else outside(e);
    };
    const escape = dialog.oncancel;
    dialog.oncancel = (e) => {
        if (running) {
            e.preventDefault();
            interrupt();
        } else escape(e);
    };
    return dialog;
}
