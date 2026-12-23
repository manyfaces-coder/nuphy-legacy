// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";
import { ConnectionAttempt } from "../src/connection.js";
it("never examines exception messages or reflects arbitrary names", () => {
    const trace = new ConnectionAttempt();
    const error = {
        name: "PRIVATE_MARKER",
        get message() {
            throw Error("do not read");
        },
    };
    expect(trace.report(error).reason).toBe("unknown");
    expect(
        trace.report({
            get name() {
                throw Error("bad property");
            },
        }).reason,
    ).toBe("unknown");
    trace.at("receive", "mac");
    trace.caught({ name: "NotFoundError" });
    trace.at("close");
    trace.closing({ name: "SecurityError" });
    expect(JSON.parse(JSON.stringify(trace.report()))).toEqual({
        stage: "receive",
        mode: "mac",
        reason: "unknown",
        outcome: "failed",
        cleanup: { stage: "close", reason: "security" },
    });
});
it.each(["NotFoundError", "AbortError"])(
    "only treats %s at the chooser as cancellation",
    (name) => {
        const trace = new ConnectionAttempt();
        expect(trace.report({ name }).outcome).toBe("cancelled");
        trace.at("open");
        expect(trace.report({ name }).outcome).toBe("failed");
    },
);
