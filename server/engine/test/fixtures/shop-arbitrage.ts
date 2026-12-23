import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { default: NpcType } = await import('../../src/cache/config/NpcType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: ParamType } = await import('../../src/cache/config/ParamType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');

World.reload(false);
Component.load('data/pack');
Environment.node.members = true;
expect(ScriptProvider.load('data/pack')).toBeGreaterThan(0);

const inv = InvType.getId('inv');
const coins = ObjType.getId('coins');
const rubyRing = ObjType.getId('ruby_ring');
const shopVarp = VarPlayerType.getId('shop');
const shopBuyVarp = VarPlayerType.getId('shop_buy');
const shopSellVarp = VarPlayerType.getId('shop_sell');
const shopHaggleVarp = VarPlayerType.getId('shop_haggle');
const paramOwnedShop = ParamType.getId('owned_shop');
const paramSell = ParamType.getId('shop_sell_multiplier');
const paramBuy = ParamType.getId('shop_buy_multiplier');
const paramHaggle = ParamType.getId('shop_delta');

let nextSlot = 1;
function spawnShopPlayer(npcName: string): { player: any; shopId: number; baseStock: number } {
    const npc = NpcType.get(NpcType.getId(npcName));
    expect(npc).toBeDefined();
    const shopId = npc.params.get(paramOwnedShop) as number;
    const invType = InvType.get(shopId);
    const stockIndex = invType.stockobj ? invType.stockobj.indexOf(rubyRing) : -1;
    const baseStock = stockIndex >= 0 ? invType.stockcount![stockIndex] : -1;

    const slot = nextSlot++;
    const p = new NetworkPlayer(`shoptest${slot}`, BigInt(slot), BigInt(slot), new NullClientSocket());
    p.slot = slot;
    (World as any).players[slot] = p;
    p.x = 3222;
    p.z = 3222;
    p.invListenOnCom(inv, Component.getId('inventory:inv'), p.uid);
    p.invSet(inv, coins, 10_000, 0);

    p.vars[shopVarp] = shopId;
    p.vars[shopBuyVarp] = npc.params.get(paramBuy) as number;
    p.vars[shopSellVarp] = npc.params.get(paramSell) as number;
    p.vars[shopHaggleVarp] = npc.params.get(paramHaggle) as number;

    return { player: p, shopId, baseStock };
}

function shopPrice(player: any, procName: string, obj: number, stock: number): number {
    const proc = ScriptProvider.getByName(procName);
    expect(proc).toBeDefined();
    const state = ScriptRunner.init(proc!, player, null, [obj, stock]);
    ScriptRunner.execute(state);
    return state.popInt();
}

test('cheap ring shop cannot be bought from below its alchemy and cross-shop exits', () => {
    // Irksol's cheapringshop: what the player pays to buy a ruby ring at base stock.
    const irksol = spawnShopPlayer('irksol');
    expect(irksol.baseStock).toBeGreaterThan(0);
    const buyFromIrksol = shopPrice(irksol.player, '[proc,adjusted_item_cost_buying]', rubyRing, irksol.baseStock);

    // High Alchemy pays a flat 60% of the item's cost.
    const alchValue = Math.floor((ObjType.get(rubyRing).cost * 6) / 10);

    // Grum's goldshop: what the shop pays the player for one ruby ring at its base stock (0).
    const grum = spawnShopPlayer('grum');
    expect(grum.baseStock).toBe(0);
    const grumPays = shopPrice(grum.player, '[proc,adjusted_item_cost_selling]', rubyRing, grum.baseStock);

    expect(grumPays).toBeGreaterThan(0);

    if (buyFromIrksol <= alchValue || buyFromIrksol <= grumPays) {
        throw new Error(
            `cheapringshop sells ruby_ring for ${buyFromIrksol}gp at base stock, ` +
            `but high-alchemy pays ${alchValue}gp and Grum's goldshop pays ${grumPays}gp - ` +
            'buying and reselling mints gp from nothing'
        );
    }

    console.log('shop arbitrage checks passed');
});
