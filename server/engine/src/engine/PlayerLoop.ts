import HashTable from '#/datastruct/HashTable.js';
import Linkable from '#/datastruct/Linkable.js';
import { secureRandom } from '#/util/SecureRandom.js';

/**
 * rs-sdk: the order players are processed in each tick ("PID"). Whoever comes first lands their hit first
 * and wins same-tick races. It used to follow the IP address, which gave some addresses a permanent edge;
 * it is now random and rerolled for everyone every 100-150 ticks, like OSRS.
 */
export default class PlayerLoop<T extends Linkable> extends HashTable<T> {
    static readonly REROLL_MIN: number = 100;
    static readonly REROLL_MAX: number = 150;

    private nextReroll: number = -1;

    constructor() {
        super(1); // a single bucket: the list order is the priority order
    }

    /** Enter at a random priority, so a login is neither favoured nor last in line until the next reroll. */
    join(value: T): void {
        value.unlink();

        const sentinel: T = this.buckets[0];
        const others: T[] = [...this.all()];
        const next: T = others[Math.floor(secureRandom() * (others.length + 1))] ?? sentinel;

        value.key = 0n;
        value.prev = next.prev;
        value.next = next;
        next.prev!.next = value;
        next.prev = value;
    }

    /** Call once per tick, before anyone is processed: the order must not change within a tick. */
    rerollIfDue(tick: number): boolean {
        if (this.nextReroll !== -1 && tick < this.nextReroll) {
            return false;
        }

        const first: boolean = this.nextReroll === -1;
        const span: number = PlayerLoop.REROLL_MAX - PlayerLoop.REROLL_MIN + 1;
        this.nextReroll = tick + PlayerLoop.REROLL_MIN + Math.floor(secureRandom() * span);
        if (first) {
            return false; // everyone here already joined at a random priority
        }

        this.shuffle();
        return true;
    }

    shuffle(): void {
        const order: T[] = [...this.all()];
        for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(secureRandom() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
        for (const value of order) {
            this.add(value.key, value); // relinks at the tail
        }
    }
}
