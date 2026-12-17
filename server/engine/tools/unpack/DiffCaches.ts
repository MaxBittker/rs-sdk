// Lists what changed between two original caches: bun tools/unpack/DiffCaches.ts <oldCacheDir> <newCacheDir>
import FileStream from '#/io/FileStream.js';
import Jagfile from '#/io/Jagfile.js';
import Packet from '#/io/Packet.js';

type Idx = { size: number; pos: number[]; len: number[]; dat: Packet };

function readIdx(jag: Jagfile, type: string): Idx {
    const idx = jag.read(`${type}.idx`)!;
    const dat = jag.read(`${type}.dat`)!;
    const size = idx.g2();
    const pos: number[] = [];
    const len: number[] = [];
    let cur = 2;
    for (let i = 0; i < size; i++) {
        pos[i] = cur;
        len[i] = idx.g2();
        cur += len[i];
    }
    return { size, pos, len, dat };
}

const crc = (i: Idx, id: number) => Packet.getcrc(i.dat.data, i.pos[id], i.len[id]);

const [oldDir, newDir] = process.argv.slice(2);
const a = new FileStream(oldDir, false, true);
const b = new FileStream(newDir, false, true);

const ca = new Jagfile(new Packet(a.read(0, 2)!));
const cb = new Jagfile(new Packet(b.read(0, 2)!));
for (const type of ['npc', 'obj', 'loc', 'seq', 'spotanim', 'idk', 'flo', 'varp', 'varbit']) {
    const x = readIdx(ca, type);
    const y = readIdx(cb, type);
    const changed: number[] = [];
    for (let i = 0; i < Math.min(x.size, y.size); i++) {
        if (x.len[i] !== y.len[i] || crc(x, i) !== crc(y, i)) changed.push(i);
    }
    console.log(`${type}: ${x.size} -> ${y.size}, changed ${changed.length}: ${changed.slice(0, 80).join(',')}`);
}
for (const [archive, name] of [[1, 'model'], [2, 'anim'], [3, 'midi'], [4, 'map']] as const) {
    const n = Math.max(a.count(archive), b.count(archive));
    const out = { added: [] as number[], changed: [] as number[], missingNew: [] as number[] };
    for (let i = 0; i < n; i++) {
        const x = i < a.count(archive) ? a.read(archive, i, true) : null;
        const y = i < b.count(archive) ? b.read(archive, i, true) : null;
        if (!y) out.missingNew.push(i);
        else if (!x) out.added.push(i);
        else if (Packet.getcrc(x, 0, x.length) !== Packet.getcrc(y, 0, y.length)) out.changed.push(i);
    }
    console.log(`${name}: ${a.count(archive)} -> ${b.count(archive)}, added ${out.added.length}, changed ${out.changed.length} [${out.changed.slice(0, 40)}], missing in new ${out.missingNew.length} [${out.missingNew.slice(0, 40)}]`);
}
for (let i = 1; i < 9; i++) {
    const x = a.read(0, i), y = b.read(0, i);
    console.log(`archive 0.${i}: ${x?.length} -> ${y?.length} ${x && y && Packet.getcrc(x, 0, x.length) === Packet.getcrc(y, 0, y.length) ? 'same' : 'DIFF'}`);
}
