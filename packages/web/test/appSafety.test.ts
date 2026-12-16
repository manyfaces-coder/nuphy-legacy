// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, expect, it, vi } from "vitest";
import {
    AIR75,
    createSnapshot,
    serializeSnapshot,
    serializeKeymapWords,
} from "@nuphy-legacy/core";

// Minimal DOM for the actual app callbacks. No browser or hardware access.
function setup() {
    const nodes: HTMLElement[] = [];
    function element(tagName: string) {
        const node = {
            tagName,
            style: {},
            appendChild: vi.fn(),
            append: vi.fn(),
            setAttribute: vi.fn(),
            click: vi.fn(),
            remove: vi.fn(),
        } as unknown as HTMLElement;
        nodes.push(node);
        return node;
    }
    const app = element("div");
    app.className = "app";
    const latest = (match: (node: HTMLElement) => boolean) =>
        nodes.slice().reverse().find(match);
    const button = (label: string) =>
        latest(
            (n) => n.tagName === "button" && n.innerHTML === label,
        ) as HTMLButtonElement;
    const click = (label: string) => {
        const target = button(label);
        return target.onclick!.call(target, {
            currentTarget: target,
        } as unknown as PointerEvent);
    };
    const doc = {
        body: element("body"),
        createElement: element,
        createTextNode: (text: string) => text,
        querySelector: (selector: string) =>
            latest((n) => n.className?.split(" ").includes(selector.slice(1))),
    };
    const state = {
        keyboardInfo: null,
        config: {} as { marshall: () => unknown },
    };
    vi.stubGlobal("window", state);
    vi.stubGlobal("document", doc);
    const report = new Uint8Array(1032);
    report[0] = 6;
    report.set(serializeKeymapWords(AIR75.defaultKeymap.win), 8);
    const response = new DataView(report.buffer);
    const fake = () => ({
        vendorId: 0x05ac,
        productId: 0x024f,
        productName: "Air75",
        collections: [{ usagePage: 0xff00, usage: 1 }],
        opened: false,
        open: vi.fn(),
        close: vi.fn(),
        sendFeatureReport: vi.fn(),
        receiveFeatureReport: vi.fn().mockResolvedValue(response),
    });
    const a = fake(),
        b = fake();
    let disconnect!: (event: { device: typeof a }) => void;
    const hid = {
        requestDevice: vi
            .fn()
            .mockResolvedValueOnce([a])
            .mockResolvedValueOnce([b]),
        getDevices: vi.fn(),
        addEventListener: (type: string, handler: typeof disconnect) => {
            if (type === "disconnect") disconnect = handler;
        },
    };
    vi.stubGlobal("navigator", { hid });
    const loadProfile = async (text: string) => {
        click("Open");
        const input = latest((n) => n.tagName === "input") as HTMLInputElement;
        Object.assign(input, { files: [{ text: async () => text }] });
        await input.onchange!.call(input, {} as Event);
    };
    return {
        a,
        b,
        response,
        hid,
        click,
        button,
        state,
        loadProfile,
        disconnect: () => disconnect({ device: a }),
        latest,
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.useRealTimers();
});

it.each(["success", "failure"])(
    "ignores late initial read %s after a replacement connects",
    async (outcome) => {
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        expect(ui.hid.getDevices).not.toHaveBeenCalled();
        expect(ui.hid.requestDevice).not.toHaveBeenCalled();
        expect(ui.a.open).not.toHaveBeenCalled();
        let settle!: () => void;
        ui.a.receiveFeatureReport.mockImplementationOnce(
            () =>
                new Promise((resolve, reject) => {
                    settle = () =>
                        outcome === "failure"
                            ? reject(new Error("old session"))
                            : resolve(ui.response);
                }),
        );
        const old = ui.click("Connect keyboard");
        await vi.waitFor(() =>
            expect(ui.a.receiveFeatureReport).toHaveBeenCalledOnce(),
        );
        ui.disconnect();
        await ui.click("Connect keyboard");
        const connected = ui.state.keyboardInfo;
        settle();
        await old;
        expect(connected).toMatchObject({ kind: "Air75" });
        expect(ui.state.keyboardInfo).toBe(connected);
        expect(
            ui.latest((n) => n.className === "modal-overlay"),
        ).toBeUndefined();
        expect(ui.b.close).toHaveBeenCalledTimes(2);
        expect(ui.a.close).toHaveBeenCalledTimes(1);
    },
);

