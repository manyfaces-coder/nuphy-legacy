// SPDX-License-Identifier: GPL-3.0-or-later
import { bindLanguage, language } from "./uiLanguage.js";
import { controlHelp } from "./controlHelp.js";
import "./contextHelp.css";

const controls = "button,input,select,summary,textarea,a[href]";
const text = (rule) => rule[language() === "ru" ? 2 : 1];

export function placement(rect, size, width, height) {
    const edge = 8;
    const below = rect.bottom + edge;
    const above = rect.top - size.height - edge;
    const fitsBelow = below + size.height <= height - edge;
    const preferAbove = !fitsBelow && rect.top > height - rect.bottom;
    return {
        left: Math.max(
            edge,
            Math.min(
                rect.left + (rect.width - size.width) / 2,
                width - size.width - edge,
            ),
        ),
        top: Math.max(
            edge,
            Math.min(preferAbove ? above : below, height - size.height - edge),
        ),
    };
}

// A separate reader lets touch and keyboard users inspect even disabled actions.
// List static labels only, never file names, field values or diagnostic output.
function openReader(scope, descriptions) {
    const reader = document.createElement("dialog");
    reader.className = "help-reader";
    reader.setAttribute("aria-labelledby", "help-reader-title");
    const heading = document.createElement("h2");
    heading.id = "help-reader-title";
    heading.textContent =
        language() === "ru"
            ? "Подсказки на этом экране"
            : "Help for this screen";
    const close = document.createElement("button");
    close.className = "button";
    close.textContent = language() === "ru" ? "Закрыть" : "Close";
    close.onclick = () => reader.close();
    const dismissReader = () => reader.close();
    scope.addEventListener("close", dismissReader);
    reader.onclose = () => {
        scope.removeEventListener("close", dismissReader);
        reader.remove();
    };
    const list = document.createElement("dl");
    const seen = new Map();
    for (const control of scope.querySelectorAll(controls)) {
        const tip = descriptions.get(control);
        if (
            !tip ||
            control.matches(".help-button") ||
            !control.getClientRects().length ||
            control.closest("[hidden]")
        )
            continue;
        const label = document.createElement("dt");
        const name = control.getAttribute("aria-labelledby")?.split(" ")[0];
        label.textContent =
            (name && document.getElementById(name)?.textContent) ||
            control.getAttribute("aria-label") ||
            control.labels?.[0]?.querySelector("span")?.textContent ||
            control.labels?.[0]?.textContent ||
            control.textContent;
        if (seen.has(tip)) {
            const first = seen.get(tip);
            if (
                first.textContent !== label.textContent &&
                !first.textContent.endsWith("…")
            )
                first.textContent += " · " + label.textContent + " …";
            continue;
        }
        seen.set(tip, label);
        const detail = document.createElement("dd");
        detail.textContent = tip.textContent;
        list.append(label, detail);
    }
    reader.append(close, heading, list);
    document.body.append(reader);
    reader.showModal();
}

function addReaderButton(scope, descriptions) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "help-button";
    button.textContent = "?";
    button.setAttribute("aria-haspopup", "dialog");
    bindLanguage(button, (locale) =>
        button.setAttribute(
            "aria-label",
            locale === "ru"
                ? "Подсказки на этом экране"
                : "Help for this screen",
        ),
    );
    button.onclick = () => openReader(scope, descriptions);
    // Stay within the existing tab boundaries of each modal.
    if (scope === document.body)
        scope.querySelector(".header-right").append(button);
    else if (scope.matches(".snapshot-preview"))
        scope.querySelector(".primary").before(button);
    else if (scope.matches(".air75-guide"))
        scope.querySelector(".air75-guide-close").after(button);
    else scope.querySelector("h3")?.before(button);
}

