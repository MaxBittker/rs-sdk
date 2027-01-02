import { describe, expect, test } from 'bun:test';

// StateCollector imports the browser client graph. A tiny DOM shim is enough
// for module initialization because these tests exercise collection only.
(globalThis as any).window = {};
(globalThis as any).document = {
    hidden: false,
    body: { appendChild() {}, removeChild() {} },
    addEventListener() {},
    removeEventListener() {},
    getElementById() { return null; },
    createElement(tag: string) {
        if (tag === 'canvas') {
            return {
                width: 0,
                height: 0,
                getContext: () => ({
                    clearRect() {},
                    drawImage() {},
                    getImageData() { return {}; }
                })
            };
        }
        return {};
    }
};

const { BotStateCollector } = await import('./StateCollector.js');
const { default: IfType } = await import('#/config/IfType.js');
const { default: ObjType } = await import('#/config/ObjType.js');
const { default: LocType } = await import('#/config/LocType.js');

function createClient() {
    const skills = new Array(21).fill(1);
    skills[3] = 10;

    const client: any = {
        getClientCycle: () => 100,
        localPlayer: {
            name: 'Tester',
            combatLevel: 3,
            x: 128,
            z: 128,
            faceEntity: 7,
            // Deliberately different: the removed field must never win.
            targetId: 99,
            combatCycle: 120,
            damageCycles: new Int32Array([110, 0, 0, 0]),
            damageValues: new Int32Array([2, 0, 0, 0]),
            primaryAnim: -1,
            spotanimId: -1
        },
        statEffectiveLevel: [...skills],
        statBaseLevel: [...skills],
        mapBuildBaseX: 3200,
        mapBuildBaseZ: 3200,
        minusedlevel: 0,
        runenergy: 100,
        runweight: 0,
        npcCount: 1,
        npcIds: [7],
        npc: {
            7: {
                type: { name: 'Rat', vislevel: 1, op: ['Attack'] },
                x: 256,
                z: 128,
                health: 0,
                totalHealth: 0,
                faceEntity: -1,
                combatCycle: 0,
                primaryAnim: -1,
                spotanimId: -1,
                damageCycles: new Int32Array(4),
                damageValues: new Int32Array(4)
            }
        }
    };
    return client;
}