it("keeps the local draft on invalid import and provides no Write or Apply handlers", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc}");
    const draft = ui.state.config.marshall();
    expect(draft).toMatchObject({ keys: { capslock: { key: "esc" } } });
    await ui.loadProfile('{"win":[],"mac":[],"sha256":"broken"}');
    expect(ui.state.config.marshall()).toEqual(draft);
    expect(
        ui.latest((n) => n.textContent === "Invalid YAML file"),
    ).toBeDefined();
    ui.click("Lighting");
    for (const label of ["Write", "Apply"]) {
        expect(ui.button(label).disabled).toBe(true);
        expect(ui.button(label).onclick).toBeNull();
    }
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    await ui.loadProfile("");
    expect(ui.state.config.marshall()).toEqual({ keys: {}, mackeys: {} });
});

it("discards a delayed profile import from the previous keyboard", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Open");
    const input = ui.latest((n) => n.tagName === "input") as HTMLInputElement;
    let finish!: (text: string) => void;
    const delayed = new Promise<string>((resolve) => {
        finish = resolve;
    });
    Object.assign(input, { files: [{ text: () => delayed }] });
    const pending = input.onchange!.call(input, {} as Event);
    ui.disconnect();
    await ui.click("Connect keyboard");
    const current = ui.state.config.marshall();
    finish("keys: {capslock: esc}");
    await pending;
    expect(ui.state.config.marshall()).toEqual(current);
});

it("checks files without WebHID and reports the limits of offline verification", async () => {
    vi.useFakeTimers();
    const ui = setup();
    vi.stubGlobal("navigator", {});
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const maps = AIR75.defaultKeymap;
    const text = await serializeSnapshot(
        await createSnapshot(maps.win, maps.mac),
    );
    expect(ui.button("Connect keyboard")).toBeUndefined();
    ui.click("Check snapshot");
    const input = ui.latest((n) => n.tagName === "input") as HTMLInputElement;
    Object.assign(input, { files: [{ text: async () => text }] });
    await input.onchange!.call(input, {} as Event);
    expect(
        ui.latest((n) => n.className === "toast success")?.innerHTML,
    ).toMatch(/Device state unverified/);
    expect(ui.state.keyboardInfo).toBeNull();
});

it("rejects a stale chooser before opening and lets the editor reconnect", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const pending = ui.click("Connect keyboard");
    ui.disconnect();
    await pending;
    expect(ui.a.open).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
    expect(ui.state.keyboardInfo).toBeNull();
    expect(ui.button("Connect keyboard").disabled).not.toBe(true);
    await ui.click("Connect keyboard");
    expect(ui.b.open).toHaveBeenCalledTimes(2);
    expect(ui.state.keyboardInfo).toMatchObject({ kind: "Air75" });
});

it("preserves a metadata-bearing draft after nested snapshot import attempts", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("model: Air75\nversion: 1\nkeys: {capslock: esc}");
    const draft = structuredClone(ui.state.config.marshall());
    expect(draft).toEqual({ keys: { capslock: { key: "esc" } }, mackeys: {} });
    const maps = AIR75.defaultKeymap;
    const { format: _, ...damaged } = await createSnapshot(maps.win, maps.mac);
    for (const text of [
        "keys: {}\nsnapshot: " + JSON.stringify(damaged),
        "keys: {}\nextra: &loop [*loop, {history: [{mac: [42]}]}]",
    ]) {
        await ui.loadProfile(text);
        expect(ui.state.config.marshall()).toEqual(draft);
    }
});
