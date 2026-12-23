import Linkable from '#/datastruct/Linkable.js';

export default class LinkList<T extends Linkable> {
    private readonly sentinel: Linkable = new Linkable();
    public cursor: Linkable | null = null;

    constructor() {
        this.sentinel.next = this.sentinel;
        this.sentinel.prev = this.sentinel;
    }

    // push
    addTail(node: T): void {
        if (node.prev) {
            node.unlink();
        }
        node.prev = this.sentinel.prev;
        node.next = this.sentinel;
        if (node.prev) {
            node.prev.next = node;
        }
        node.next.prev = node;
    }

    addHead(node: T): void {
        if (node.prev) {
            node.unlink();
        }
        node.prev = this.sentinel;
        node.next = this.sentinel.next;
        node.prev.next = node;
        if (node.next) {
            node.next.prev = node;
        }
    }

    // pop
    removeHead(): T | null {
        const node: T | null = this.sentinel.next as T | null;
        if (node === this.sentinel) {
            return null;
        }
        node?.unlink();
        return node;
    }

    head(): T | null {
        const node: T | null = this.sentinel.next as T | null;
        if (node === this.sentinel) {
            this.cursor = null;
            return null;
        }
        this.cursor = node?.next || null;
        return node;
    }

    tail(): T | null {
        const node: T | null = this.sentinel.prev as T | null;
        if (node === this.sentinel) {
            this.cursor = null;
            return null;
        }
        this.cursor = node?.prev || null;
        return node;
    }

    next(): T | null {
        const node: T | null = this.cursor as T | null;
        if (node === this.sentinel) {
            this.cursor = null;
            return null;
        }
        this.cursor = node?.next || null;
        return node;
    }

    prev(): T | null {
        const node: T | null = this.cursor as T | null;
        if (node === this.sentinel) {
            this.cursor = null;
            return null;
        }
        this.cursor = node?.prev || null;
        return node;
    }

    clear(): void {
        while (true) {
            const node: T | null = this.sentinel.next as T | null;
            if (node === this.sentinel) {
                return;
            }
            node?.unlink();
        }
    }

    *all(reverse = false): IterableIterator<T> {
        if (reverse) {
            for (let link = this.tail(); link !== null; link = this.prev()) {
                const save = this.cursor;
                yield link;
                // the body may have removed the node we were about to visit
                this.cursor = save?.prev ? save : null;
            }
        } else {
            for (let link = this.head(); link !== null; link = this.next()) {
                const save = this.cursor;
                yield link;
                // the body may have removed the node we were about to visit
                this.cursor = save?.prev ? save : null;
            }
        }
    }
}
