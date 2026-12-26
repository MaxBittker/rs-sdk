// What a shop asks and pays goes down with every piece it has too many and up with every piece it lacks, within fixed limits, and stays
// at the limit however many lie there: also with more millions of one thing than a player should ever bring.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js'; // first: it loads the engine in the right order

import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
const MANY = [71_582_788, 71_582_789, 100_000_000, 143_165_576, 143_165_577, 214_748_364, 214_748_365, 2_000_000_000];

/** pays and asks: thousandths of the value at the usual stock; step: how much they change for each piece more or less. */
function keeper(at: [number, number], who: string, shop: string, goods: string[], pays: number, asks: number, step: number): void {
    const p = sim.player({ name: who.slice(0, 12), at, all: 70, inv: ['coins*1000000', ...goods.map(name => `${name}*40`)] });
    p.npc('Trade', who);
    assert.equal(p.main, 'shop_template', p.flush().join(' / '));
    const type = InvType.get(InvType.getId(shop));
    const shelf = World.getInventory(type.id)!;
    for (const name of goods) {
        const { id, cost } = ObjType.get(ObjType.getId(name));
        const usual = Math.max(0, type.stockcount?.[type.stockobj?.indexOf(id) ?? -1] ?? 0);
        const old = shelf.items.findIndex(item => item?.id === id);
        const slot = old === -1 ? shelf.items.findIndex(item => !item) : old;
        const price = (part: number, stock: number) => Math.floor((cost * Math.max(100, part - Math.min(1000, Math.max(-5000, (stock - usual) * step)))) / 1000);
        // the shelf is set anew before every click: goods come and go by themselves
        const click = (op: number, com: string, stock: number) => {
            shelf.set(slot, { id, count: stock });
            const pack = p.items('inv').findIndex(item => item.startsWith(`${name}*`));
            const coins = p.count('coins');
            const lines = com.endsWith('side:inv') ? p.slotButton(op, com, pack, 'inv') : p.slotButton(op, com, slot, shop);
            return op === 1 ? Number(lines.join(' ').match(/ (\d+)gp\./)?.[1]) : p.count('coins') - coins;
        };
        for (const stock of [1, 2, 3, 5, 8, 11, 14, 20, 40, 598, 600, 603, 650, 5000, ...MANY]) {
            const pay = price(pays, Math.max(stock, usual));
            const ask = Math.max(1, price(asks, stock));
            assert.equal(click(1, 'shop_template_side:inv', stock), pay, `${shop} pays, ${stock} ${name} there`);
            assert.equal(click(2, 'shop_template_side:inv', stock), pay, `one ${name} sold, ${stock} there`);
            assert.equal(click(1, 'shop_template:inv', stock), ask, `${shop} asks, ${stock} ${name} there`);
            assert.equal(click(2, 'shop_template:inv', stock), -ask, `one ${name} bought, ${stock} there`);
            assert.ok(pay <= ask, `${shop} pays more than it asks for ${name}, ${stock} there`);
        }
        console.log(`${shop}: ${name}, value ${cost}, usual stock ${usual}: ${[1, 11, 603, 100_000_000].map(n => `${n} there: pays ${price(pays, Math.max(n, usual))}, asks ${Math.max(1, price(asks, n))}`).join('; ')}`);
    }
}

keeper([3211, 3247], 'generalshopkeeper1', 'generalshop1', ['rune_arrow'], 400, 1300, 30);
keeper([3233, 3423], 'lowe', 'archeryshop', ['adamant_arrow'], 550, 1000, 10);
sim.done('shop-prices: ok');