describe('BotStateCollector combat state', () => {
    test('publishes observed player equipment and cast animations without treating unknown health as death', () => {
        const client = createClient();
        client.playerCount = 1;
        client.playerIds = [13];
        client.players = [];
        client.players[13] = {name:'BowBinder',combatLevel:126,x:384,z:128,faceEntity:32775,combatCycle:120,
            primaryAnim:710,spotanimId:177,appearance:new Uint16Array([0,0,0,512+861]),headicons:16,health:0,totalHealth:0};
        const original = ObjType.list;
        (ObjType as any).list = () => ({name:'Magic shortbow'});
        try {
            const collector = new BotStateCollector(client);
            collector.setReachabilityEnabled(false);
            const observed = (collector as any).collectNearbyPlayers(100)[0];
            expect(observed).toMatchObject({name:'BowBinder',weaponId:861,weaponName:'Magic shortbow',animId:710,
                spotanimId:177,headicons:16,hp:null,combatTargetType:'player',combatTargetIndex:7});
        } finally {(ObjType as any).list = original;}
    });
    test('uses the public tick for damage events and faceEntity for targeting', () => {
        const client = createClient();
        const collector = new BotStateCollector(client);

        (collector as any).collectCombatEvents(12);
        const player = (collector as any).collectPlayerState(12, 100);

        expect(player.combat.targetIndex).toBe(7);
        expect(player.combat.lastDamageTick).toBe(12);
        expect((collector as any).combatEvents[0].tick).toBe(12);
    });

    test('publishes UI-observed and same-tick duplicate messages on newer revisions', () => {
        const client = createClient();
        client.chatText = ['Hello'];
        client.chatUsername = ['Guide'];
        client.chatType = [0];
        client.messageTick = [9_999];
        client.messageSequence = [1];
        const collector = new BotStateCollector(client);

        // UI polling sees the message at server tick 5, but must not consume
        // the publication cursor before an agent-visible state is sent.
        const uiState = collector.collectState(5, false);
        expect(uiState.revision).toBe(0);
        expect(uiState.gameMessages[0]!.observationId).toBeUndefined();
        expect(uiState.combatEvents[0]!.observationId).toBeUndefined();

        const published = collector.collectState(6, true);
        expect(published.revision).toBe(1);
        expect(published.gameMessages[0]).toMatchObject({ tick: 5, observationId: 1 });
        expect(published.combatEvents[0]).toMatchObject({ tick: 5, observationId: 1 });

        // A repeated publication at the same server tick advances revision,
        // while old evidence retains its original observation id.
        const repeated = collector.collectState(6, true);
        expect(repeated).toMatchObject({ tick: 6, revision: 2 });
        expect(repeated.gameMessages[0]!.observationId).toBe(1);

        client.chatText.unshift('Hello');
        client.chatUsername.unshift('Guide');
        client.chatType.unshift(0);
        client.messageTick.unshift(9_999);
        client.messageSequence.unshift(2);
        const sameTickDuplicate = collector.collectState(6, true);

        expect(sameTickDuplicate.revision).toBe(3);
        expect(sameTickDuplicate.gameMessages.map(message => message.observationId)).toEqual([1, 3]);
    });

    test('represents unrevealed NPC health as unknown rather than dead', () => {
        const client = createClient();
        const collector = new BotStateCollector(client);

        const [npc] = (collector as any).collectNearbyNpcs(100);

        expect(npc.hp).toBeNull();
        expect(npc.maxHp).toBeNull();
        expect(npc.healthPercent).toBeNull();
    });

    test('reports health only inside the hitbar window, so respawns are not stuck at 0', () => {
        const client = createClient();
        client.npc[7].health = 0;
        client.npc[7].totalHealth = 22;
        const collector = new BotStateCollector(client);

        // Freshly hit (combatCycle runs 400 cycles past the hit): health is known.
        client.npc[7].combatCycle = 150;
        const [fighting] = (collector as any).collectNearbyNpcs(100);
        expect(fighting).toMatchObject({ hp: 0, maxHp: 22, healthPercent: 0, inCombat: true });

        // The window has passed — the entity keeps the dead value through respawn,
        // but the collector must go back to "unknown", not advertise a corpse.
        client.npc[7].combatCycle = 90;
        const [respawned] = (collector as any).collectNearbyNpcs(100);
        expect(respawned).toMatchObject({ hp: null, maxHp: null, healthPercent: null, inCombat: false });
    });

    test('drops a stale pinned target once nothing corroborates the fight', () => {
        const client = createClient();
        client.localPlayer.combatCycle = 90; // last hit long over
        const collector = new BotStateCollector(client);

        // Facing just began: walk-up grace keeps the target live.
        const approaching = (collector as any).collectPlayerState(1, 100);
        expect(approaching.combat).toMatchObject({ inCombat: true, targetIndex: 7 });

        // Ten+ seconds later with no hits on either side, the facing is just
        // the character staring at its old target (e.g. after a reconnect).
        const stale = (collector as any).collectPlayerState(2, 700);
        expect(stale.combat).toMatchObject({ inCombat: false, targetIndex: -1, targetType: 'none' });

        // But a fresh hit on the target (one-sided fight) keeps it real.
        client.npc[7].combatCycle = 800;
        const fighting = (collector as any).collectPlayerState(3, 700);
        expect(fighting.combat).toMatchObject({ inCombat: true, targetIndex: 7 });
    });

    test('does not identify talking or trading with a shopkeeper as a fight', () => {
        const client = createClient();
        client.npc[7].type = { name: 'Shop keeper', vislevel: 0, op: ['Talk-to', 'Trade'] };
        client.localPlayer.combatCycle = 90;
        const collector = new BotStateCollector(client);
        expect((collector as any).collectPlayerState(1, 100).combat)
            .toMatchObject({ inCombat: false, targetIndex: -1, targetType: 'none' });

        // Recent damage from another entity must not make the shopkeeper our opponent.
        client.localPlayer.combatCycle = 120;
        expect((collector as any).collectPlayerState(2, 100).combat)
            .toMatchObject({ inCombat: true, targetIndex: -1, targetType: 'none' });
    });

    test('decodes player targets, which the client packs above the npc index space', () => {
        const client = createClient();
        client.localPlayer.faceEntity = 32768 + 3; // player slot 3, not npc 32771

        const collector = new BotStateCollector(client);
        const player = (collector as any).collectPlayerState(1, 100);

        expect(player.combat).toMatchObject({ inCombat: true, targetType: 'player', targetIndex: 3 });
    });

    test('exposes death and respawn transitions with a stable life id', () => {
        const client = createClient();
        const collector = new BotStateCollector(client);

        const alive = (collector as any).collectPlayerState(1, 100);
        client.statEffectiveLevel[3] = 0;
        const dead = (collector as any).collectPlayerState(2, 100);
        client.statEffectiveLevel[3] = 10;
        const respawned = (collector as any).collectPlayerState(3, 100);

        expect(alive).toMatchObject({ isDead: false, lifeId: 1, respawnCount: 0 });
        expect(dead).toMatchObject({ isDead: true, lifeId: 1, lastDeathTick: 2 });
        expect(respawned).toMatchObject({ isDead: false, lifeId: 2, respawnCount: 1 });
    });

    test('reads the skull from the head icons, not the untransmitted pk_skull varp', () => {
        const client = createClient();
        client.var = [];
        const collector = new BotStateCollector(client);

        client.localPlayer.headicons = 0;
        expect(collector.collectState(1, true).isSkulled).toBeFalse();

        // Skull (bit 0) plus Protect from Melee (bit 3).
        client.localPlayer.headicons = 0x1 | 0x8;
        expect(collector.collectState(2, true).isSkulled).toBeTrue();

        // A prayer icon alone is not a skull, and varp 78 is never sent.
        client.localPlayer.headicons = 0x8;
        client.var[78] = 12_345;
        expect(collector.collectState(3, true).isSkulled).toBeFalse();
    });
});

