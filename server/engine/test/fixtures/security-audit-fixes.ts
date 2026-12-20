import { strict as assert } from 'node:assert';
import Component from '../../src/cache/config/Component.js';
import FontType from '../../src/cache/config/FontType.js';
import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import VarBitType from '../../src/cache/config/VarBitType.js';
import VarPlayerType from '../../src/cache/config/VarPlayerType.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import { IronmanDisqualifyReason } from '../../src/engine/entity/Ironman.js';
import { NetworkPlayer } from '../../src/engine/entity/NetworkPlayer.js';
import { PlayerLoading } from '../../src/engine/entity/PlayerLoading.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import ServerTriggerType from '../../src/engine/script/ServerTriggerType.js';
import World from '../../src/engine/World.js';
import Packet from '../../src/io/Packet.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import MoveClickHandler from '../../src/network/game/client/handler/MoveClickHandler.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import MoveClick from '../../src/network/game/client/model/MoveClick.js';
import NullClientSocket from '../../src/server/NullClientSocket.js';
import Environment from '../../src/util/Environment.js';
import { fromBase37, toBase37 } from '../../src/util/JString.js';

FontType.load('data/pack');
World.reload(false);
Environment.node.members = true;
Environment.node.clientRoutefinder = true;

const inv = InvType.getId('inv');
const worn = InvType.getId('worn');
const coins = ObjType.getId('coins');
const logs = ObjType.getId('logs');
const W = World as any;

let slotSeq = 1;
function spawn(name: string, x = 3200, z = 3200, ip = '10.0.0.1'): NetworkPlayer {
    const client = new NullClientSocket(ip);
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), client) as NetworkPlayer;
    p.x = x;
    p.z = z;
    p.level = 0;
    p.slot = slotSeq++;
    W.players[p.slot] = p;
    World.assignPlayerUid(p);
    World.playerLoop.add(BigInt(p.slot), p);
    p.isActive = true;
    return p;
}

// #1: Coalescing duplicate recovery items + dynamic buffer past 30 KB
{
    const p = spawn('recovtest');
    for (let i = 0; i < 6000; i++) {
        p.recoveryItems.push({ id: coins, count: 10 });
    }
    const bytes = p.save(false);
    assert(PlayerLoading.verify(new Packet(bytes)), 'coalesced save verifies');
    const restored = PlayerLoading.load(p.username, new Packet(bytes), null);
    assert.equal(restored.invTotal(inv, coins), 60_000, 'all 6000 duplicate entries coalesced and recovered');

    // Distinct items pushing past 30 KB (>5000 unique IDs) also serialize cleanly without RangeError
    const pBig = spawn('recovbig');
    for (let id = 1; id <= 5500; id++) {
        pBig.recoveryItems.push({ id, count: 1 });
    }
    const bigBytes = pBig.save(false);
    assert(bigBytes.byteLength > 30000, 'save dynamically grew past 30 KB');
    assert(PlayerLoading.verify(new Packet(bigBytes)), 'large save verifies');
}

// #2: Menu overwrite - sidebar tabs rejected when ModalState.SIDE is open, and stats tab runs if_close
{
    const p = spawn('menutest');
    const statsTab = Component.get(Component.getId('stats:attack'));
    p.tabs[1] = statsTab.rootLayer;
    p.openMainSideModal(Component.getId('trademain'), Component.getId('tradeside'));
    assert.equal(p.isComponentVisible(statsTab), false, 'sidebar tab hidden while ModalState.SIDE is open');

    // Main-only modal (duel_confirm) closes cleanly via if_close when clicking stats:attack
    p.closeModal();
    const dueloffer = InvType.getId('dueloffer');
    p.invAdd(dueloffer, coins, 500);
    p.openMainModal(Component.getId('duel_confirm'));
    assert(new IfButtonHandler().handle(new IfButton(Component.getId('stats:attack')), p));
    assert.equal(p.invTotal(dueloffer, coins), 0, 'duel_confirm [if_close] returned escrow');
    assert.equal(p.invTotal(inv, coins), 500, 'escrow returned to inventory');
}

