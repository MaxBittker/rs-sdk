import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { IronmanDisqualifyReason } = await import('../../src/engine/entity/Ironman.js');
const { CoordGrid } = await import('../../src/engine/CoordGrid.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { default: Obj } = await import('../../src/engine/entity/Obj.js');
const { PlayerStat } = await import('../../src/engine/entity/PlayerStat.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
const { openExchange, exchangeButton, exchangeSearch, EXCHANGE_TELLER } = await import('../../src/engine/market/GrandExchange.js');

World.reload(false);
Component.load('data/pack');
Environment.node.members = true;
Environment.node.xpRate = 25;
Environment.GE_ENABLED = true;
expect(ScriptProvider.load('data/pack')).toBeGreaterThan(0);

const inv = InvType.getId('inv');
const coins = ObjType.getId('coins');
const shopVarp = VarPlayerType.getId('shop');
const shopBuyVarp = VarPlayerType.getId('shop_buy');
const shopSellVarp = VarPlayerType.getId('shop_sell');
const shopHaggleVarp = VarPlayerType.getId('shop_haggle');

let nextSlot = 1;
function spawnPlayer(name: string) {
    const slot = nextSlot++;
    const p = new NetworkPlayer(name, BigInt(slot), BigInt(slot), new NullClientSocket());
    p.slot = slot;
    (World as any).players[slot] = p;
    p.x = 3222;
    p.z = 3222;
    p.level = 0;
    return p;
}

function setupShop(p: InstanceType<typeof NetworkPlayer>, shopName: string, buyMult = 600, sellMult = 1000, haggle = 30) {
    const shopId = InvType.getId(shopName);
    expect(shopId).toBeGreaterThan(-1);
    p.setVar(shopVarp, shopId);
    p.setVar(shopBuyVarp, buyMult);
    p.setVar(shopSellVarp, sellMult);
    p.setVar(shopHaggleVarp, haggle);
    return shopId;
}

test('compiled shop.rs2 counts only unstocked items and heavily overstocked bargains', () => {
    const buyScript = ScriptProvider.getByName('[label,buy_item]')!;
    const sellScript = ScriptProvider.getByName('[label,sell_item]')!;
    expect(buyScript).toBeDefined();
    expect(sellScript).toBeDefined();

    // 1. Buying player-sold item from general store (stockbase = -1) disqualifies immediately
    const p1 = spawnPlayer('shop_gen');
    const genShopId = setupShop(p1, 'generalshop1', 400, 1300, 30);
    const logs = ObjType.getId('logs');
    World.getInventory(genShopId)!.add(logs, 1);
    p1.invAdd(inv, coins, 1000);
    p1.executeScript(ScriptRunner.init(buyScript, p1, null, [logs, 1]), true);
    expect(p1.ironman).toBe(false);
    expect(p1.ironmanReason).toBe(IronmanDisqualifyReason.SHOP_UNSTOCKED);

    // 2. Buying from a specialty shop with 0 base stock (fishing_guild raw_lobster) disqualifies immediately
    const p2 = spawnPlayer('shop_zero');
    const fishShopId = setupShop(p2, 'fishingguild', 700, 1000, 30);
    const rawLobster = ObjType.getId('raw_lobster');
    World.getInventory(fishShopId)!.add(rawLobster, 1);
    p2.invAdd(inv, coins, 5000);
    p2.executeScript(ScriptRunner.init(buyScript, p2, null, [rawLobster, 1]), true);
    expect(p2.ironman).toBe(false);
    expect(p2.ironmanReason).toBe(IronmanDisqualifyReason.SHOP_UNSTOCKED);

    // 3. Normal rune shop purchase at base stock (or slightly overstocked) stays eligible
    const p3 = spawnPlayer('shop_rune');
    const runeShopId = setupShop(p3, 'runeshop', 700, 1000, 1);
    const fireRune = ObjType.getId('firerune');
    p3.invAdd(inv, coins, 10_000);
    p3.executeScript(ScriptRunner.init(buyScript, p3, null, [fireRune, 10]), true);
    expect(p3.ironman).toBe(true);
    expect(p3.ironmanShopAdvantageGp).toBe(0);

    // 4. Someone dumps 50 adamant swords and the Iron Man buys them at a discount: disqualified
    const p4 = spawnPlayer('shop_manip');
    const swordShopId = setupShop(p4, 'swordshop', 600, 1000, 20);
    const adamSword = ObjType.getId('adamant_sword');
    const swords = World.getInventory(swordShopId)!;
    swords.add(adamSword, 50);
    p4.invAdd(inv, coins, 1_000_000);
    p4.executeScript(ScriptRunner.init(buyScript, p4, null, [adamSword, 10]), true);
    expect(p4.ironman).toBe(false);
    expect(p4.ironmanReason).toBe(IronmanDisqualifyReason.SHOP_PRICE_MANIPULATION);

    // 5. A little overstock is ordinary traffic, even for expensive items
    const p5 = spawnPlayer('shop_little');
    const runeShop = setupShop(p5, 'runiteshop', 700, 1000, 20);
    const legs = ObjType.getId('rune_platelegs');
    World.getInventory(runeShop)!.add(legs, 2);
    p5.invAdd(inv, coins, 1_000_000);
    p5.executeScript(ScriptRunner.init(buyScript, p5, null, [legs, 1]), true);
    expect(p5.invTotal(inv, legs)).toBe(1);
    expect(p5.ironmanShopAdvantageGp).toBe(0);

    // 6. Selling is never counted, even into an emptied shelf, and nor is buying it back
    const p6 = spawnPlayer('shop_sell');
    setupShop(p6, 'swordshop', 600, 1000, 20);
    swords.remove(adamSword, swords.getItemCount(adamSword));
    p6.invAdd(inv, coins, 100_000);
    p6.invAdd(inv, adamSword, 1);
    p6.executeScript(ScriptRunner.init(sellScript, p6, null, [adamSword, 1]), true);
    p6.executeScript(ScriptRunner.init(buyScript, p6, null, [adamSword, 1]), true);
    expect(p6.invTotal(inv, adamSword)).toBe(1);
    expect(p6.ironmanShopAdvantageGp).toBe(0);
    expect(p6.ironman).toBe(true);
});

test('compiled firemaking.rs2 disqualifies for burning logs another player dropped', () => {
    const light = ScriptProvider.getByName('[proc,firemaking_success]')!;
    const logs = ObjType.getId('logs');
    const burn = (name: string, owner: bigint | null, x: number) => {
        const p = spawnPlayer(name);
        const obj = new Obj(0, x, 3230, EntityLifeCycle.DESPAWN, logs, 1);
        World.addObj(obj, owner ?? p.hash64, 200);
        if (owner !== null) World.revealObj(obj); // others can only burn them once everybody sees them
        p.executeScript(ScriptRunner.init(light, p, obj, [CoordGrid.packCoord(0, x, 3230), logs]), true);
        expect(p.stats[PlayerStat.FIREMAKING]).toBeGreaterThan(0);
        return p;
    };
    expect(burn('fm_own', null, 3230).ironman).toBe(true);
    const other = burn('fm_other', 999n, 3234);
    expect(other.ironman).toBe(false);
    expect(other.ironmanReason).toBe(IronmanDisqualifyReason.GROUND_PICKUP);
});

test('compiled pvp_combat.rs2 tracks post-multiplier PvP XP and disqualifies above 10,000 XP', () => {
    const pvpXpScript = ScriptProvider.getByName('[proc,give_combat_experience_pvp]')!;
    expect(pvpXpScript).toBeDefined();

    const p = spawnPlayer('pvp_script');
    // 1 damage in melee accurate (style 0) with 1000 multiplier:
    // attack = 40 tenths, hp = 13 tenths -> 53 base tenths * 25x = 1,325 tenths (132.5 XP)
    p.executeScript(ScriptRunner.init(pvpXpScript, p, null, [0, 1, 1000]), true);
    expect(p.ironman).toBe(true);
    expect(p.ironmanPvpXp).toBe(1325);

    // 70 more damage stays under 100,000 tenths; the next hit crosses it
    for (let i = 0; i < 7; i++) p.executeScript(ScriptRunner.init(pvpXpScript, p, null, [0, 10, 1000]), true);
    expect(p.ironman).toBe(true);
    p.executeScript(ScriptRunner.init(pvpXpScript, p, null, [0, 10, 1000]), true);
    expect(p.ironman).toBe(false);
    expect(p.ironmanReason).toBe(IronmanDisqualifyReason.PVP_XP);
});

test('Grand Exchange disqualifies only when an offer is actually placed, not on failed attempts or browsing', () => {
    const p = spawnPlayer('ge_im');
    p.x = EXCHANGE_TELLER.x + 1;
    p.z = EXCHANGE_TELLER.z;
    p.level = 0;
    const logs = ObjType.getId('logs');

    // Opening GE and browsing does not disqualify
    openExchange(p, EXCHANGE_TELLER.x, EXCHANGE_TELLER.z);
    expect(p.ironman).toBe(true);

    // Failed offer (no coins to buy logs) does not disqualify
    const slot0Buy = Component.getId('grand_exchange:slot0_buy');
    const confirm = Component.getId('grand_exchange:offer_confirm');
    exchangeButton(p, slot0Buy);
    // Select logs via search
    exchangeSearch(p, 'logs');
    exchangeSearch(p, 'logs', logs);
    exchangeButton(p, confirm); // fails: no coins
    expect(p.ironman).toBe(true);

    // Adding coins and confirming places the offer and disqualifies
    p.invAdd(inv, coins, 10_000);
    exchangeButton(p, confirm);
    expect(p.ironman).toBe(false);
    expect(p.ironmanReason).toBe(IronmanDisqualifyReason.GRAND_EXCHANGE);

    console.log('Ironman script checks passed');
});
