import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Database } from 'bun:sqlite';
import { db } from '../../src/db/query.js';
import { IronmanDisqualifyReason } from '../../src/engine/entity/Ironman.js';
import {
    handleHiscoresPage,
    handleHiscoresPlayerPage,
    handleHiscoresOutfitPage,
    handleHiscoresBankPage,
    handleHiscoresRunitePage,
    handleIronmanStatusApi,
    handleHiscoresJsonApi
} from '../../src/web/pages/hiscores.js';

const database = new Database('db.sqlite');
database.exec(`CREATE TABLE account(id INTEGER PRIMARY KEY,username TEXT,staffmodlevel INTEGER);
    CREATE TABLE hiscore(profile TEXT,account_id INTEGER,type INTEGER,level INTEGER,value INTEGER,playtime INTEGER);
    CREATE TABLE hiscore_large(profile TEXT,account_id INTEGER,type INTEGER,level INTEGER,value INTEGER,playtime INTEGER);
    CREATE TABLE hiscore_outfit(profile TEXT,account_id INTEGER,value INTEGER,items TEXT,appearance TEXT);
    CREATE TABLE hiscore_bank(profile TEXT,account_id INTEGER,value INTEGER,items TEXT);
    CREATE TABLE runite_mine(id INTEGER PRIMARY KEY AUTOINCREMENT,timestamp TEXT,profile TEXT,username TEXT);
    INSERT INTO account VALUES(1,'IronHero',0),(2,'NormalMain',0),(3,'LegacyOld',0),(4,'StaffMod',2);
    INSERT INTO hiscore_large VALUES('main',1,0,800,1000,200),('main',2,0,1500,5000,100),('main',3,0,1200,3000,150),('main',4,0,2000,9000,10);
    INSERT INTO hiscore VALUES('main',1,1,70,100,200),('main',2,1,99,500,100),('main',3,1,85,300,150);
    INSERT INTO hiscore VALUES('main',1,100,40,40,200),('main',2,100,90,90,100);
    INSERT INTO hiscore_outfit VALUES('main',1,50000,'[{"name":"Rune platebody","value":50000}]',NULL),('main',2,500000,'[{"name":"Dragon chain","value":500000}]',NULL);
    INSERT INTO hiscore_bank VALUES('main',1,100000,'[{"name":"Shrimps","value":100000,"count":100}]'),('main',2,900000,'[{"name":"Shrimps","value":900000,"count":900}]');
    INSERT INTO runite_mine(timestamp,profile,username) VALUES(datetime('now'),'main','IronHero'),(datetime('now'),'main','NormalMain'),(datetime('now'),'main','NormalMain');`);

for (const migration of ['20261011000000_hiscore_rank_indexes', '20261022000000_hiscore_playtime_ms', '20261022010000_hiscore_normalized_rank', '20261215000000_account_ironman', '20261216000000_hiscore_relogs', '20261216010000_account_relogs']) {
    database.exec(readFileSync(new URL(`../../prisma/singleworld/migrations/${migration}/migration.sql`, import.meta.url), 'utf8'));
}

// IronHero is Iron Man; NormalMain was disqualified by trade; LegacyOld has no account_ironman row
database.exec(`INSERT INTO account_ironman(account_id,profile,ironman,disqualified_reason,pvp_xp,shop_advantage_gp) VALUES
    (1,'main',1,'none',2500,150),
    (2,'main',0,'trade',0,0);`);