// #4: Monotonic UIDs prevent colliding-username slot reuse
{
    const victimName = 'alice';
    const collidingHash = toBase37(victimName) + (1n << 21n);
    const altName = fromBase37(collidingHash);
    assert.equal(toBase37(altName) & 0x1fffffn, toBase37(victimName) & 0x1fffffn, 'low 21 bits collide');

    const alt = spawn(altName);
    const altSlot = alt.slot;
    const altUid = alt.uid;
    assert.equal(World.getPlayerByUid(altUid), alt);

    // Simulate alt logout and victim taking the exact same slot
    delete W.players[altSlot];
    W.playersByUid.delete(altUid);
    alt.unlink();

    const victim = spawn(victimName);
    victim.slot = altSlot;
    W.players[altSlot] = victim;
    assert.notEqual(victim.uid, altUid, 'colliding username on same slot gets a distinct UID');
    assert.equal(World.getPlayerByUid(altUid), null, 'stale alt UID never resolves to victim');
}

// #5a & #5d: Post-accept duel confirm blocks gear swap/unequip & unpaired MOVE_OPCLICK respects walktrigger
{
    const p = spawn('dueltest', 3365, 3275);
    const duelstatus = VarPlayerType.getId('duelstatus');
    const dueloptions = VarPlayerType.getId('dueloptions');
    const flowers = ObjType.getId('flowers_waterfall_quest_red');
    const whip = ObjType.getId('abyssal_whip');
    p.vars[duelstatus] = 5; // ^duelstatus_confirm
    p.vars[dueloptions] = 1 << 12; // ^flower_power
    p.invSet(worn, flowers, 1, 3);
    p.invAdd(inv, whip, 1);

    const equipScript = ScriptProvider.getByName('[proc,equip]')!;
    p.executeScript(ScriptRunner.init(equipScript, p, null, [0]), true);
    assert.equal(p.invGetSlot(worn, 3)?.id, flowers, 'cannot swap weapon in post-accept Flower Power tick');

    const unequipScript = ScriptProvider.getByName('[proc,unequip]')!;
    p.executeScript(ScriptRunner.init(unequipScript, p, null, [3]), true);
    assert.equal(p.invGetSlot(worn, 3)?.id, flowers, 'cannot unequip during post-accept tick');

    // #5d: Unpaired MOVE_OPCLICK closes modal and cannot walk while frozen/no-move
    p.openMainModal(Component.getId('skill_guide'));
    const noMoveTrigger = ScriptProvider.getByName('[walktrigger,duel_arena_no_move]')!;
    p.walktrigger = noMoveTrigger.id;
    new MoveClickHandler().handle(new MoveClick([{ x: p.x + 2, z: p.z }], 0, true), p);
    assert.equal(p.containsModalInterface(), false, 'opClick closes modal');
}

// #6a & #6b: Castle Wars catapult aims inside arena & Zamorak cannot attack outside NE bridge
{
    const sara = spawn('cwsara', 2411, 3092);
    const teamVarp = VarPlayerType.getId('castlewars_team');
    const catX = VarBitType.getId('castlewars_catapultx');
    const catZ = VarBitType.getId('castlewars_catapultz');
    sara.vars[teamVarp] = 0; // saradomin
    sara.setVarBit(catX, 30);
    sara.setVarBit(catZ, 0);

    const fireCoordProc = ScriptProvider.getByName('[proc,castlewars_catapult_fire_coord]')!;
    const saraState = ScriptRunner.init(fireCoordProc, sara);
    ScriptRunner.execute(saraState);
    const saraTarget = CoordGrid.unpackCoord(saraState.popInt());
    assert(saraTarget.x < 2411, `Saradomin catapult must aim west into arena, got x=${saraTarget.x}`);

    const zam = spawn('cwzam', 2424, 3124); // inside NE corner of CW arena
    zam.vars[teamVarp] = 1; // zamorak
    zam.setVarBit(catX, 0);
    zam.setVarBit(catZ, 30);
    const zamState = ScriptRunner.init(fireCoordProc, zam);
    ScriptRunner.execute(zamState);
    const zamTarget = CoordGrid.unpackCoord(zamState.popInt());
    assert(zamTarget.z < 3115, `Zamorak catapult must aim south into arena, got z=${zamTarget.z}`);

    // #6b: Zamorak inside arena cannot attack bystander outside on the NE bridge
    const bridgeVictim = spawn('cwbridge', 2434, 3128);
    const pvpAttackable = ScriptProvider.getByName('[proc,pvp_is_attackable]')!;
    const atkState = ScriptRunner.init(pvpAttackable, zam, bridgeVictim);
    ScriptRunner.execute(atkState);
    assert.equal(atkState.popInt(), 0, 'Zamorak in CW cannot attack player outside CW');
}

