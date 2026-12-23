// Spam guard for the server-wide public chat broadcast.
//
// Each account gets a rolling allowance of globally broadcast messages per
// 24 hours. Past it, public chat is local only (overhead text, no global
// broadcast) until the oldest counted message ages out of the window. State is
// keyed by account name so relogging doesn't reset it (a server restart does).

export const GLOBAL_CHAT_THROTTLE = {
    maxMessages: 100,
    windowMs: 24 * 60 * 60 * 1000
};

type ChatSpamState = {
    sent: number[]; // timestamps of globally broadcast messages, oldest first
    notified: boolean;
};

export type GlobalChatDecision = {
    global: boolean;
    // set only on the first local-only message after hitting the limit: ms until global chat returns
    notifyMs?: number;
};

export class GlobalChatThrottle {
    private readonly states = new Map<string, ChatSpamState>();
    private lastPrune = 0;

    constructor(private readonly cfg = GLOBAL_CHAT_THROTTLE) {}

    // Record a public message and decide whether it may be broadcast globally.
    check(account: string, now: number = Date.now()): GlobalChatDecision {
        const cfg = this.cfg;
        this.prune(now);

        let state = this.states.get(account);
        if (!state) {
            state = { sent: [], notified: false };
            this.states.set(account, state);
        }

        const cutoff = now - cfg.windowMs;
        while (state.sent.length > 0 && state.sent[0] <= cutoff) {
            state.sent.shift();
        }

        if (state.sent.length < cfg.maxMessages) {
            state.sent.push(now);
            state.notified = false;
            return { global: true };
        }

        if (state.notified) {
            return { global: false };
        }
        state.notified = true;
        return { global: false, notifyMs: state.sent[0] + cfg.windowMs - now };
    }

    private prune(now: number): void {
        if (now - this.lastPrune < 60 * 60 * 1000) {
            return;
        }
        this.lastPrune = now;
        const cutoff = now - this.cfg.windowMs;
        for (const [account, state] of this.states) {
            if (state.sent.length === 0 || state.sent[state.sent.length - 1] <= cutoff) {
                this.states.delete(account);
            }
        }
    }
}

export default new GlobalChatThrottle();