describe('BotStateCollector op feedback', () => {
    test('counts a map-flag unset as a rejection only while the player stands still', () => {
        const client = createClient();
        client.mapFlagUnsetCount = 0;
        const collector = new BotStateCollector(client);

        // First collect only establishes the baseline.
        expect(collector.collectState(1, true).opFeedback).toMatchObject({
            opRejectedCount: 0,
            lastOpRejectedTick: -1
        });

        // Refused op: the flag is unset and the player has not moved.
        client.mapFlagUnsetCount = 1;
        expect(collector.collectState(2, true).opFeedback).toMatchObject({
            mapFlagUnsetCount: 1,
            opRejectedCount: 1,
            lastOpRejectedTick: 2
        });

        // A walk finishing also unsets the flag, but the player moved to get
        // there - that must not read as a rejection.
        client.localPlayer.x = 256;
        client.mapFlagUnsetCount = 2;
        expect(collector.collectState(3, true).opFeedback).toMatchObject({
            mapFlagUnsetCount: 2,
            opRejectedCount: 1,
            lastOpRejectedTick: 2
        });
    });

    test('an extra unpublished collect on the same tick cannot consume a delta', () => {
        const client = createClient();
        client.mapFlagUnsetCount = 0;
        const collector = new BotStateCollector(client);
        collector.collectState(1, true);

        client.mapFlagUnsetCount = 1;
        // BotOverlay polls for its UI between publications; that read must leave
        // the tracking alone rather than score a phantom "not moving since 2ms ago".
        expect(collector.collectState(2, false).opFeedback.opRejectedCount).toBe(1);
        expect(collector.collectState(2, true).opFeedback.opRejectedCount).toBe(1);

        client.mapFlagUnsetCount = 2;
        expect(collector.collectState(3, true).opFeedback.opRejectedCount).toBe(2);
    });
});