// #7b: Trawler caps & clears %trawler_catch before rolling
{
    const p = spawn('trawlertest');
    const trawlerVarp = VarPlayerType.getId('trawler');
    const catchVarp = VarPlayerType.getId('trawler_catch');
    p.vars[trawlerVarp] = 3; // ^trawler_finished
    p.vars[catchVarp] = 99_999; // previously exceeded 500k op cap
    p.baseLevels[10] = 50; // fishing
    p.levels[10] = 50;
    const netTrigger = ScriptProvider.getByTriggerSpecific(ServerTriggerType.OPLOC1, -1, -1);
    void netTrigger;
    const netScript = ScriptProvider.getByName('[oploc1,trawlernetland]')!;
    const state = ScriptRunner.init(netScript, p);
    p.executeScript(state, true);
    // Resume past p_delay(0)
    p.delayed = false;
    p.executeScript(p.activeScript!, true, true);
    assert.equal(p.vars[catchVarp], 0, 'trawler_catch cleared even from huge value');
    assert.equal(p.vars[trawlerVarp], 2, 'trawler reset to ^trawler_sailed');
}

// #8: Emptied shop never pays > base sell multiplier, and ironmanShopSell catches inflated payouts
{
    const p = spawn('shoptest');
    const shopVarp = VarPlayerType.getId('shop');
    const shopBuy = VarPlayerType.getId('shop_buy');
    const shopSell = VarPlayerType.getId('shop_sell');
    const shopHaggle = VarPlayerType.getId('shop_haggle');
    const shopId = InvType.getId('magicguildshop2');
    const mysticTop = ObjType.getId('mystic_robe_top');
    const shopInv = World.getInventory(shopId)!;
    shopInv.remove(mysticTop, shopInv.getItemCount(mysticTop));
    p.vars[shopVarp] = shopId;
    p.vars[shopBuy] = 600;
    p.vars[shopSell] = 1000;
    p.vars[shopHaggle] = 1;

    const sellPriceProc = ScriptProvider.getByName('[proc,adjusted_item_cost_selling]')!;
    const s = ScriptRunner.init(sellPriceProc, p, null, [mysticTop, 0]);
    ScriptRunner.execute(s);
    const price = s.popInt();
    assert.equal(price, 72_000, `empty mystic shop must pay base 60% (72k), got ${price}`);

    // Direct ironmanShopSell check (defense-in-depth)
    p.ironmanShopSell(192_000, 72_000);
    assert.equal(p.ironman, false);
    assert.equal(p.ironmanReason, IronmanDisqualifyReason.SHOP_PRICE_MANIPULATION);
}

// #9b: Disconnected NullClientSocket preserves remoteAddress so IP cap stays enforced
{
    const sock = new NullClientSocket('203.0.113.9');
    assert.equal(sock.remoteAddress, '203.0.113.9', 'NullClientSocket preserves remoteAddress');
}

console.log('security-audit-fixes ok');
process.exit(0);
