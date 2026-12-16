import assert from 'node:assert/strict';
import { mock } from 'bun:test';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { IRONMAN_SAVE_BYTES, IronmanDisqualifyReason, ObjOrigin, RELOG_SAVE_BYTES } = await import('../../src/engine/entity/Ironman.js');
const { default: Obj } = await import('../../src/engine/entity/Obj.js');
const { default: Player } = await import('../../src/engine/entity/Player.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { ScriptOpcode } = await import('../../src/engine/script/ScriptOpcode.js');
const { default: ObjOps } = await import('../../src/engine/script/handlers/ObjOps.js');
const { default: InvOps } = await import('../../src/engine/script/handlers/InvOps.js');
const { default: DebugOps } = await import('../../src/engine/script/handlers/DebugOps.js');
const { default: ScriptState } = await import('../../src/engine/script/ScriptState.js');
const { default: ScriptFile } = await import('../../src/engine/script/ScriptFile.js');
const { ActivePlayer, ProtectedActivePlayer } = await import('../../src/engine/script/ScriptPointer.js');
const { CoordGrid } = await import('../../src/engine/CoordGrid.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { toBase37 } = await import('../../src/util/JString.js');

const cacheDir = process.env.BANK_TEST_CACHE!;
InvType.load(cacheDir);
ObjType.load(cacheDir);
VarPlayerType.load(cacheDir);

function makePlayer(name: string): InstanceType<typeof Player> {
    const hash = toBase37(name);
    const p = new Player(name, hash, hash);
    p.x = 3222;
    p.z = 3222;
    p.level = 0;
    return p;
}

function makeScriptState(primary: InstanceType<typeof Player>, secondary?: InstanceType<typeof Player>) {
    const file = new ScriptFile(-1);
    file.intOperands = [0];
    const state = new ScriptState(file);
    state.pc = 0;
    state._activePlayer = primary;
    state.pointerAdd(ActivePlayer[0]);
    state.pointerAdd(ProtectedActivePlayer[0]);
    if (secondary) {
        state._activePlayer2 = secondary;
        state.pointerAdd(ActivePlayer[1]);
        state.pointerAdd(ProtectedActivePlayer[1]);
    }
    return state;
}

const invId = InvType.getId('inv');
const tradeOfferId = InvType.getId('tradeoffer');
const duelOfferId = InvType.getId('dueloffer');
const duelWinningsId = InvType.getId('duelwinnings');
const partyDropId = InvType.getId('partyroom_dropinv');
const coinsId = ObjType.getId('coins');
const logsId = ObjType.getId('logs');

// 1. Brand-new player starts Iron Man eligible; save round-trips all fields
const fresh = PlayerLoading.load('fresh_im', new Packet(new Uint8Array(0)), null);
assert.equal(fresh.ironman, true);
assert.equal(fresh.ironmanReason, IronmanDisqualifyReason.NONE);
assert.equal(fresh.ironmanPvpXp, 0);
assert.equal(fresh.ironmanShopAdvantageGp, 0);

fresh.addIronmanPvpXp(100_000); // exact 10,000.0 XP limit: still eligible
fresh.addIronmanShopAdvantage(1_000); // exact 1,000 gp limit: still eligible
assert.equal(fresh.ironman, true);

const reloadedFresh = PlayerLoading.load('fresh_im', new Packet(fresh.save(false)), null);
assert.equal(reloadedFresh.ironman, true);
assert.equal(reloadedFresh.ironmanPvpXp, 100_000);
assert.equal(reloadedFresh.ironmanShopAdvantageGp, 1_000);

// Crossing PvP XP threshold by 0.1 XP disqualifies and sticks as first reason
reloadedFresh.addIronmanPvpXp(1);
assert.equal(reloadedFresh.ironman, false);
assert.equal(reloadedFresh.ironmanReason, IronmanDisqualifyReason.PVP_XP);
reloadedFresh.disqualifyIronman(IronmanDisqualifyReason.TRADE);
assert.equal(reloadedFresh.ironmanReason, IronmanDisqualifyReason.PVP_XP, 'first disqualification reason is preserved');

const reloadedDisq = PlayerLoading.load('fresh_im', new Packet(reloadedFresh.save(false)), null);
assert.equal(reloadedDisq.ironman, false);
assert.equal(reloadedDisq.ironmanReason, IronmanDisqualifyReason.PVP_XP);
assert.equal(reloadedDisq.ironmanPvpXp, 100_001);

// 2. The Iron Man block rides on a v10 save, so a server without the feature still accepts it after
// a rollback. A save without the block (existing players) loads as ineligible (legacy).
const taggedBytes = fresh.save(false);
assert.equal(new Packet(taggedBytes.slice(2, 4)).g2(), 10, 'save version must not move, or a rollback locks players out');
const plainBytes = new Packet(new Uint8Array(taggedBytes.length - IRONMAN_SAVE_BYTES - RELOG_SAVE_BYTES));
plainBytes.data.set(taggedBytes.subarray(0, plainBytes.data.length - 4));
plainBytes.pos = plainBytes.data.length - 4;
plainBytes.p4(Packet.getcrc(plainBytes.data, 0, plainBytes.pos));
assert.equal(PlayerLoading.verify(new Packet(plainBytes.data)), true);
const legacyPlayer = PlayerLoading.load('legacy_im', new Packet(plainBytes.data), null);
assert.equal(legacyPlayer.ironman, false);
assert.equal(legacyPlayer.ironmanReason, IronmanDisqualifyReason.LEGACY);
assert.equal(PlayerLoading.load('legacy_im', new Packet(legacyPlayer.save(false)), null).ironmanReason, IronmanDisqualifyReason.LEGACY);


// A save from the release before relogs were counted has only the Iron Man block: still eligible, zero relogs.
const preRelog = new Packet(new Uint8Array(taggedBytes.length - RELOG_SAVE_BYTES));
preRelog.data.set(taggedBytes.subarray(0, preRelog.data.length - 4));
preRelog.pos = preRelog.data.length - 4;
preRelog.p4(Packet.getcrc(preRelog.data, 0, preRelog.pos));
const preRelogPlayer = PlayerLoading.load('fresh_im', new Packet(preRelog.data), null);
assert.equal(preRelogPlayer.ironman, true);
assert.equal(preRelogPlayer.ironmanShopAdvantageGp, 1_000);
assert.equal(preRelogPlayer.relogs, 0);

// 3. Ground item provenance: world respawn & self drop stay eligible; other player drop / PvP / party room disqualify
const alice = makePlayer('alice_im');
const bob = makePlayer('bob_im');

// World respawn obj
const worldRespawn = new Obj(0, 3222, 3222, EntityLifeCycle.RESPAWN, logsId, 1);
World.addObj(worldRespawn, Obj.NO_RECEIVER, 0);
{
    const st = makeScriptState(alice);
    st.activeObj = worldRespawn;
    st.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](st);
}
assert.equal(alice.ironman, true, 'world respawn keeps ironman');

// Alice drops logs via INV_DROPSLOT, item reveals to everyone, Alice picks it back up
alice.invAdd(invId, logsId, 1);
const aliceSlot = alice.getInventory(invId)!.items.findIndex(i => i?.id === logsId);
{
    const st = makeScriptState(alice);
    st.pushInt(invId);
    st.pushInt(CoordGrid.packCoord(0, 3222, 3222));
    st.pushInt(aliceSlot);
    st.pushInt(200);
    InvOps[ScriptOpcode.INV_DROPSLOT](st);
    const dropped = st.activeObj;
    World.revealObj(dropped);
    assert.equal(dropped.receiver64, Obj.NO_RECEIVER);
    assert.equal(dropped.owner64, alice.hash64, 'owner64 survives reveal');

    const take = makeScriptState(alice);
    take.activeObj = dropped;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(alice.ironman, true, 'picking up own revealed drop keeps ironman');

// Alice dies (INV_DROPALL): Alice recovers own death pile -> still eligible; Bob loots -> disqualified
alice.invAdd(invId, logsId, 1);
{
    const st = makeScriptState(alice);
    st.pushInt(invId);
    st.pushInt(CoordGrid.packCoord(0, 3223, 3222));
    st.pushInt(200);
    InvOps[ScriptOpcode.INV_DROPALL](st);
}
const deathDrop = World.getObj(3223, 3222, 0, logsId, alice.hash64);
assert.ok(deathDrop);
assert.equal(deathDrop.owner64, alice.hash64);
{
    const take = makeScriptState(alice);
    take.activeObj = deathDrop;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(alice.ironman, true, 'recovering own PvE death pile keeps ironman');

// Bob picks up Alice's revealed drop -> GROUND_PICKUP
alice.invAdd(invId, logsId, 1);
{
    const slot = alice.getInventory(invId)!.items.findIndex(i => i?.id === logsId);
    const st = makeScriptState(alice);
    st.pushInt(invId);
    st.pushInt(CoordGrid.packCoord(0, 3224, 3222));
    st.pushInt(slot);
    st.pushInt(200);
    InvOps[ScriptOpcode.INV_DROPSLOT](st);
    World.revealObj(st.activeObj);

    const take = makeScriptState(bob);
    take.activeObj = st.activeObj;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(bob.ironman, false);
assert.equal(bob.ironmanReason, IronmanDisqualifyReason.GROUND_PICKUP);

// Stackable merge taint: Alice drops revealed coins, another player drops coins on same tile -> Alice picks up -> disqualified
const stackAlice = makePlayer('stack_a');
const stackBob = makePlayer('stack_b');
const coinA = new Obj(0, 3225, 3222, EntityLifeCycle.DESPAWN, coinsId, 50);
coinA.owner64 = stackAlice.hash64;
coinA.origin = ObjOrigin.PLAYER_DROP;
World.addObj(coinA, Obj.NO_RECEIVER, 200);
const coinB = new Obj(0, 3225, 3222, EntityLifeCycle.DESPAWN, coinsId, 50);
coinB.owner64 = stackBob.hash64;
coinB.origin = ObjOrigin.PLAYER_DROP;
World.addObj(coinB, Obj.NO_RECEIVER, 200);
const merged = World.getObj(3225, 3222, 0, coinsId, stackAlice.hash64);
assert.ok(merged);
assert.equal(merged.count, 100);
assert.equal(merged.owner64, Obj.SHARED_OWNER);
{
    const take = makeScriptState(stackAlice);
    take.activeObj = merged;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(stackAlice.ironman, false);
assert.equal(stackAlice.ironmanReason, IronmanDisqualifyReason.GROUND_PICKUP);

// 4. PvP loot via BOTH_DROPSLOT disqualifies killer with PVP_LOOT
const killer = makePlayer('killer_im');
const victim = makePlayer('victim_im');
victim.invAdd(invId, logsId, 1);
{
    const slot = victim.getInventory(invId)!.items.findIndex(i => i?.id === logsId);
    const st = makeScriptState(victim, killer);
    st.pushInt(invId);
    st.pushInt(CoordGrid.packCoord(0, 3226, 3222));
    st.pushInt(slot);
    st.pushInt(200);
    InvOps[ScriptOpcode.BOTH_DROPSLOT](st);
}
const pvpLoot = World.getObj(3226, 3222, 0, logsId, killer.hash64);
assert.ok(pvpLoot);
assert.equal(pvpLoot.origin, ObjOrigin.PVP_LOOT);
assert.equal(pvpLoot.owner64, victim.hash64);
{
    const take = makeScriptState(killer);
    take.activeObj = pvpLoot;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(killer.ironman, false);
assert.equal(killer.ironmanReason, IronmanDisqualifyReason.PVP_LOOT);

// 5. Party room drop via SCOPE_SHARED INV_DROPITEM disqualifies with PARTY_ROOM
if (partyDropId !== -1) {
    const partyLooter = makePlayer('party_im');
    World.getInventory(partyDropId)?.add(logsId, 1);
    const st = makeScriptState(partyLooter);
    st.pushInt(partyDropId);
    st.pushInt(CoordGrid.packCoord(0, 3227, 3222));
    st.pushInt(logsId);
    st.pushInt(1);
    st.pushInt(100);
    InvOps[ScriptOpcode.INV_DROPITEM](st);
    const drop = st.activeObj;
    assert.equal(drop.origin, ObjOrigin.PARTY_ROOM);
    assert.equal(drop.owner64, Obj.SHARED_OWNER);
    const take = makeScriptState(partyLooter);
    take.activeObj = drop;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
    assert.equal(partyLooter.ironman, false);
    assert.equal(partyLooter.ironmanReason, IronmanDisqualifyReason.PARTY_ROOM);
}

// 6. Trade & Duel Arena stakes via BOTH_MOVEINV
const trader1 = makePlayer('trade_a');
const trader2 = makePlayer('trade_b');
// Empty trade does not disqualify
{
    const st = makeScriptState(trader1, trader2);
    st.pushInt(tradeOfferId);
    st.pushInt(invId);
    InvOps[ScriptOpcode.BOTH_MOVEINV](st);
}
assert.equal(trader1.ironman, true);
assert.equal(trader2.ironman, true);
// Non-empty trade disqualifies both
trader1.invAdd(tradeOfferId, logsId, 1);
{
    const st = makeScriptState(trader1, trader2);
    st.pushInt(tradeOfferId);
    st.pushInt(invId);
    InvOps[ScriptOpcode.BOTH_MOVEINV](st);
}
assert.equal(trader1.ironman, false);
assert.equal(trader1.ironmanReason, IronmanDisqualifyReason.TRADE);
assert.equal(trader2.ironman, false);
assert.equal(trader2.ironmanReason, IronmanDisqualifyReason.TRADE);

// Partner quest items change hands freely (trade and ground), but not with anything else in the trade
const shieldId = ObjType.getId('arravshield1');
const candlestickId = ObjType.getId('petecandlestick');
for (const name of ['phoenixkey2', 'arravshield1', 'arravshield2', 'arravcertificate', 'misc_key', 'grip_keys', 'petecandlestick']) {
    assert.notEqual(ObjType.getId(name), -1, `${name} exists`);
}
function trade(a: InstanceType<typeof Player>, b: InstanceType<typeof Player>, aItems: number[], bItems: number[]) {
    for (const id of aItems) a.invAdd(tradeOfferId, id, 1);
    for (const id of bItems) b.invAdd(tradeOfferId, id, 1);
    const st = makeScriptState(a, b);
    for (const operand of [0, 1]) {
        st.script.intOperands = [operand];
        st.pushInt(tradeOfferId);
        st.pushInt(invId);
        InvOps[ScriptOpcode.BOTH_MOVEINV](st);
    }
}
const quester1 = makePlayer('quest_a');
const quester2 = makePlayer('quest_b');
trade(quester1, quester2, [shieldId], [candlestickId]);
trade(quester1, quester2, [ObjType.getId('cert_petecandlestick')], []);
assert.equal(quester2.invTotal(invId, shieldId), 1);
assert.equal(quester1.invTotal(invId, candlestickId), 1);
assert.equal(quester1.ironman && quester2.ironman, true, 'partner quest trade keeps ironman');
{
    const drop = new Obj(0, 3228, 3222, EntityLifeCycle.DESPAWN, shieldId, 1);
    World.addObj(drop, quester1.hash64, 200);
    World.revealObj(drop);
    const take = makeScriptState(quester2);
    take.activeObj = drop;
    take.pushInt(invId);
    ObjOps[ScriptOpcode.OBJ_TAKEITEM](take);
}
assert.equal(quester2.ironman, true, 'partner quest pickup keeps ironman');
trade(quester1, quester2, [shieldId], [logsId]);
assert.equal(quester1.ironman || quester2.ironman, false, 'quest items do not launder a normal trade');

// Unstaked duel stays eligible; staked duel disqualifies both
const dueler1 = makePlayer('duel_a');
const dueler2 = makePlayer('duel_b');
{
    const st = makeScriptState(dueler1, dueler2);
    st.pushInt(duelOfferId);
    st.pushInt(duelWinningsId);
    InvOps[ScriptOpcode.BOTH_MOVEINV](st);
}
assert.equal(dueler1.ironman, true);
assert.equal(dueler2.ironman, true);
dueler1.invAdd(duelOfferId, coinsId, 500);
{
    const st = makeScriptState(dueler1, dueler2);
    st.pushInt(duelOfferId);
    st.pushInt(duelWinningsId);
    InvOps[ScriptOpcode.BOTH_MOVEINV](st);
}
assert.equal(dueler1.ironman, false);
assert.equal(dueler1.ironmanReason, IronmanDisqualifyReason.DUEL_STAKE);
assert.equal(dueler2.ironman, false);
assert.equal(dueler2.ironmanReason, IronmanDisqualifyReason.DUEL_STAKE);

// 7. DebugOps custom Iron Man opcodes (shop, used ground items, PvP XP)
function op(p: InstanceType<typeof Player>, opcode: number, ...ints: number[]) {
    const st = makeScriptState(p);
    ints.forEach(i => st.pushInt(i));
    DebugOps[opcode](st);
}
const shopper1 = makePlayer('shop_a');
op(shopper1, ScriptOpcode.IRONMAN_SHOP_BUY, 5, -1);
assert.equal(shopper1.ironman, false);
assert.equal(shopper1.ironmanReason, IronmanDisqualifyReason.SHOP_UNSTOCKED);

const shopper2 = makePlayer('shop_b');
op(shopper2, ScriptOpcode.IRONMAN_SHOP_BUY, 91_000, 100_000);
assert.equal(shopper2.ironmanShopAdvantageGp, 0, 'under 10% off is ordinary stock movement');
op(shopper2, ScriptOpcode.IRONMAN_SHOP_BUY, 9_000, 10_000);
assert.equal(shopper2.ironmanShopAdvantageGp, 1_000);
assert.equal(shopper2.ironman, true, 'exactly 1,000gp stays eligible');
op(shopper2, ScriptOpcode.IRONMAN_SHOP_BUY, 9, 10);
assert.equal(shopper2.ironman, false);
assert.equal(shopper2.ironmanReason, IronmanDisqualifyReason.SHOP_PRICE_MANIPULATION);

const pvper = makePlayer('pvp_a');
const prevXpRate = Environment.node.xpRate;
Environment.node.xpRate = 25;
try {
    const st = makeScriptState(pvper);
    st.pushInt(4000); // 400.0 base XP * 25 = 10,000.0 post-multi XP = 100,000 tenths (at exact limit)
    DebugOps[ScriptOpcode.IRONMAN_PVP_XP](st);
    assert.equal(pvper.ironman, true);
    assert.equal(pvper.ironmanPvpXp, 100_000);
    st.pushInt(1); // +2.5 post-multi XP -> 100,025 tenths > 100,000 -> disqualified
    DebugOps[ScriptOpcode.IRONMAN_PVP_XP](st);
    assert.equal(pvper.ironman, false);
    assert.equal(pvper.ironmanReason, IronmanDisqualifyReason.PVP_XP);
} finally {
    Environment.node.xpRate = prevXpRate;
}

console.log('Ironman engine checks passed');
process.exit(0);
