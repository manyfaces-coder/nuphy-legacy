// SPDX-License-Identifier: GPL-3.0-or-later
// NuPhy Legacy, December 2026. Appearance based on the approved Air75 study.
// The existing Nupsi/Nudelta layout is the sole source of geometry and keys.
import { Air75 } from "./keyboards.js";
import "./air75LandingView.css";

const icons = {
    screenshot:
        "M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 8l12 12M8 16 20 4",
    assistant: "M4 9 5 4l4 3h6l4-3 1 5q4 11-8 11T4 9M9 12v1m6-1v1m-4 3h2",
};
const arrows = { up: "↑", left: "←", down: "↓", right: "→" };

function part(tag, name) {
    const el = document.createElement(tag);
    el.className = "air75-landing-" + name;
    return el;
}

// Format the physical legend, not its mapping, for the example Mac layout.
function legend(key) {
    if (Object.hasOwn(arrows, key.id)) return arrows[key.id];
    if (key.id === "pgup") return "PgUp";
    if (key.id === "pgdn") return "PgDn";
    if (/^[A-Z]{2,}$/.test(key.label)) {
        return key.label[0] + key.label.slice(1).toLowerCase();
    }
    return key.label;
}

function capFor(key) {
    const cap = part("span", "cap");
    cap.dataset.cap = key.id;
    cap.dataset.color = key.color;
    cap.style.gridColumn = `span ${key.width * 4}`;
    if (Object.hasOwn(icons, key.id)) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("focusable", "false");
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", icons[key.id]);
        svg.append(path);
        cap.append(svg);
        return cap;
    }
    const label = legend(key);
    if (Object.hasOwn(arrows, key.id)) cap.classList.add("is-arrow");
    if (label.length > 3) cap.classList.add("is-small");
    if (key.altLabel?.trim()) {
        const alt = part("span", "shifted");
        alt.textContent = key.altLabel;
        cap.classList.add("is-pair");
        cap.append(alt);
    }
    cap.append(label);
    return cap;
}

// No new layout or device state: both screens render the same physical caps.
const capsByView = new WeakMap();

export function setAir75Highlights(view, highlightedIds) {
    const active = new Set(highlightedIds);
    for (const [id, cap] of capsByView.get(view)) {
        if (active.has(id)) cap.setAttribute("data-highlighted", "true");
        else cap.removeAttribute("data-highlighted");
    }
}

// The shell supplies the localized text alternative and all real controls.
export function createAir75LandingView({
    cable = true,
    highlightedIds = [],
} = {}) {
    const rows = Air75.getLayout("mac");
    const root = part("div", "view");
    root.setAttribute("aria-hidden", "true");
    const columns = rows[0].reduce((n, key) => n + key.width * 4, 0);
    root.style.setProperty("--air75-columns", String(columns));

    if (cable) {
        // Locate the cable on the actual track line after Esc. Both grids share
        // their track count and physical insets; equal cap margins split the gap.
        const rail = part("div", "rail");
        const plug = part("div", "plug");
        plug.style.gridColumnStart = String(1 + rows[0][0].width * 4);
        const head = part("span", "head");
        head.textContent = "N";
        plug.append(part("span", "strain"), head, part("span", "tip"));
        rail.append(plug);
        root.append(rail);
    }

    const caps = new Map();
    const frame = part("div", "frame");
    const board = part("div", "board");
    for (const keys of rows) {
        const row = part("div", "row");
        for (const key of keys) {
            const cap = capFor(key);
            caps.set(key.id, cap);
            row.append(cap);
        }
        board.append(row);
    }
    frame.append(part("i", "led-l"), part("i", "led-r"), board);
    root.append(frame);
    capsByView.set(root, caps);
    if (highlightedIds.length) setAir75Highlights(root, highlightedIds);
    return root;
}
