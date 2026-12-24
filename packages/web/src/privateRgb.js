// SPDX-License-Identifier: GPL-3.0-or-later
// Task 15A · 2026-12-24. Private entry only. The visual preview never uses keyboard events.
import { createAir75LandingView } from "./air75LandingView.js";
import { bindLanguage, localizedText } from "./uiLanguage.js";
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
// 15B · Screen swatches and draft values use the same unmodified RGB triplets.
const presets = [
    ["#FF0000", "Red", "Красный"],
    ["#FF8000", "Orange", "Оранжевый"],
    ["#FFFF00", "Yellow", "Жёлтый"],
    ["#00FF00", "Green", "Зелёный"],
    ["#00FFFF", "Cyan", "Бирюзовый"],
    ["#0080FF", "Light Blue", "Голубой"],
    ["#0000FF", "Blue", "Синий"],
    ["#8000FF", "Purple", "Фиолетовый"],
    ["#FF0080", "Pink", "Розовый"],
    ["#FFFFFF", "White", "Белый"],
];
let rgbMemory = { effect: 1, color: presets[4][0] };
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
    let admitted = false,
        autoConsent = false;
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
            hex.setAttribute("aria-describedby", "rgb-status");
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
            const assent = rgbText("p", "", "");
            assent.id = "rgb-assent";
            warning.id = "rgb-risk";
            const order = row("rgb-order");
            order.id = "rgb-steps";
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
            const more = document.createElement("details");
            more.className = "rgb-details";
            more.id = "rgb-options";
            const checkbox = (id, en, ru) => {
                const box = document.createElement("input");
                box.id = id;
                box.type = "checkbox";
                // A scripted click can otherwise produce a trusted change event.
                box.onclick = (event) => {
                    if (!event.isTrusted) event.preventDefault();
                };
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
            const auto = checkbox(
                "rgb-auto",
                "Automatically save and verify palette backups in this browser while RGB is open. Anyone using this profile can read them. Clearing site data deletes them.",
                "Пока открыто окно RGB, автоматически сохранять и проверять копии палитры в браузере. Они доступны всем пользователям профиля и исчезнут при очистке данных сайта.",
            );
            const eligible = () =>
                admitted &&
                ready.box.checked &&
                available() &&
                document.visibilityState === "visible";
            const matchesDraft = (color) =>
                valid() &&
                hex.value.toUpperCase() === color &&
                pick.value.toUpperCase() === color;

            const setup = document.createElement("details");
            setup.className = "rgb-details rgb-setup";
            setup.open = true;
            const setupLabel = rgbText("summary", "", "");
            setup.append(setupLabel, ready.wrap, auto.wrap);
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
                        "Static draft · LED colors may differ",
                        "Черновик постоянного света · Цвет светодиодов может отличаться",
                    );
                else
                    update(
                        preview,
                        "Preview · Click a key on the diagram",
                        "Предпросмотр · Нажми клавишу на схеме",
                    );
                for (const field of editing) field.disabled = running;
                const connected = available() && !running;
                panel.hidden = !solid || !!plan || running || !connected;
                if (admitted && autoConsent)
                    update(
                        setupLabel,
                        "USB setup · Automatic backups on",
                        "Условия USB · Автокопии включены",
                    );
                else
                    update(
                        setupLabel,
                        "USB setup and backup options",
                        "Подключение по USB и резервные копии",
                    );
                ready.box.disabled = auto.box.disabled = !connected || !!plan;
                seen.disabled = running;
                facts.hidden = seenRow.hidden = !live || !solid || running;
                more.hidden = !solid || !!plan || running || !connected;
                if (live) {
                    update(
                        stored,
                        "Last read · Preset 2 · " + live.stored,
                        "Последнее чтение · Цвет №2 · " + live.stored,
                    );
                    const pos =
                        live.index === 7
                            ? ["Multicolor", "Многоцветный"]
                            : [
                                  "Position " + (live.index + 1),
                                  "Позиция " + (live.index + 1),
                              ];
                    update(selected, pos[0], pos[1]);
                }
                const blocked = !eligible() || running || !!plan;
                red.disabled = blocked;
                apply.disabled = blocked || !valid();
                manager.hidden = running || !!plan || !!lastRgbWarning;
                done.hidden = running || !!plan;
                check.hidden = !plan || running;
                backup.hidden = !plan?.replace || verified;
                localBackup.disabled = verified || download.disabled;
                receipt.hidden = !!plan || running;
                confirm.disabled = !eligible() || running || !plan || !verified;
                cancel.disabled = running;
                buttons.hidden = !!plan && !running;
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
                else if (!admitted)
                    message(
                        "Check the USB setup above to enable Apply color.",
                        "Подтверди условия подключения выше, чтобы применить цвет.",
                    );
                else
                    message(
                        "You’ll review the change before writing. A new confirmation replaces the last receipt.",
                        "Перед записью можно проверить изменения. Новое подтверждение заменит последний отчёт.",
                    );
            };
            const discard = () => {
                if (plan) bridge.discardRgbReview();
                plan = null;
                verified = false;
                manager.open = false;
                more.open = false;
                releaseFile();
                file.value = "";
                file.disabled = true;
            };
            const stop = (reason) => {
                running = false;
                live = null;
                bridge.stopStatic();
                discard();
                lastRgbWarning ??= reason;
                onStop(lastRgbWarning);
                if (!closed) {
                    sync();
                    availability();
                    done.focus({ preventScroll: true });
                    feedback.scrollIntoView?.({ block: "nearest" });
                }
            };
            const change = (effect, color, keepText = false) => {
                if (closed) return;
                if (running) return interrupt();
                if (plan) live = null;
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
            const palette = presets.map(([color, en, ru], index) => {
                const swatch = rgbButton(
                    "rgb-swatch-" + index,
                    color,
                    color,
                    () => change(rgbMemory.effect, color),
                );
                bindLanguage(swatch, (locale) => {
                    const name = (locale === "ru" ? ru : en) + " · " + color;
                    swatch.title = name;
                    swatch.setAttribute("aria-label", name);
                });
                swatch.style.setProperty("--tone", color);
                swatches.append(swatch);
                editing.push(swatch);
                return [swatch, color];
            });
            pick.oninput = () => change(rgbMemory.effect, pick.value);
            hex.oninput = () => change(rgbMemory.effect, hex.value, true);
            // No operation may inherit an earlier read, even after Cancel or a no-op.
            const busy = (en, ru) => {
                running = true;
                sync();
                message(en, ru, "progress");
                halt.focus({ preventScroll: true });
                halt.scrollIntoView({ block: "nearest" });
            };
            const stopped = (en, ru) => stop(stopMessage(en, ru));
            const stale = () =>
                stopped(
                    "Preparation expired. No settings write.",
                    "Данные устарели. Записи настроек не было.",
                );
            const fileError = () =>
                stopped(
                    "Palette copy not verified. No settings write.",
                    "Копия палитры не подтверждена. Записи настроек не было.",
                );
            const showReview = () => {
                running = false;
                sync();
                message(
                    ...(!verified
                        ? [
                              "Save and verify the original palette to continue.",
                              "Чтобы продолжить, сохрани и проверь исходную палитру.",
                          ]
                        : plan.replace
                          ? [
                                "Original palette backed up and verified.",
                                "Копия исходной палитры проверена.",
                            ]
                          : [
                                "Palette unchanged. No backup required.",
                                "Палитра не изменится. Копия не требуется.",
                            ]),
                );
                cancel.focus({ preventScroll: true });
                check.scrollIntoView({ block: "nearest" });
            };
            const verifyCopy = async (choice, fileToCheck) => {
                busy(
                    "Checking the palette backup…",
                    "Проверяем копию палитры…",
                );
                try {
                    if (fileToCheck)
                        await bridge.checkPaletteCopy(choice, fileToCheck);
                    else await bridge.saveLocalPalette(choice);
                } catch {
                    return fileError();
                }
                if (
                    choice !== plan ||
                    !eligible() ||
                    !matchesDraft(choice.draft)
                )
                    return stale();
                verified = true;
                download.disabled = file.disabled = true;
                releaseFile();
                showReview();
            };
            const prepare = async (event, action) => {
                const color = rgbMemory.color;
                if (
                    !(event instanceof MouseEvent) ||
                    !event.isTrusted ||
                    !eligible() ||
                    plan ||
                    running ||
                    (action === "red"
                        ? red.disabled
                        : apply.disabled || !matchesDraft(color))
                )
                    return;
                const automatic = autoConsent && auto.box.checked;
                live = null;
                seen.value = "";
                manager.open = more.open = false;
                busy(
                    "Reading RGB and checking both layouts… Keep USB connected.",
                    "Читаем RGB и проверяем обе раскладки… Не отключай USB.",
                );
                let result;
                try {
                    result = await bridge.readStatic();
                } catch {
                    return stopped(
                        "Read interrupted. Device state unknown. No settings write.",
                        "Чтение прервано. Состояние неизвестно. Записи настроек не было.",
                    );
                }
                if (result.status !== "matched")
                    return stopped(
                        "Could not verify the keyboard. Device state unknown. No settings write.",
                        "Не удалось проверить клавиатуру. Состояние неизвестно. Записи настроек не было.",
                    );
                if (!eligible() || (action === "apply" && !matchesDraft(color)))
                    return stale();
                live = result.live;
                if (live.index > 1)
                    return stopped(
                        "Unsupported position. No settings write.",
                        "Позиция не поддерживается. Записи настроек не было.",
                    );
                if (
                    action === "red"
                        ? live.index === 0
                        : live.index === 1 && live.stored === color
                ) {
                    bridge.discardRgbReview();
                    running = false;
                    sync();
                    message(
                        "Last read already matches " +
                            (action === "red" ? "#FF0000" : color) +
                            ". No settings write.",
                        "При чтении уже выбран цвет " +
                            (action === "red" ? "#FF0000" : color) +
                            ". Запись не нужна.",
                    );
                    apply.focus();
                    return;
                }
                try {
                    plan = bridge.prepareStatic(action, color);
                } catch {
                    return stale();
                }
                verified = !plan.replace;
                download.disabled = false;
                file.hidden = fileLabel.hidden = true;
                reviewStatic(plan, live, summary, order, warning);
                diffs.replaceChildren(staticDetails(plan));
                update(
                    assent,
                    (live.index === 0
                        ? "I see steady red. "
                        : "I see a steady single color. ") +
                        "The Mac switch and setup are unchanged. I approve these steps and accept the risks.",
                    (live.index === 0
                        ? "Вижу постоянный красный. "
                        : "Вижу один постоянный цвет. ") +
                        "Режим Mac и условия не изменились. Подтверждаю эти шаги и принимаю риск.",
                );
                if (plan.replace && automatic) return verifyCopy(plan);
                showReview();
            };
            const apply = rgbButton(
                "rgb-apply",
                "Apply color",
                "Применить цвет",
                (e) => prepare(e, "apply"),
            );
            const red = rgbButton(
                "rgb-red",
                "Select original red…",
                "Выбрать исходный красный…",
                (e) => prepare(e, "red"),
            );
            const cancel = rgbButton("rgb-cancel", "Cancel", "Отмена", () => {
                if (running) return;
                discard();
                live = null;
                sync();
                message(
                    "Cancelled. No settings write.",
                    "Отменено. Записи настроек не было.",
                );
                apply.focus();
            });
            const localBackup = rgbButton(
                "rgb-local",
                "Save and verify in this browser",
                "Сохранить и проверить в браузере",
                (e) => {
                    if (
                        !e.isTrusted ||
                        running ||
                        localBackup.disabled ||
                        !plan?.replace ||
                        !eligible()
                    )
                        return;
                    return verifyCopy(plan);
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
                file.disabled = true;
                if (file.files.length !== 1 || !eligible()) return fileError();
                return verifyCopy(plan, file.files[0]);
            };
            const execute = async (choice) => {
                // Consume the visible review before any await. The bridge consumes
                // the same capability and revalidates it inside its reservation.
                plan = null;
                live = null;
                busy(
                    "Applying and verifying " +
                        choice.draft +
                        "… Keep USB connected.",
                    "Записываем и проверяем " +
                        choice.draft +
                        "… Не отключай USB.",
                );
                let result;
                try {
                    result = await bridge.confirmStatic(choice);
                } catch {
                    return stopped(
                        "Outcome uncertain. Check the saved receipt.",
                        "Результат неизвестен. Проверь сохранённый отчёт.",
                    );
                }
                refresh();
                running = false;
                discard();
                if (result.status === "uncertain")
                    return stop(uncertainMessage(result, choice));
                if (result.status !== "matched") {
                    if (result.stage.startsWith("receipt"))
                        return stopped(
                            "Receipt check failed. No settings write. Export the available history.",
                            "Не удалось проверить отчёт. Записи настроек не было. Экспортируй доступную историю.",
                        );
                    if (result.stage === "backup")
                        return stopped(
                            "Backup changed. No settings write.",
                            "Копия изменилась. Записи настроек не было.",
                        );
                    return stopped(
                        "Stopped before the first settings write.",
                        "Остановлено до первой записи настроек.",
                    );
                }
                if (!sameSession())
                    return stopped("Session changed.", "Сеанс изменился.");
                live = result.live;
                sync();
                message(
                    "Readback verified · " +
                        choice.draft +
                        ". Both layouts match. Check the LEDs.",
                    "Чтение подтвердило " +
                        choice.draft +
                        ". Обе раскладки совпали. Проверь подсветку.",
                    "sent",
                );
                done.focus({ preventScroll: true });
                feedback.scrollIntoView({ block: "nearest" });
            };
            const confirm = rgbButton(
                "rgb-confirm",
                "Confirm and apply",
                "Подтвердить запись",
                (e) => {
                    if (
                        !(e instanceof MouseEvent) ||
                        !e.isTrusted ||
                        e.detail > 1 ||
                        !plan ||
                        running ||
                        confirm.disabled ||
                        !verified
                    )
                        return;
                    if (
                        !eligible() ||
                        (plan.action === "apply" && !matchesDraft(plan.draft))
                    )
                        return stale();
                    return execute(plan);
                },
            );
            confirm.setAttribute(
                "aria-describedby",
                "rgb-summary rgb-steps rgb-risk rgb-assent",
            );
            for (const { box } of [ready, auto])
                box.onchange = (e) => {
                    if (running) return interrupt();
                    if (!e.isTrusted) box.checked = false;
                    if (box === ready.box) admitted = box.checked;
                    else autoConsent = box.checked;
                    if (admitted && autoConsent) {
                        setup.open = false;
                        setupLabel.focus({ preventScroll: true });
                    }
                    discard();
                    live = null;
                    bridge.invalidatePrivateReview();
                    sync();
                    availability();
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
                admitted = ready.box.checked = false;
                autoConsent = auto.box.checked = false;
                setup.open = true;
                if (running)
                    message(
                        "Stopping… Waiting for the result.",
                        "Останавливаем операцию… Ждём результат.",
                        "progress",
                    );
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
                assent,
                cancel,
                confirm,
            );
            buttons.append(halt, done);
            actions.append(apply);
            panel.append(setup, actions);
            more.append(
                rgbText(
                    "summary",
                    "Device details and original red",
                    "Данные устройства и исходный красный",
                ),
                facts,
                seenRow,
                rgbText(
                    "p",
                    "Apply color targets preset 2, even for #FF0000. Selecting original red uses preset 1 without replacing a color.",
                    "«Применить цвет» меняет цвет №2 даже для #FF0000. Исходный красный выбирается на позиции 1 без изменения палитры.",
                ),
                red,
            );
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
                more,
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