export function installHelp(extra = []) {
    if (!window.MutationObserver) return;
    const rules = [...extra, ...controlHelp];
    const descriptions = new WeakMap();
    const scopes = new WeakMap();
    let serial = 0;
    let active, timer, leaving;
    function dismiss() {
        clearTimeout(timer);
        clearTimeout(leaving);
        if (active) {
            if (active.tip.isConnected) active.tip.hidePopover?.();
            active.tip.classList.remove("is-shown");
            active = null;
        }
    }
    function describe(control) {
        const rule = rules.find(([selector]) => control.matches(selector));
        if (!rule) return;
        const scope = control.closest("dialog") || document.body;
        if (!scopes.has(scope)) {
            scopes.set(scope, new Map());
            addReaderButton(scope, descriptions);
        }
        const tips = scopes.get(scope);
        if (!tips.has(rule)) {
            const tip = document.createElement("span");
            tip.id = "control-help-" + ++serial;
            tip.className = "control-help";
            tip.setAttribute("role", "tooltip");
            tip.setAttribute("popover", "manual");
            bindLanguage(tip, () => {
                tip.textContent = text(rule);
            });
            scope.append(tip);
            tips.set(rule, tip);
        }
        const tip = tips.get(rule);
        const previous = descriptions.get(control);
        if (previous === tip) return;
        if (active?.control === control) dismiss();
        const ids = (control.getAttribute("aria-describedby") || "")
            .split(/\s+/)
            .filter((id) => id && id !== previous?.id);
        control.setAttribute("aria-describedby", [...ids, tip.id].join(" "));
        descriptions.set(control, tip);
    }
    function scan(root) {
        if (
            !(root instanceof Element) ||
            !root.isConnected ||
            root.closest(".help-reader")
        )
            return;
        if (root.matches(controls)) describe(root);
        root.querySelectorAll(controls).forEach(describe);
    }
    new MutationObserver((changes) => {
        for (const change of changes) {
            if (change.type === "attributes") describe(change.target);
            else change.addedNodes.forEach(scan);
        }
        if (active && !active.control.getClientRects().length) dismiss();
    }).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["disabled", "hidden"],
    });

    scan(document.body);

    function show(control, delay) {
        if (!control || window.captureCleanup) return;
        const tip = descriptions.get(control);
        if (!tip) return;
        dismiss();
        active = { control, tip };
        timer = setTimeout(() => {
            if (!control.getClientRects().length || window.captureCleanup)
                return dismiss();
            tip.classList.add("is-shown");
            tip.showPopover?.();
            const point = placement(
                control.getBoundingClientRect(),
                tip.getBoundingClientRect(),
                document.documentElement.clientWidth,
                window.innerHeight,
            );
            tip.style.left = point.left + "px";
            tip.style.top = point.top + "px";
        }, delay);
    }
    // Track the space between the facing edges without covering click targets.
    function inGap(event) {
        if (!active?.tip.classList.contains("is-shown")) return false;
        const a = active.control.getBoundingClientRect();
        const b = active.tip.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        return (
            x >= Math.min(a.left, b.left) &&
            x <= Math.max(a.right, b.right) &&
            ((y >= a.bottom && y <= b.top) || (y >= b.bottom && y <= a.top))
        );
    }
    function trackGap(event) {
        if (!active || event.pointerType === "touch") return;
        const { control, tip } = active;
        if (control.contains(event.target) || tip.contains(event.target))
            return;
        if (inGap(event)) {
            clearTimeout(leaving);
            active.crossing = true;
        } else if (active.crossing) {
            dismiss();
            show(event.target.closest(controls), 450);
        }
    }
    document.addEventListener("pointermove", trackGap, true);
    document.addEventListener("pointerover", (event) => {
        if (event.pointerType === "touch") return;
        if (active?.tip.contains(event.target)) {
            active.crossing = false;
            clearTimeout(leaving);
            return;
        }
        const control = event.target.closest(controls);
        if (active && active.control === control) {
            active.crossing = false;
            clearTimeout(leaving);
            return;
        }
        if (inGap(event)) return trackGap(event);
        if (control && !control.contains(event.relatedTarget))
            show(control, 450);
    });
    document.addEventListener("pointerout", (event) => {
        if (!active || event.pointerType === "touch") return;
        if (!event.relatedTarget) return dismiss();
        const { control, tip } = active;
        if (!control.contains(event.target) && !tip.contains(event.target))
            return;
        if (
            control.contains(event.relatedTarget) ||
            tip.contains(event.relatedTarget)
        )
            return;
        if (!tip.classList.contains("is-shown")) dismiss();
        else leaving = setTimeout(dismiss, 160);
    });
    document.addEventListener("focusin", (event) => {
        if (event.target.matches(":focus-visible")) show(event.target, 0);
    });
    document.addEventListener("focusout", dismiss);
    document.addEventListener(
        "keydown",
        (event) => {
            if (!active || event.isComposing || window.captureCleanup) return;
            if (
                event.key === "Escape" &&
                active.tip.classList.contains("is-shown")
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
            dismiss();
        },
        true,
    );
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener(
        "scroll",
        (event) => {
            if (
                active?.tip.classList.contains("is-shown") &&
                event.target !== active.tip
            )
                dismiss();
        },
        true,
    );
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
}