describe('BotStateCollector combat styles', () => {
    const SELECT_BUTTON = 5;

    /**
     * Install a combat tab shaped like the real ones: a layer holding one
     * select-button per style, each carrying its com_mode value in scriptOperand.
     */
    function defineCombatTab(interfaceId: number, styleCount: number): void {
        const layerId = interfaceId + 100;
        const buttonIds = Array.from({ length: styleCount }, (_, i) => interfaceId + 200 + i);

        (IfType.list as any)[interfaceId] = { id: interfaceId, children: [layerId] };
        (IfType.list as any)[layerId] = { id: layerId, children: buttonIds };
        buttonIds.forEach((id, index) => {
            (IfType.list as any)[id] = { id, buttonType: SELECT_BUTTON, scriptOperand: [index] };
        });
    }

    function collectStyles(tabInterfaceId: number, comMode: number) {
        const client = createClient();
        client.sideIcon = [tabInterfaceId, -1, -1];
        client.var = [];
        client.var[43] = comMode; // com_mode
        return (new BotStateCollector(client) as any).collectCombatStyle();
    }

    test('specialEnergy is percent and specialActive follows the toggle', () => {
        const client = createClient();
        client.var = [];
        client.var[300] = 750; // sa_energy
        client.var[301] = 1; // sa_attack
        const state = new BotStateCollector(client).collectState(1);
        expect(state.specialEnergy).toBe(75);
        expect(state.specialActive).toBe(true);
    });

    test('reads the style table from the combat tab, not the weapon name', () => {
        // combat_stabsword (weapon_stab): a bronze sword's index 2 is aggressive,
        // trains Strength and hits with Slash. Guessing from the name "sword"
        // used to report Controlled/Shared here, which trains nothing it claims.
        defineCombatTab(2276, 4);
        const style = collectStyles(2276, 0);

        expect(style.known).toBeTrue();
        expect(style.tabInterfaceId).toBe(2276);
        expect(style.styles.map((s: any) => `${s.name}/${s.type}/${s.trainsSkills.join('+')}/${s.damageType}`)).toEqual([
            'Stab/Accurate/Attack/Stab',
            'Lunge/Aggressive/Strength/Stab',
            'Slash/Aggressive/Strength/Slash',
            'Block/Defensive/Defence/Stab'
        ]);
    });

    test('separates the two sword tabs: scimitars really are controlled at index 2', () => {
        defineCombatTab(2423, 4); // combat_hacksword -> weapon_slash_table
        const style = collectStyles(2423, 2);

        expect(style.styles[2]).toMatchObject({
            name: 'Lunge',
            type: 'Controlled',
            trainsSkills: ['Attack', 'Strength', 'Defence'],
            damageType: 'Stab'
        });
        expect(style.currentStyle).toBe(2);
    });

    test('reports longrange as training Ranged and Defence', () => {
        defineCombatTab(1764, 3); // combat_bow
        const style = collectStyles(1764, 2);

        expect(style.styles[2]).toMatchObject({
            name: 'Longrange',
            type: 'Longrange',
            trainsSkills: ['Ranged', 'Defence'],
            damageType: 'Ranged'
        });
    });

    test('clamps com_mode to the styles the tab actually has, as the server does', () => {
        defineCombatTab(425, 3); // combat_blunt has 3 styles
        expect(collectStyles(425, 3).currentStyle).toBe(2);
    });

    test('says unknown rather than guessing when the tab is unrecognised', () => {
        defineCombatTab(6666, 2);
        const style = collectStyles(6666, 0);

        expect(style.known).toBeFalse();
        expect(style.styles).toEqual([
            { index: 0, name: 'Style 0', type: 'Unknown', trainsSkills: [], damageType: 'Unknown' },
            { index: 1, name: 'Style 1', type: 'Unknown', trainsSkills: [], damageType: 'Unknown' }
        ]);
    });
});

