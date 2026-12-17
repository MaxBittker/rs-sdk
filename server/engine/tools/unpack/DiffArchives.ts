// Lists files that differ inside the title/interface/media/versionlist/sound jagfiles of two caches.
import FileStream from '#/io/FileStream.js';
import Jagfile from '#/io/Jagfile.js';
import Packet from '#/io/Packet.js';

const [oldDir, newDir] = process.argv.slice(2);
const a = new FileStream(oldDir, false, true);
const b = new FileStream(newDir, false, true);
const NAMES = ['', 'title', 'config', 'interface', 'media', 'versionlist', 'textures', 'wordenc', 'sounds'];
for (let i = 1; i < 9; i++) {
    const x = new Jagfile(new Packet(a.read(0, i)!));
    const y = new Jagfile(new Packet(b.read(0, i)!));
    const out: string[] = [];
    const hashes = new Set([...x.fileHash, ...y.fileHash]);
    for (const h of hashes) {
        const p = x.fileHash.indexOf(h) === -1 ? null : x.get(x.fileHash.indexOf(h));
        const q = y.fileHash.indexOf(h) === -1 ? null : y.get(y.fileHash.indexOf(h));
        const name = (x as any).fileName?.[x.fileHash.indexOf(h)] ?? (y as any).fileName?.[y.fileHash.indexOf(h)] ?? h;
        if (!p) out.push(`+${name}(${q!.length})`);
        else if (!q) out.push(`-${name}`);
        else if (p.length !== q.length || Packet.getcrc(p.data, 0, p.length) !== Packet.getcrc(q.data, 0, q.length)) out.push(`~${name}(${p.length}->${q.length})`);
    }
    console.log(NAMES[i], out.length ? out.join(' ') : 'same');
}
