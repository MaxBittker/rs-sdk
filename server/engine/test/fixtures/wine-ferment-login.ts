// Unfermented wine in the bank ferments at login. Making the wine needs Cooking 35, so the
// login path must need it too: a Cooking 1 account given 600 unfermented wines must not get
// any Cooking xp. Runs the real compiled scripts in data/pack.
import { strict as assert } from 'node:assert';
const { default: World } = await import('../../src/engine/World.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { PlayerStat } = await import('../../src/engine/entity/PlayerStat.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');

FontType.load('data/pack');
World.reload();

const inv = InvType.getId('inv');
const bank = InvType.getId('bank');
const unfermented = ObjType.getId('jug_unfermented_wine');
const wine = ObjType.getId('jug_wine');
const badWine = ObjType.getId('jug_bad_wine');
const login = ScriptProvider.getByName('[proc,ferment_wines_login]');
assert(login, '[proc,ferment_wines_login]');

let tick = 0;
let n = 0;

function loginWithWine(cooking: number) {
    const p = PlayerLoading.load(`wine${++n}`, new Packet(new Uint8Array()), null);
    p.x = 3222; p.z = 3218; p.level = 0;
    p.setLevel(PlayerStat.COOKING, cooking);
    p.invAdd(bank, unfermented, 600);
    p.invAdd(inv, unfermented, 5);
    World.playerLoop.add(BigInt(n), p);
    const xp = p.stats[PlayerStat.COOKING];
    p.executeScript(ScriptRunner.init(login, p), true);
    for (let i = 0; i < 25; i++) {
        World.currentTick = ++tick;
        (World as any).processPlayers();
    }
    return {
        level: p.baseLevels[PlayerStat.COOKING],
        xpGained: p.stats[PlayerStat.COOKING] - xp,
        unfermented: p.invTotal(bank, unfermented) + p.invTotal(inv, unfermented),
        fermented: p.invTotal(bank, wine) + p.invTotal(inv, wine) + p.invTotal(bank, badWine) + p.invTotal(inv, badWine)
    };
}

// below the level to make wine: nothing ferments and no xp
const low = loginWithWine(1);
console.log('cooking 1:', JSON.stringify(low));
assert.equal(low.xpGained, 0, 'cooking 1 gained no xp');
assert.equal(low.level, 1, 'cooking 1 stays at 1');
assert.equal(low.unfermented, 605, 'cooking 1 wine stays unfermented');

// control: at the level to make wine, all of it ferments at login
const ok = loginWithWine(35);
console.log('cooking 35:', JSON.stringify(ok));
assert.equal(ok.unfermented, 0, 'cooking 35 wine all fermented');
assert.equal(ok.fermented, 605, 'cooking 35 every jug became wine or bad wine');

console.log('wine-ferment-login ok');
process.exit(0);
