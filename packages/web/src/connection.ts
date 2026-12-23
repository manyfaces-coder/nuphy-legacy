// SPDX-License-Identifier: GPL-3.0-or-later
// Per attempt, never attached to a HID handle or to a thrown value.
type Mode = "win" | "mac";
export type Stage =
    | "environment"
    | "chooser"
    | "selection"
    | "reservation"
    | "open"
    | "request"
    | "receive"
    | "validation"
    | "pair"
    | "close"
    | "editor"
    | "session";
type Reason =
    | "insecure"
    | "unavailable"
    | "empty"
    | "cancelled"
    | "unsupported"
    | "ambiguous"
    | "disconnected"
    | "stale"
    | "busy"
    | "lock-unavailable"
    | "timeout"
    | "invalid-data"
    | "not-allowed"
    | "security"
    | "network"
    | "aborted"
    | "unknown";
function reasonFor(stage: Stage, error: unknown): Reason {
    // No message parsing. Names describe the reported exception class only.
    try {
        switch ((error as { name?: unknown } | null)?.name) {
            case "NotFoundError":
                if (stage === "chooser") return "cancelled";
                break;
            case "AbortError":
                return stage === "chooser" ? "cancelled" : "aborted";
            case "NotAllowedError":
                return "not-allowed";
            case "SecurityError":
                return "security";
            case "NetworkError":
                return "network";
            case "TimeoutError":
                return "timeout";
            case "UnsupportedKeyboardError":
                if (stage === "selection") return "unsupported";
        }
    } catch {
        /* untrusted exception */
    }
    return "unknown";
}
export type Admission =
    | "device"
    | "hid-collection"
    | `hid-${"size" | "report" | "shared"}-${5 | 6}`;
export class ConnectionAttempt {
    admission?: Admission;
    stage: Stage = "chooser";
    mode: Mode | undefined;
    private primary: Reason | undefined;
    private cleanup: Reason | undefined;
    at(stage: Stage, mode?: Mode) {
        if (this.primary) return;
        this.stage = stage;
        this.mode = mode;
    }
    fail(reason: Reason) {
        this.primary ??= reason;
    }
    caught(error: unknown) {
        this.fail(reasonFor(this.stage, error));
    }
    closing(error: unknown) {
        if (this.primary) this.cleanup = reasonFor("close", error);
        else {
            this.stage = "close";
            this.caught(error);
        }
    }
    report(error?: unknown) {
        const reason = this.primary ?? reasonFor(this.stage, error);
        return {
            stage: this.stage,
            admission: this.admission,
            mode: this.mode,
            reason,
            outcome:
                reason === "empty" || reason === "cancelled"
                    ? "cancelled"
                    : "failed",
            ...(this.cleanup
                ? { cleanup: { stage: "close", reason: this.cleanup } }
                : {}),
        };
    }
}
