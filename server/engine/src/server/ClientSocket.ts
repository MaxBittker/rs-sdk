import { randomUUID } from 'crypto';

import { NetworkPlayer } from '#/engine/entity/NetworkPlayer.js';
import Isaac from '#/io/Isaac.js';
import Packet from '#/io/Packet.js';


export default abstract class ClientSocket {
    uuid = randomUUID();
    remoteAddress = 'unknown';
    totalBytesRead = 0;
    totalBytesWritten = 0;

    state = 0;
    loginSeed: number[] | null = null;
    player: NetworkPlayer | null = null;
    encryptor: Isaac | null = null;
    decryptor: Isaac | null = null;

    in = Packet.alloc(65535); // node won't let us read from the socket as a stream so we buffer it ourselves
    out = Packet.alloc(1);

    opcode = -1; // current opcode being read
    waiting = 0; // bytes to wait for (if any)

    buffer(data: Buffer) {
        if (data.length + this.in.pos > this.in.length) {
            this.terminate();
            return;
        }

        this.in.pdata(data, 0, data.length);
    }

    // available bytes we can read
    get available() {
        return this.in.pos;
    }

    // remaining bytes we can buffer
    get remaining() {
        return this.in.length - this.in.pos;
    }

    read(dest: Uint8Array, offset: number, length: number) {
        if (this.available < length) {
            return false;
        }

        // copy data to dest
        dest.set(this.in.data.subarray(0, length), offset);
        // Move only queued bytes, not the unused tail of the 64 KiB buffer.
        // copyWithin handles overlap without allocating another typed-array view.
        const queued = this.in.pos;
        this.in.pos -= length;
        if (this.in.pos > 0 && length > 0) {
            this.in.data.copyWithin(0, length, queued);
        }

        return true;
    }

    abstract send(src: Uint8Array): void;
    abstract close(): void;
    abstract terminate(): void;
}