describe('BotStateCollector scenery', () => {
    // base form 50 on the map: nothing at 0, a closed trapdoor at 1, an open one at 2
    const HAM_THIEF = 90;
    const defineLoc = (id: number, props: Record<string, unknown>) =>
        Object.assign(Object.create(LocType.prototype), { id, name: null, op: null, width: 1, length: 1, forceapproach: 0, multiloc: null, multivarbit: -1, multivarp: -1, ...props });

    function nearbyLocs(value: number) {
        LocType.recent = [
            defineLoc(50, { name: 'ham_multi_trapdoor', multivarp: HAM_THIEF, multiloc: new Int32Array([-1, 51, 52]) }),
            defineLoc(51, { name: 'Trapdoor', op: ['Open', null, null, 'Pick-Lock', null] }),
            defineLoc(52, { name: 'Trapdoor', op: ['Climb-down', 'Close', null, null, null] }),
            defineLoc(60, { name: 'Tree', op: ['Chop down', null, null, null, null] })
        ] as never;
        LocType.idx = new Int32Array(1) as never;
        LocType.dat = {} as never;
        const client = createClient();
        client.var = [];
        client.var[HAM_THIEF] = value;
        const at = (id: number, x: number, z: number) => (_level: number, tileX: number, tileZ: number) => (tileX === x && tileZ === z ? (id << 14) | (2 << 29) : 0);
        client.world = { sceneType: at(60, 3, 3), wallType: () => 0, decorType: () => 0, gdType: at(50, 2, 1) };
        return new BotStateCollector(client).scanNearbyLocs(5).map(l => ({ id: l.id, name: l.name, x: l.x, z: l.z, options: l.optionsWithIndex }));
    }
    const TREE = { id: 60, name: 'Tree', x: 3203, z: 3203, options: [{ text: 'Chop down', opIndex: 1 }] };

    test('names scenery and its options as the player sees them, under the id of the map', () => {
        expect(nearbyLocs(1)).toEqual([{ id: 50, name: 'Trapdoor', x: 3202, z: 3201, options: [{ text: 'Open', opIndex: 1 }, { text: 'Pick-Lock', opIndex: 4 }] }, TREE]);
        expect(nearbyLocs(2)[0]!.options.map(o => o.text)).toEqual(['Climb-down', 'Close']);
    });

    test('leaves out scenery the player does not see', () => {
        expect(nearbyLocs(0)).toEqual([TREE]);
        expect(nearbyLocs(7)).toEqual([TREE]); // past the end of the list
    });
});

describe('BotStateCollector spellbook, multinpc target, and interface models', () => {
    test('detects attackable multinpc targets via getVisible and reports active spellbook', () => {
        const client = createClient();
        client.localPlayer.faceEntity = 7;
        client.localPlayer.combatCycle = 1200;
        client.npc = [];
        client.npc[7] = {
            type: {
                op: [null, null, null, null, null],
                getVisible: () => ({ op: [null, 'Attack', null, null, null] })
            }
        };
        client.sideIcon = [5855, -1, -1, -1, -1, -1, 12855];
        const collector = new BotStateCollector(client);
        const player = (collector as any).collectPlayerState(10, 1000);
        expect(player.combat.targetType).toBe('npc');
        expect(player.combat.targetIndex).toBe(7);
        expect(player.combat.inCombat).toBe(true);
        expect(player.spellbook).toBe('ancient');

        client.sideIcon[6] = 1151;
        expect((new BotStateCollector(client) as any).collectPlayerState(11, 1001).spellbook).toBe('standard');
    });

    test('exposes visible model components on open viewport interfaces', () => {
        const prev = IfType.list;
        try {
            IfType.list = [
                { type: 0, children: [1, 2] },
                { type: 6, buttonType: 0, width: 93, height: 93, model1Id: 6716 },
                { type: 6, buttonType: 1, width: 93, height: 93, model1Id: 6713 }
            ] as any;
            const client = createClient();
            client.mainModalId = 0;
            const iface = (new BotStateCollector(client) as any).collectInterfaceState();
            expect(iface.models).toEqual([
                { componentId: 1, modelId: 6716 },
                { componentId: 2, modelId: 6713 }
            ]);
        } finally {
            IfType.list = prev;
        }
    });
});