try {
    // 1. Main hiscores (All Players vs Iron Man toggle)
    const allRes = await handleHiscoresPage(new URL('http://localhost/hiscores'));
    assert.ok(allRes);
    const allHtml = await allRes.text();
    assert.ok(allHtml.includes('NormalMain'));
    assert.ok(allHtml.includes('LegacyOld'));
    assert.ok(allHtml.includes('IronHero'));
    assert.ok(allHtml.includes('ironman=1'), 'hiscores page includes Iron Man toggle link');

    const ironRes = await handleHiscoresPage(new URL('http://localhost/hiscores?ironman=1'));
    assert.ok(ironRes);
    const ironHtml = await ironRes.text();
    assert.ok(ironHtml.includes('IronHero'));
    assert.ok(!ironHtml.includes('NormalMain'), 'Iron Man board excludes disqualified players');
    assert.ok(!ironHtml.includes('LegacyOld'), 'Iron Man board excludes legacy accounts');
    assert.ok(ironHtml.includes('name="ironman" value="1"'), 'search forms preserve ironman toggle');

    // Relogs cost 6 ticks each on every board. RelogHero has the lower raw playtime.
    database.exec(`INSERT INTO account VALUES(5,'RelogHero',0);
        INSERT INTO account_ironman(account_id,profile,ironman) VALUES(5,'main',1);
        INSERT INTO hiscore(profile,account_id,type,level,value,playtime,relogs) VALUES('main',1,2,50,1,200,1),('main',5,2,50,1,190,3);`);
    const relogBoard = async (query: string) => (await (await handleHiscoresJsonApi(new URL(`http://localhost/api/hiscores?category=2${query}`)))!.json()).rows.map((r: any) => [r.username, r.playtime]);
    assert.deepEqual(await relogBoard(''), [['IronHero', 206], ['RelogHero', 208]], 'normal board ranks and shows the charged time');
    assert.deepEqual(await relogBoard('&ironman=1'), [['IronHero', 206], ['RelogHero', 208]], 'Iron Man board ranks and shows the charged time');
    const relogPage = async (query: string) => (await handleHiscoresPlayerPage(new URL(`http://localhost/hiscores/player/RelogHero${query}`)))!.text();
    assert.ok((await relogPage('')).includes('208 ticks normalized'));
    assert.ok((await relogPage('?ironman=1')).includes('208 ticks normalized'), 'player page matches the board');

    // 2. Player page: normal view has no auto badge, ironman=1 ranks IronHero #1 and NormalMain as -
    const normalPlayer = await handleHiscoresPlayerPage(new URL('http://localhost/hiscores/player/IronHero'));
    assert.ok(normalPlayer);
    const normalPlayerHtml = await normalPlayer.text();
    assert.equal(normalPlayerHtml.match(/>Maxed<\/a><\/td>\s*<td align="right">(\d+)<\/td>/)?.[1], '3');

    const ironPlayer = await handleHiscoresPlayerPage(new URL('http://localhost/hiscores/player/IronHero?ironman=1'));
    assert.ok(ironPlayer);
    const ironPlayerHtml = await ironPlayer.text();
    assert.equal(ironPlayerHtml.match(/>Maxed<\/a><\/td>\s*<td align="right">(\d+)<\/td>/)?.[1], '1');

    const disqPlayerIron = await handleHiscoresPlayerPage(new URL('http://localhost/hiscores/player/NormalMain?ironman=1'));
    assert.ok(disqPlayerIron);
    const disqPlayerIronHtml = await disqPlayerIron.text();
    assert.equal(disqPlayerIronHtml.match(/>Maxed<\/a><\/td>\s*<td align="right">(-|\d+)<\/td>/)?.[1], '-');

    // 3. Outfit, Bank (including search), and Runite boards filter by Iron Man
    const outfitIron = await (await handleHiscoresOutfitPage(new URL('http://localhost/hiscores/outfit?ironman=1')))!.text();
    assert.ok(outfitIron.includes('IronHero'));
    assert.ok(!outfitIron.includes('NormalMain'));

    const bankIron = await (await handleHiscoresBankPage(new URL('http://localhost/hiscores/bank?ironman=1')))!.text();
    assert.ok(bankIron.includes('IronHero'));
    assert.ok(!bankIron.includes('NormalMain'));

    const bankSearchIron = await (await handleHiscoresBankPage(new URL('http://localhost/hiscores/bank?ironman=1&q=shrimp')))!.text();
    assert.ok(bankSearchIron.includes('IronHero'));
    assert.ok(!bankSearchIron.includes('NormalMain'));

    const runiteIron = await (await handleHiscoresRunitePage(new URL('http://localhost/hiscores/runite?ironman=1')))!.text();
    assert.ok(runiteIron.includes('IronHero'));
    assert.ok(!runiteIron.includes('NormalMain'));

    // 4. Programmatic JSON APIs (/api/ironman and /api/hiscores)
    const apiHero = await (await handleIronmanStatusApi(new URL('http://localhost/api/ironman/IronHero')))!.json();
    assert.equal(apiHero.ironman, true);
    assert.equal(apiHero.reason, 'none');
    assert.equal(apiHero.pvpXp, 250);
    assert.equal(apiHero.pvpXpLimit, 10_000);
    assert.equal(apiHero.shopAdvantageGp, 150);
    assert.equal(apiHero.shopAdvantageGpLimit, 1_000);
    assert.equal(apiHero.source, 'database');

    const apiMain = await (await handleIronmanStatusApi(new URL('http://localhost/api/ironman?player=NormalMain')))!.json();
    assert.equal(apiMain.ironman, false);
    assert.equal(apiMain.reason, 'trade');

    const apiLegacy = await (await handleIronmanStatusApi(new URL('http://localhost/api/ironman/LegacyOld')))!.json();
    assert.equal(apiLegacy.ironman, false);
    assert.equal(apiLegacy.reason, 'legacy');

    const apiStaff = await handleIronmanStatusApi(new URL('http://localhost/api/ironman/StaffMod'));
    assert.equal(apiStaff!.status, 404);

    // Live player lookup overrides DB while online
    const fakeLive = {
        username: 'ironhero',
        staffModLevel: 0,
        ironman: false,
        ironmanReason: IronmanDisqualifyReason.GRAND_EXCHANGE,
        ironmanPvpXp: 4000,
        ironmanShopAdvantageGp: 500
    } as any;
    const apiLive = await (await handleIronmanStatusApi(new URL('http://localhost/api/ironman/IronHero'), () => fakeLive))!.json();
    assert.equal(apiLive.source, 'live');
    assert.equal(apiLive.ironman, false);
    assert.equal(apiLive.reason, 'grand_exchange');
    assert.equal(apiLive.pvpXp, 400);

    const apiBoard = await (await handleHiscoresJsonApi(new URL('http://localhost/api/hiscores?ironman=1&category=0&player=ironhero')))!.json();
    assert.equal(apiBoard.ironman, true);
    assert.equal(apiBoard.total, 1);
    assert.equal(apiBoard.rows[0].username, 'IronHero');
    assert.equal(apiBoard.player.rank, 1);

    for (const bad of ['999', '-1', '101']) {
        assert.equal((await handleHiscoresJsonApi(new URL(`http://localhost/api/hiscores?category=${bad}`)))!.status, 400, 'unknown boards are never cached');
    }
    assert.equal((await handleHiscoresJsonApi(new URL('http://localhost/api/hiscores?category=100')))!.status, 200);

    console.log('Ironman hiscores and API checks passed');
} finally {
    database.close();
    await db.destroy();
}
