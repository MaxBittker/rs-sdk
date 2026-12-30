import { playerSaveStore } from '#/engine/market/MarketStore.js';
import { PlayerInfoProt, Visibility } from '#/network/rsbuf/index.js';
import { CollisionFlag, CollisionType } from '#/engine/routefinder/index.js';

import Component from '#/cache/config/Component.js';
import FontType from '#/cache/config/FontType.js';
import InvType from '#/cache/config/InvType.js';
import LocType from '#/cache/config/LocType.js';
import NpcType from '#/cache/config/NpcType.js';
import ObjType from '#/cache/config/ObjType.js';
import { ParamHelper } from '#/cache/config/ParamHelper.js';
import ParamType from '#/cache/config/ParamType.js';
import ScriptVarType from '#/cache/config/ScriptVarType.js';
import SeqType from '#/cache/config/SeqType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { CoordGrid } from '#/engine/CoordGrid.js';
import { BlockWalk } from '#/engine/entity/BlockWalk.js';
import BuildArea from '#/engine/entity/BuildArea.js';
import CameraInfo from '#/engine/entity/CameraInfo.js';
import Entity from '#/engine/entity/Entity.js';
import { IRONMAN_COUNTER_MAX, IRONMAN_PVP_XP_LIMIT_TENTHS, IRONMAN_SAVE_TAG, IRONMAN_SHOP_ADVANTAGE_LIMIT_GP, IRONMAN_SHOP_OVERSTOCK_PRICE, IRONMAN_SHOP_UNDERSTOCK_SELL_PRICE, IronmanDisqualifyReason, RELOG_SAVE_TAG } from '#/engine/entity/Ironman.js';
import { EntityLifeCycle } from '#/engine/entity/EntityLifeCycle.js';
import { EntityTimer, PlayerTimerType } from '#/engine/entity/EntityTimer.js';
import HeroPoints from '#/engine/entity/HeroPoints.js';
import Loc from '#/engine/entity/Loc.js';
import { ModalState } from '#/engine/entity/ModalState.js';
import { MoveSpeed } from '#/engine/entity/MoveSpeed.js';
import { MoveStrategy } from '#/engine/entity/MoveStrategy.js';
import { isClientConnected } from '#/engine/entity/NetworkPlayer.js';
import Npc from '#/engine/entity/Npc.js';
import Obj from '#/engine/entity/Obj.js';
import PathingEntity from '#/engine/entity/PathingEntity.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import { PlayerQueueRequest, PlayerQueueType, QueueType, ScriptArgument } from '#/engine/entity/PlayerQueueRequest.js';
import { PlayerStat, PlayerStatEnabled, PlayerStatFree, PlayerStatNameMap } from '#/engine/entity/PlayerStat.js';
import InputTracking from '#/engine/entity/tracking/InputTracking.js';
import { WealthEventParams } from '#/engine/entity/tracking/WealthEvent.js';
import { changeNpcCollision, changePlayerOccCollision, findNaivePath, reachedEntity, reachedLoc, reachedObj } from '#/engine/GameMap.js';
import { Inventory, InventoryListener } from '#/engine/Inventory.js';
import ScriptFile from '#/engine/script/ScriptFile.js';
import ScriptPointer from '#/engine/script/ScriptPointer.js';
import ScriptProvider from '#/engine/script/ScriptProvider.js';
import ScriptRunner from '#/engine/script/ScriptRunner.js';
import ScriptState from '#/engine/script/ScriptState.js';
import ServerTriggerType from '#/engine/script/ServerTriggerType.js';
import World from '#/engine/World.js';
import Packet from '#/io/Packet.js';
import ChatFilterSettings from '#/network/game/server/model/ChatFilterSettings.js';
import HintArrow from '#/network/game/server/model/HintArrow.js';
import IfClose from '#/network/game/server/model/IfClose.js';
import IfSetTab from '#/network/game/server/model/IfSetTab.js';
import LastLoginInfo from '#/network/game/server/model/LastLoginInfo.js';
import MessageGame from '#/network/game/server/model/MessageGame.js';
import MidiJingle from '#/network/game/server/model/MidiJingle.js';
import MidiSong from '#/network/game/server/model/MidiSong.js';
import ResetAnims from '#/network/game/server/model/ResetAnims.js';
import ResetClientVarCache from '#/network/game/server/model/ResetClientVarCache.js';
import TutOpen from '#/network/game/server/model/TutOpen.js';
import UnsetMapFlag from '#/network/game/server/model/UnsetMapFlag.js';
import UpdateInvStopTransmit from '#/network/game/server/model/UpdateInvStopTransmit.js';
import UpdatePid from '#/network/game/server/model/UpdatePid.js';
import SetPlayerOp from '#/network/game/server/model/SetPlayerOp.js';
import MinimapToggle from '#/network/game/server/model/MinimapToggle.js';
import SetMultiway from '#/network/game/server/model/SetMultiway.js';
import UpdateRebootTimer from '#/network/game/server/model/UpdateRebootTimer.js';
import UpdateRunEnergy from '#/network/game/server/model/UpdateRunEnergy.js';
import UpdateStat from '#/network/game/server/model/UpdateStat.js';
import VarpLarge from '#/network/game/server/model/VarpLarge.js';
import VarpSmall from '#/network/game/server/model/VarpSmall.js';
import ServerGameMessage from '#/network/game/server/ServerGameMessage.js';
import { LoggerEventType } from '#/server/logger/LoggerEventType.js';
import { ChatModePrivate, ChatModePublic, ChatModeTradeDuel } from '#/engine/entity/ChatModes.js';
import Environment from '#/util/Environment.js';
import { toDisplayName } from '#/util/JString.js';
import LinkList from '#/datastruct/LinkList.js';
import VarBitType from '#/cache/config/VarBitType.js';
import FriendlistLoaded from '#/network/game/server/model/FriendlistLoaded.js';
import UpdateIgnoreList from '#/network/game/server/model/UpdateIgnoreList.js';
import Midi from '#/cache/midi/Midi.js';

const levelExperience = new Int32Array(99);

let acc = 0;
for (let i = 0; i < 99; i++) {
    const level = i + 1;
    const delta = Math.floor(level + Math.pow(2.0, level / 10.0) * 300.0);
    acc += delta;
    levelExperience[i] = Math.floor(acc / 4) * 10;
}

export function getLevelByExp(exp: number) {
    for (let i = 98; i >= 0; i--) {
        if (exp >= levelExperience[i]) {
            return Math.min(i + 2, 99);
        }
    }

    return 1;
}

export function getExpByLevel(level: number) {
    return levelExperience[level - 2];
}

export default class Player extends PathingEntity {
    static readonly DESIGN_BODY_COLORS: number[][] = [
        [6798, 107, 10283, 16, 4797, 7744, 5799, 4634, 33697, 22433, 2983, 54193],
        [8741, 12, 64030, 43162, 7735, 8404, 1701, 38430, 24094, 10153, 56621, 4783, 1341, 16578, 35003, 25239],
        [25238, 8742, 12, 64030, 43162, 7735, 8404, 1701, 38430, 24094, 10153, 56621, 4783, 1341, 16578, 35003],
        [4626, 11146, 6439, 12, 4758, 10270],
        [4550, 4537, 5681, 5673, 5790, 6806, 8076, 4574]
    ];

    static readonly MALE_FEMALE_MAP = new Map<number, number>([
        [0, 45],
        [1, 47],
        [2, 48],
        [3, 49],
        [4, 50],
        [5, 51],
        [6, 52],
        [7, 53],
        [8, 54],
        [9, 55],
        [18, 56],
        [19, 56],
        [20, 56],
        [21, 56],
        [22, 56],
        [23, 56],
        [24, 56],
        [25, 56],
        [26, 61],
        [27, 63],
        [28, 62],
        [29, 65],
        [30, 64],
        [31, 63],
        [32, 66],
        [33, 67],
        [34, 68],
        [35, 69],
        [36, 70],
        [37, 71],
        [38, 72],
        [39, 76],
        [40, 75],
        [41, 78],
        [42, 79],
        [43, 80],
        [44, 81]
    ]);

    static readonly FEMALE_MALE_MAP = new Map<number, number>([
        [45, 0],
        [46, 0],
        [47, 1],
        [48, 2],
        [49, 3],
        [50, 4],
        [51, 5],
        [52, 6],
        [53, 7],
        [54, 8],
        [55, 9],
        [56, 18],
        [57, 18],
        [58, 18],
        [59, 18],
        [60, 18],
        [61, 26],
        [62, 27],
        [63, 28],
        [64, 29],
        [65, 29],
        [66, 32],
        [67, 33],
        [68, 34],
        [69, 35],
        [70, 36],
        [71, 37],
        [72, 38],
        [73, 36],
        [74, 36],
        [75, 40],
        [76, 39],
        [77, 36],
        [78, 41],
        [79, 42],
        [80, 43],
        [81, 44]
    ]);

    // Only containers holding player-owned assets belong here; crafting previews do not.
    static readonly RECOVERABLE_INVENTORIES = ['tradeoffer', 'dueloffer', 'duelwinnings', 'partyroom_tempinv', 'deathkeep', 'trail_rewardinv', 'trawler_rewardinv', 'duelarrows'];
    recoveryItems: { id: number; count: number }[] = [];

    /** Retry saved overflow when space becomes available, without dropping anything. */
    recoverItems() {
        if (!this.recoveryItems.length) return;
        const inv = this.getInventory(InvType.INV)!;
        const bank = this.getInventory(InvType.getId('bank'))!;
        this.recoveryItems = this.recoveryItems.flatMap(item => {
            let count = item.count - inv.add(item.id, item.count);
            if (count) {
                const type = ObjType.get(item.id);
                count -= bank.add(type.certtemplate !== -1 ? type.certlink : item.id, count);
            }
            return count ? [{ id: item.id, count }] : [];
        });
    }

    save(checkpoint = true) {
        // Coalesce escrow + pending recovery items by id so repeated saves never
        // inflate recovery entry count with duplicate entries.
        const recoveryCounts = new Map<number, number>();
        const addRecovery = (id: number, count: number) => {
            if (count <= 0) return;
            recoveryCounts.set(id, (recoveryCounts.get(id) ?? 0) + count);
        };
        for (const item of this.recoveryItems) addRecovery(item.id, item.count);
        for (const name of Player.RECOVERABLE_INVENTORIES) {
            const inventory = this.invs.get(InvType.getId(name));
            if (inventory) {
                for (const item of inventory.itemsFiltered) addRecovery(item.id, item.count);
            }
        }
        const recovery: { id: number; count: number }[] = [];
        for (const [id, total] of recoveryCounts) {
            let remaining = total;
            while (remaining > 0) {
                const chunk = Math.min(remaining, 0x7fffffff);
                recovery.push({ id, count: chunk });
                remaining -= chunk;
            }
        }
        if (recovery.length > 65535) throw new Error('Too many recovery items to save.');

        let permInvMaxBytes = 0;
        for (const [typeId, inventory] of this.invs) {
            if (InvType.get(typeId).scope === InvType.SCOPE_PERM) {
                permInvMaxBytes += 4 + inventory.capacity * 7;
            }
        }
        const needed = 4096 + this.vars.length * 7 + permInvMaxBytes + this.afkZones.length * 4 + recovery.length * 6;
        const sav = needed <= 30000 ? Packet.alloc(2) : needed <= 100000 ? Packet.alloc(3) : needed <= 500000 ? Packet.alloc(4) : Packet.alloc(needed);
        let bytes: Uint8Array;
        try {
            sav.p2(PlayerLoading.SAV_MAGIC); // magic
            sav.p2(PlayerLoading.SAV_VERSION); // version

            const safe = this.delayed && this.safeX !== -1;
            sav.p2(safe ? this.safeX : this.x);
            sav.p2(safe ? this.safeZ : this.z);
            sav.p1(safe ? this.safeLevel : this.level);
            for (let i = 0; i < 7; i++) {
                sav.p1(this.body[i]);
            }
            for (let i = 0; i < 5; i++) {
                sav.p1(this.colors[i]);
            }
            sav.p1(this.gender);
            sav.p2(this.runenergy);
            sav.p4(this.playtime);

            for (let i = 0; i < 21; i++) {
                sav.p4(this.stats[i]);
                sav.p1(this.levels[i]);
            }

            let saved = 0;
            const varpCountPos = sav.pos;
            sav.p2(0); // backfill the count after writing the nonzero permanent vars
            for (let id = 0; id < this.vars.length; id++) {
                if (this.vars[id] !== 0 && VarPlayerType.get(id).scope === VarPlayerType.SCOPE_PERM) {
                    sav.p2(id);
                    sav.pVarInt(this.vars[id]);
                    saved++;
                }
            }
            const varpEndPos = sav.pos;
            sav.pos = varpCountPos;
            sav.p2(saved);
            sav.pos = varpEndPos;

            let invCount = 0;
            const invStartPos = sav.pos;
            sav.p1(0); // placeholder for saved inventory count
            for (const [typeId, inventory] of this.invs) {
                const invType = InvType.get(typeId);
                if (invType.scope !== InvType.SCOPE_PERM) {
                    continue;
                }

                sav.p2(typeId);
                sav.p2(inventory.capacity);
                for (let slot = 0; slot < inventory.capacity; slot++) {
                    const obj = inventory.get(slot);
                    if (!obj) {
                        sav.p2(0);
                        continue;
                    }

                    sav.p2(obj.id + 1);
                    if (obj.count >= 255) {
                        sav.p1(255);
                        sav.p4(obj.count);
                    } else {
                        sav.p1(obj.count);
                    }
                }
                invCount++;
            }
            // set the total saved inv count as the placeholder
            sav.data[invStartPos] = invCount;

            // afk zones
            sav.p1(this.afkZones.length);
            for (let index: number = 0; index < this.afkZones.length; index++) {
                sav.p4(this.afkZones[index]);
            }
            sav.p2(this.lastAfkZone);

            // chat modes
            sav.p1((this.publicChat << 4) | (this.privateChat << 2) | this.tradeDuel);

            // last login info
            sav.p8(this.lastLoginTime);

            // Serialize escrow separately. Never close another player's interface or mutate
            // their live inventory while taking an exchange transaction's recovery snapshot.
            sav.p2(recovery.length);
            for (const item of recovery) {
                sav.p2(item.id);
                sav.p4(item.count);
            }

            for (let i = 0; i < 21; i++) {
                sav.p4(this.levelPlaytime[i]);
            }

            // v10: keep raw tick counters above for compatibility/auditing, and
            // persist independent durations so future tick-rate changes are safe.
            sav.p8(BigInt(this.playtimeMs));
            for (let i = 0; i < 21; i++) sav.p8(BigInt(this.levelPlaytimeMs[i]));

            // Implicit Iron Man state, as a tagged block after the v10 body. Deliberately not a version
            // bump: servers without this feature refuse a newer version (locking players out after a
            // rollback) but ignore bytes past the fields they know.
            sav.p4(IRONMAN_SAVE_TAG);
            sav.p1(this.ironman ? 1 : 0);
            sav.p1(this.ironmanReason);
            sav.p4(this.ironmanPvpXp);
            sav.p4(this.ironmanShopAdvantageGp);

            // Its own block for the same reason: servers that only know the one above skip it.
            sav.p4(RELOG_SAVE_TAG);
            sav.p4(this.relogs);
            for (let i = 0; i < 21; i++) sav.p4(this.levelRelogs[i]);

            sav.p4(Packet.getcrc(sav.data, 0, sav.pos));
            // Snapshots outlive this call (SQLite, worker messages, pending logouts).
            // Give them owned bytes so the serialization packet can be reused.
            bytes = sav.data.slice(0, sav.pos);
        } finally {
            sav.release();
        }
        if (checkpoint && playerSaveStore()) World.checkpointPlayers(this, bytes);
        return bytes;
    }

    username: string;
    username37: bigint;
    hash64: bigint;
    displayName: string;
    body: number[] = [
        0, // hair
        10, // beard
        18, // body
        26, // arms
        33, // gloves
        36, // legs
        42 // boots
    ];
    colors: number[] = [0, 0, 0, 0, 0];
    gender: number = 0;
    run: number = 0;
    tempRun: number = 0;
    runenergy: number = 10000;
    lastRunEnergy: number = -1;
    runweight: number = 0;
    playtime: number = 0;
    playtimeMs: number = 0;
    // rs-sdk: implicit Iron Man state (new accounts start eligible; legacy saves load ineligible)
    ironman: boolean = true;
    ironmanReason: number = IronmanDisqualifyReason.NONE;
    ironmanPvpXp: number = 0; // post-multiplier tenth-XP units (10 = 1.0 XP)
    ironmanShopAdvantageGp: number = 0;
    // rs-sdk: playtime tick each base level was reached at, so hiscores rank by when the level
    // happened rather than when the player next logged out. 0 = reached before this was tracked.
    levelPlaytime: Int32Array = new Int32Array(21);
    levelPlaytimeMs: Float64Array = new Float64Array(21);
    // rs-sdk: logins after the first, and how many there had been when each base level was reached.
    // Hiscores charge for them (RELOG_PENALTY_TICKS). Counted since 2026-12-16; account_relogs has the rest.
    relogs: number = 0;
    levelRelogs: Int32Array = new Int32Array(21);
    stats: Int32Array = new Int32Array(21);
    levels: Uint8Array = new Uint8Array(21);
    vars: Int32Array;
    varsString: string[];
    invs: Map<number, Inventory> = new Map<number, Inventory>();
    nextTarget: Entity | null = null;

    publicChat: ChatModePublic = ChatModePublic.ON;
    privateChat: ChatModePrivate = ChatModePrivate.ON;
    tradeDuel: ChatModeTradeDuel = ChatModeTradeDuel.ON;

    session: string = 'headless';
    input: InputTracking;

    slot: number = -1;
    uid: number = -1;
    reconnecting: boolean = false;
    lowMemory: boolean = false;
    webClient: boolean = false;
    combatLevel: number = 3;
    skillLevel: number = 0;
    headicons: number = 0;
    baseLevels = new Uint8Array(21);
    lastStats: Int32Array = new Int32Array(21); // we track this so we know to flush stats only once a tick on changes
    lastLevels: Uint8Array = new Uint8Array(21); // we track this so we know to flush stats only once a tick on changes
    lastTelemetryBaseLevelSum: number = -1; // so telemetry snapshots only include the full skills blob when a base level changed
    lastTelemetryX: number = -1; // movers get sampled every telemetry interval, idlers only on the heartbeat
    lastTelemetryZ: number = -1;
    lastTelemetryLevel: number = -1;
    telemetryPrevX: number = -1; // last tick's position, for corner/teleport detection
    telemetryPrevZ: number = -1;
    telemetryDirX: number = 0; // sign of the last movement step; 0 = wasn't moving
    telemetryDirZ: number = 0;
    telemetryRunLen: number = 0; // tiles moved in the current straight direction
    telemetryTurnBudget: number = 0; // corner samples allowed this interval (combat wiggle guard)
    originX: number = -1;
    originZ: number = -1;
    buildArea: BuildArea = new BuildArea(this);
    animProtect: number = 0;
    invListeners: InventoryListener[] = [];
    allowDesign: boolean = false;
    afkEventReady: boolean = false;
    moveClickRequest: boolean = false;
    // Last tile the player stood on outside a delayed script. Saves taken mid-delay
    // (autosave, another player's checkpoint, shutdown) use this so a player is never
    // persisted inside an agility obstacle or other transient position.
    safeX: number = -1;
    safeZ: number = -1;
    safeLevel: number = -1;

    requestLogout: boolean = false;
    requestIdleLogout: boolean = false;
    loggingOut: boolean = false;
    askedToLeave: boolean = false; // rs-sdk: loggingOut by their own doing (a click, a lost connection, a script that broke off), not by a moderator
    preventLogoutMessage: string | null = null;
    preventLogoutUntil: number = -1;

    lastResponse: number = -1;
    lastConnected: number = -1;

    logMessage: string | null = null;

    // ---

    // script variables
    queue: LinkList<PlayerQueueRequest> = new LinkList();
    weakQueue: LinkList<PlayerQueueRequest> = new LinkList();
    engineQueue: LinkList<PlayerQueueRequest> = new LinkList();
    cameraPackets: LinkList<CameraInfo> = new LinkList();
    timers: Map<number, EntityTimer> = new Map();
    tabs: number[] = new Array(14).fill(-1);
    modalState = ModalState.NONE;
    modalMain = -1;
    lastModalMain = -1;
    modalChat = -1;
    lastModalChat = -1;
    modalSide = -1;
    lastModalSide = -1;
    modalTutorial = -1;
    overlay = -1;
    lastOverlay = -1;
    // client state only the engine knows; replayed when a fresh client takes over
    playerOps: ({ value: string; primary: number } | undefined)[] = [];
    minimapState = 0;
    refreshModal = false;
    refreshModalClose = false;
    requestModalClose = false;

    protect: boolean = false; // whether protected access is available
    activeScript: ScriptState | null = null;
    resumeButtons: number[] = [];

    lastItem: number = -1; // opheld, opheldu, opheldt, inv_button
    lastSlot: number = -1; // opheld, opheldu, opheldt, inv_button, inv_buttond
    lastUseItem: number = -1; // opheldu, opobju, oplocu, opnpcu, opplayeru
    lastUseSlot: number = -1; // opheldu, opobju, oplocu, opnpcu, opplayeru
    lastTargetSlot: number = -1; // inv_buttond
    lastCom: number = -1; // if_button

    staffModLevel: number = 0;
    visibility: Visibility = Visibility.DEFAULT;

    heroPoints: HeroPoints = new HeroPoints(16); // be sure to reset when stats are recovered/reset

    afkZones: Int32Array = new Int32Array(2);
    lastAfkZone: number = 0;

    // movement triggers
    lastMapZone: number = -1;
    lastZone: number = -1;

    muted_until: Date | null = null;
    members: boolean = true;
    messageCount: number = 0;

    socialProtect: boolean = false; // social packet spam protection
    reportAbuseProtect: boolean = false; // social packet spam protection

    lastLoginTime: bigint = 0n;

    // info updates
    appearanceInv: number = -1;
    appearanceBuf: Uint8Array | null = null;
    lastAppearance: number = 0;
    readyanim: number = -1;
    turnanim: number = -1;
    walkanim: number = -1;
    walkanim_b: number = -1;
    walkanim_l: number = -1;
    walkanim_r: number = -1;
    runanim: number = -1;
    chatMessage: Uint8Array | null = null;
    chatColour: number | null = null;
    chatEffect: number | null = null;
    chatRights: number | null = null;
    npcId: number = -1;

    constructor(username: string, username37: bigint, hash64: bigint) {
        super(
            0,
            3094,
            3106, // tutorial island
            1,
            1,
            EntityLifeCycle.FOREVER,
            BlockWalk.PLAYER,
            Environment.node.clientRoutefinder ? MoveStrategy.NAIVE : MoveStrategy.SMART,
            PlayerInfoProt.FACE_COORD,
            PlayerInfoProt.FACE_ENTITY
        );

        this.username = username;
        this.username37 = username37;
        this.hash64 = hash64;
        this.displayName = toDisplayName(username);
        this.vars = new Int32Array(VarPlayerType.count);
        this.varsString = new Array(VarPlayerType.count);
        this.lastStats.fill(-1);
        this.lastLevels.fill(-1);
        this.input = new InputTracking(this);

        for (let i = 0; i < this.vars.length; i++) {
            const varp = VarPlayerType.get(i);
            if (varp.type === ScriptVarType.STRING) {
                // todo: "null"? another value?
                continue;
            } else {
                this.vars[i] = varp.type === ScriptVarType.INT ? 0 : -1;
            }
        }
    }

    cleanup(): void {
        this.slot = -1;
        this.uid = -1;
        this.activeScript = null;
        this.resumeButtons = [];
        this.invListeners.length = 0;
        this.resumeButtons.length = 0;
        this.queue.clear();
        this.weakQueue.clear();
        this.engineQueue.clear();
        this.cameraPackets.clear();
        this.timers.clear();
        this.heroPoints.clear();
        this.buildArea.clear(false);
        this.appearanceInv = -1;
        this.lastAppearance = 0;
        this.appearanceBuf = null;
        this.isActive = false;
        this.input.flush();
    }

    resetEntity(respawn: boolean) {
        if (respawn) {
            this.unfocus();
        }
        super.resetPathingEntity();
        this.repathed = false;
        this.protect = false;
        this.chatColour = null;
        this.chatEffect = null;
        this.chatRights = null;
        this.chatMessage = null;
        this.logMessage = null;
        this.socialProtect = false;
        this.reportAbuseProtect = false;
    }

    // ----

    onLogin() {
        // confirmed order:
        // - rebuild_normal
        // - chat_filter_settings
        // - varp_reset
        // - varps
        // - invs
        // - interfaces
        // - stats
        // - runweight
        // - runenergy
        // - reset anims
        // - social

        this.buildArea.rebuildNormal();
        this.write(new ChatFilterSettings(this.publicChat, this.privateChat, this.tradeDuel));

        // todo: exact order
        if (Environment.friend.enabled) {
            this.write(new FriendlistLoaded(1));
        } else {
            this.write(new FriendlistLoaded(2));
            this.write(new UpdateIgnoreList([]));
        }

        this.write(new IfClose());
        this.write(new UpdatePid(this.slot, this.members));
        this.write(new ResetClientVarCache());
        for (let varp = 0; varp < this.vars.length; varp++) {
            const type = VarPlayerType.get(varp);
            const value = this.vars[varp];
            if (type.transmit) {
                this.writeVarp(varp, value);
            }
        }
        this.write(new ResetAnims());

        const loginTrigger = ScriptProvider.getByTriggerSpecific(ServerTriggerType.LOGIN, -1, -1);
        if (loginTrigger) {
            this.executeScript(ScriptRunner.init(loginTrigger, this), true);
        }

        this.lastStepX = this.x - 1;
        this.lastStepZ = this.z;
        this.isActive = true;
    }

    onReconnect() {
        // - varp_reset
        // - varps
        // - rebuild_normal
        // - invs
        // - stats
        // - runweight
        // - runenergy
        // - reset_anims
        // - socials
        this.write(new ResetClientVarCache());
        for (let varp = 0; varp < this.vars.length; varp++) {
            const type = VarPlayerType.get(varp);
            const value = this.vars[varp];
            if (type.transmit) {
                this.writeVarp(varp, value);
            }
        }
        // reload entity info (overkill? does the client have some logic around this?)
        this.buildArea.clear(true);
        // rebuild scene later this tick (note: rebuild won't run on the client if you're in the same zone!)
        this.buildArea.rebuildNormal(true);
        // in case of pending update
        if (World.isPendingShutdown) {
            const ticksBeforeShutdown = World.shutdownTicksRemaining;
            this.write(new UpdateRebootTimer(ticksBeforeShutdown));
        }
        this.closeModal();
        // tabs could have been updated while reconnecting, make sure we sync them now
        for (let i = 0; i < this.tabs.length; i++) {
            this.write(new IfSetTab(this.tabs[i], i));
        }
        this.refreshInvs();
        for (let i = 0; i < this.stats.length; i++) {
            this.write(new UpdateStat(i, this.stats[i], this.levels[i]));
        }
        this.write(new UpdateRunEnergy(this.runenergy));
        this.write(new ResetAnims());
        this.masks |= this.entitymask; // resync face_entity
        this.masks |= PlayerInfoProt.APPEARANCE; // resync appearance (todo: is it possible to do this for the local observer only?)
        this.moveSpeed = MoveSpeed.INSTANT;
        this.tele = true;
        this.jump = true;
    }

    // A fresh client (a new login, not a reconnect) attached to a player that is
    // already in the world. Unlike a reconnecting client it has no state at all,
    // but [login,_] must not run again: it rebases timers, teleports out of
    // minigames and queues scripts. So send what onLogin() sends, then the
    // reconnect resync, then the client-only remainder of [login,_].
    onTakeover() {
        this.write(new ChatFilterSettings(this.publicChat, this.privateChat, this.tradeDuel));
        if (Environment.friend.enabled) {
            this.write(new FriendlistLoaded(1));
        } else {
            this.write(new FriendlistLoaded(2));
            this.write(new UpdateIgnoreList([]));
        }
        this.write(new UpdatePid(this.slot, this.members));

        this.onReconnect();

        for (let op = 0; op < this.playerOps.length; op++) {
            const entry = this.playerOps[op];
            if (entry) {
                this.write(new SetPlayerOp(op, entry.value, entry.primary));
            }
        }
        this.write(new MinimapToggle(this.minimapState));
        if (World.gameMap.isMulti(CoordGrid.packCoord(this.level, (this.x >> 3) << 3, (this.z >> 3) << 3))) {
            this.write(new SetMultiway(true));
        }
        this.lastOverlay = -1; // encodeOut() resends it if one is open

        const sync = ScriptProvider.getByName('[proc,login_client_sync]');
        if (sync) {
            // arg: whether the player has a combat options tab (tab 0)
            ScriptRunner.execute(ScriptRunner.init(sync, this, null, [this.tabs[0] !== -1 ? 1 : 0]));
        }
    }

    triggerMapzone(x: number, z: number) {
        // todo: getByTrigger needs more bits to lookup by coord
        const trigger = ScriptProvider.getByName(`[mapzone,0_${x >> 6}_${z >> 6}]`);
        if (trigger) {
            this.enqueueScript(trigger, PlayerQueueType.ENGINE);
        }
    }

    triggerMapzoneExit(x: number, z: number) {
        const trigger = ScriptProvider.getByName(`[mapzoneexit,0_${x >> 6}_${z >> 6}]`);
        if (trigger) {
            this.enqueueScript(trigger, PlayerQueueType.ENGINE);
        }
    }

    triggerZone(level: number, x: number, z: number) {
        const mx = x >> 6;
        const mz = z >> 6;
        const lx = ((x & 0x3f) >> 3) << 3;
        const lz = ((z & 0x3f) >> 3) << 3;
        const trigger = ScriptProvider.getByName(`[zone,${level}_${mx}_${mz}_${lx}_${lz}]`);
        if (trigger) {
            this.enqueueScript(trigger, PlayerQueueType.ENGINE);
        }
    }

    triggerZoneExit(level: number, x: number, z: number) {
        const mx = x >> 6;
        const mz = z >> 6;
        const lx = ((x & 0x3f) >> 3) << 3;
        const lz = ((z & 0x3f) >> 3) << 3;
        const trigger = ScriptProvider.getByName(`[zoneexit,${level}_${mx}_${mz}_${lx}_${lz}]`);
        if (trigger) {
            this.enqueueScript(trigger, PlayerQueueType.ENGINE);
        }
    }

    calculateRunWeight() {
        this.runweight = 0;

        const invs = this.invs.values();
        for (let i = 0; i < this.invs.size; i++) {
            const inv = invs.next().value;
            if (!inv) {
                continue;
            }

            const invType = InvType.get(inv.type);
            if (!invType || !invType.runweight) {
                continue;
            }

            for (let slot = 0; slot < inv.capacity; slot++) {
                const item = inv.get(slot);
                if (!item) {
                    continue;
                }

                const type = ObjType.get(item.id);
                if (!type || type.stackable) {
                    continue;
                }

                this.runweight += type.weight * item.count;
            }
        }
    }

    addSessionLog(event_type: LoggerEventType, message: string, ...args: string[]): void {
        World.addSessionLog(event_type, this.session, CoordGrid.packCoord(this.level, this.x, this.z), message, ...args);
    }

    addWealthEvent(event: WealthEventParams) {
        World.addWealthEvent({
            coord: CoordGrid.packCoord(this.level, this.x, this.z),
            session_uuid: this.session,
            ...event
        });
    }

    processEngineQueue() {
        for (const request of this.engineQueue.all()) {
            const delay = request.delay--;
            if (this.canAccess() && delay <= 0) {
                const script = ScriptRunner.init(request.script, this, null, request.args);
                this.executeScript(script, true);

                request.unlink();
            }
        }
    }

    // ----

    updateMovement(): boolean {
        // players cannot walk if they have a modal open *and* something in their queue, confirmed as far back as 2005
        if (this.moveClickRequest && this.busy() && (this.queue.head() != null || this.engineQueue.head() != null)) {
            return false;
        }

        // Never advance movement while an armed walktrigger (freeze, stun, no-move duel)
        // has not been evaluated.
        if (this.walktrigger !== -1 && this.hasWaypoints()) {
            this.processWalktrigger();
            if (this.walktrigger !== -1 && (this.protect || this.delayed)) {
                return false;
            }
        }

        if (this.moveSpeed !== MoveSpeed.INSTANT) {
            this.moveSpeed = this.defaultMoveSpeed();
            if (this.runanim === -1) {
                this.moveSpeed = MoveSpeed.WALK;
            } else if (this.tempRun) {
                this.moveSpeed = MoveSpeed.RUN;
            }
        }

        if (!super.processMovement()) {
            // todo: this is running every idle tick
            this.tempRun = 0;
        }

        if (this.stepsTaken > 0) {
            this.lastMovement = World.currentTick + 1;
        }

        return this.stepsTaken > 0;
    }

    updateEnergy() {
        if (Environment.NODE_INFINITE_RUN) {
            this.runenergy = 10000;
            return;
        }
        if (this.delayed) {
            return;
        }
        if (this.stepsTaken < 2) {
            const recovered = ((this.baseLevels[PlayerStat.AGILITY] / 6) | 0) + 8;
            this.runenergy = Math.min(this.runenergy + recovered, 10000);
        } else {
            const weightKg = this.runweight / 1000;
            const clampWeight = Math.min(Math.max(weightKg, 0), 64);
            const loss = (67 + (67 * clampWeight) / 64) | 0;
            this.runenergy = Math.max(this.runenergy - loss, 0);
        }

        if (this.runenergy === 0) {
            this.run = 0;
            // todo: better way to sync engine varp
            this.setVar(VarPlayerType.RUN, this.run);
        }
        if (this.runenergy < 100) {
            this.tempRun = 0;
        }
    }

    blockWalkFlag(): CollisionFlag {
        return CollisionFlag.BLOCK_NPC_AND_PLAYERS;
    }

    defaultMoveSpeed(): MoveSpeed {
        return this.run ? MoveSpeed.RUN : MoveSpeed.WALK;
    }

    // ----

    closeTutorial() {
        if (this.modalTutorial !== -1) {
            const closeTrigger = ScriptProvider.getByTrigger(ServerTriggerType.IF_CLOSE, this.modalTutorial);
            if (closeTrigger) {
                this.executeScript(ScriptRunner.init(closeTrigger, this), false);
            }

            this.modalTutorial = -1;
            this.write(new TutOpen(-1));
        }
    }

    clearComListeners(root: number) {
        if (root == -1) {
            return;
        }

        for (let i = 0; i < this.invListeners.length; i++) {
            const { com } = this.invListeners[i];
            if (Component.get(com).rootLayer === root) {
                this.invStopListenOnCom(com);
            }
        }
    }

    closeModal(clearWeakQueue: boolean = true) {
        if (clearWeakQueue) {
            this.weakQueue.clear();
        }
        if (!this.delayed) {
            this.protect = false;
        }

        // close any input dialogue suspended scripts.
        if (this.activeScript?.execution === ScriptState.COUNTDIALOG || this.activeScript?.execution === ScriptState.PAUSEBUTTON) {
            this.activeScript = null;
            this.resumeButtons = [];
        }

        if (this.modalState === ModalState.NONE) {
            return;
        }

        this.modalState = ModalState.NONE;

        // close any main viewport interface
        if (this.modalMain !== -1) {
            const closeTrigger = ScriptProvider.getByTrigger(ServerTriggerType.IF_CLOSE, this.modalMain);
            if (closeTrigger) {
                this.executeScript(ScriptRunner.init(closeTrigger, this), false);
            }

            this.clearComListeners(this.modalMain);
            this.modalMain = -1;
        }

        // close any chatbox interface
        if (this.modalChat !== -1) {
            const closeTrigger = ScriptProvider.getByTrigger(ServerTriggerType.IF_CLOSE, this.modalChat);
            if (closeTrigger) {
                this.executeScript(ScriptRunner.init(closeTrigger, this), false);
            }

            this.clearComListeners(this.modalChat);
            this.modalChat = -1;
        }

        // close any sidebar tabs interface
        if (this.modalSide !== -1) {
            const closeTrigger = ScriptProvider.getByTrigger(ServerTriggerType.IF_CLOSE, this.modalSide);
            if (closeTrigger) {
                this.executeScript(ScriptRunner.init(closeTrigger, this), false);
            }

            this.clearComListeners(this.modalSide);
            this.modalSide = -1;
        }

        this.refreshModalClose = true;
    }

    containsModalInterface() {
        // main or chat is open
        return (this.modalState & (ModalState.MAIN | ModalState.CHAT)) !== ModalState.NONE;
    }

    busy() {
        return this.delayed || this.containsModalInterface();
    }

    canAccess() {
        if (World.shutdown) {
            // once the world has gone past shutting down, no protection rules apply
            return true;
        } else {
            return !this.protect && !this.busy();
        }
    }

    /**
     *
     * @param script
     * @param {QueueType} type
     * @param delay
     * @param args
     */
    enqueueScript(script: ScriptFile, type: QueueType = PlayerQueueType.NORMAL, delay = 0, args: ScriptArgument[] = []) {
        const request = new PlayerQueueRequest(type, script, args, delay);
        if (type === PlayerQueueType.ENGINE) {
            request.delay = 0;
            this.engineQueue.addTail(request);
        } else if (type === PlayerQueueType.WEAK) {
            this.weakQueue.addTail(request);
        } else {
            this.queue.addTail(request);
        }
    }

    unlinkQueuedScript(scriptId: number, type: QueueType = PlayerQueueType.NORMAL) {
        if (type === PlayerQueueType.ENGINE) {
            for (const request of this.engineQueue.all()) {
                if (request.script.id === scriptId) {
                    request.unlink();
                }
            }
        } else {
            for (const request of this.queue.all()) {
                if (request.script.id === scriptId) {
                    request.unlink();
                }
            }
            for (const request of this.weakQueue.all()) {
                if (request.script.id === scriptId) {
                    request.unlink();
                }
            }
        }
    }

    processQueues() {
        // the presence of a strong script closes modals before queue runs
        for (const request of this.queue.all()) {
            if (request.type === PlayerQueueType.STRONG) {
                this.requestModalClose = true;
                break;
            }
        }
        if (this.requestModalClose) {
            this.requestModalClose = false;
            this.closeModal();
        }

        this.processQueue();
        this.processWeakQueue();
    }

    /**
     * Struck down, with [queue,player_death] still to run: often a tick later, after the packets of that tick.
     * Goes by the queued death and not by hitpoints alone, so nobody can be left unable to act.
     */
    isDying(): boolean {
        if (this.levels[PlayerStat.HITPOINTS] > 0) {
            return false;
        }
        for (const request of this.queue.all()) {
            if (request.script.name === '[queue,player_death]') {
                return true;
            }
        }
        return false;
    }

    processQueue() {
        // there is a quirk with their LinkList impl that results in a queue speedup bug:
        // in .head() the next link is cached. on the next iteration, next() will use this cached value, even if it's null
        // regardless of whether the end of the list has been reached (i.e. the previous iteration added to the end of the list)
        // - thank you De0 for the explanation
        // essentially, if a script is before the end of the list, it can be processed this tick and result in inconsistent queue timing (authentic)
        for (const request of this.queue.all()) {
            if (this.loggingOut && request.type === PlayerQueueType.LONG && request.args[0] === 0) {
                // ^accelerate
                request.delay = 0;
            }

            const delay = request.delay--;
            if (this.canAccess() && delay <= 0) {
                request.unlink();

                if (request.type === PlayerQueueType.LONG) {
                    request.args.shift();
                }
                const script = ScriptRunner.init(request.script, this, null, request.args);
                this.executeScript(script, true);
            }
        }
    }

    processWeakQueue() {
        for (const request of this.weakQueue.all()) {
            const delay = request.delay--;
            if (this.canAccess() && delay <= 0) {
                request.unlink();

                const script = ScriptRunner.init(request.script, this, null, request.args);
                this.executeScript(script, true);
            }
        }
    }

    setTimer(type: PlayerTimerType, script: ScriptFile, args: ScriptArgument[] = [], interval: number) {
        const timerId = script.id;
        const timer = {
            type,
            script,
            args,
            interval,
            clock: World.currentTick
        };

        this.timers.set(timerId, timer);
    }

    clearTimer(timerId: number) {
        this.timers.delete(timerId);
    }

    processTimers(type: PlayerTimerType) {
        for (const timer of this.timers.values()) {
            if (type !== timer.type) {
                continue;
            }

            // only execute if it's time and able
            // soft timers can execute while busy, normal cannot
            if (World.currentTick >= timer.clock + timer.interval && (timer.type === PlayerTimerType.SOFT || this.canAccess())) {
                // set clock back to interval
                timer.clock = World.currentTick;

                const script = ScriptRunner.init(timer.script, this, null, timer.args);
                this.executeScript(script, timer.type === PlayerTimerType.NORMAL);
            }
        }
    }

    // clear current interaction and walk queue
    stopAction() {
        this.clearPendingAction();
        this.unsetMapFlag();
    }

    // clear current interaction but leave walk queue intact
    clearPendingAction() {
        this.clearInteraction();
        this.closeModal();
    }

    hasInteraction() {
        if (!this.target) {
            return false;
        }
        // The follow interaction doesn't do anything
        if (this.targetOp === ServerTriggerType.APPLAYER3 || this.targetOp === ServerTriggerType.OPPLAYER3) {
            return false;
        }
        return true;
    }

    getOpTrigger() {
        if (!this.target) {
            return null;
        }

        let typeId = -1;
        let categoryId = -1;

        // prio trigger details by target<type<com
        if (this.target instanceof Npc || this.target instanceof Loc || this.target instanceof Obj) {
            let type: NpcType | LocType | ObjType | null = null;

            if (this.target instanceof Npc) {
                type = NpcType.get(this.target.type);
            } else if (this.target instanceof Loc) {
                type = LocType.get(this.target.type);
            } else if (this.target instanceof Obj) {
                type = ObjType.get(this.target.type);
            }

            if (!type) {
                return null;
            }

            typeId = type.id;
            categoryId = type.category;
        }
        if (this.targetSubject.com !== -1) {
            typeId = this.targetSubject.com;
        }

        return ScriptProvider.getByTrigger(this.targetOp + 7, typeId, categoryId) ?? null;
    }

    getApTrigger() {
        if (!this.target) {
            return null;
        }

        let typeId = -1;
        let categoryId = -1;

        // prio trigger details by target<type<com
        if (this.target instanceof Npc || this.target instanceof Loc || this.target instanceof Obj) {
            let type: NpcType | LocType | ObjType | null = null;

            if (this.target instanceof Npc) {
                type = NpcType.get(this.target.type);
            } else if (this.target instanceof Loc) {
                type = LocType.get(this.target.type);
            } else if (this.target instanceof Obj) {
                type = ObjType.get(this.target.type);
            }

            if (!type) {
                return null;
            }

            typeId = type.id;
            categoryId = type.category;
        }
        if (this.targetSubject.com !== -1) {
            typeId = this.targetSubject.com;
        }

        return ScriptProvider.getByTrigger(this.targetOp, typeId, categoryId) ?? null;
    }

    pathToPathingTarget(): void {
        if (!(this.target instanceof PathingEntity)) {
            return;
        }

        if (this.isLastWaypoint() && (this.targetOp === ServerTriggerType.APPLAYER3 || this.targetOp === ServerTriggerType.OPPLAYER3)) {
            this.queueWaypoint(this.target.followX, this.target.followZ);
            return;
        }

        if (!this.canAccess()) {
            return;
        }

        // Different mechanics for naive and smart paths
        if (this.moveStrategy === MoveStrategy.NAIVE) {
            // This logic is redundant with some stuff in pathToTarget and findNaivePath,
            // But for maintainability it's nice to split it out... It's pretty hard to match correct mechanics
            const underTarget = CoordGrid.intersects(this.x, this.z, this.width, this.length, this.target.x, this.target.z, this.target.width, this.target.length);
            if (underTarget) {
                this.randomWalk();
                return;
            }

            if (this.isLastWaypoint()) {
                this.naivePathToTarget();
            }
        } else if (this.isLastWaypoint()) {
            this.pathToTarget();
        }
    }

    naivePathToTarget() {
        if (!this.target) {
            return;
        }
        let angle = 0;
        if (this.target instanceof Loc) {
            angle = this.target.angle;
        }

        const { x, z } = CoordGrid.unpackCoord(this.waypoints[0]);

        // If no waypoint, or waypoint is further than 1 tile from target, set new dest
        if (this.waypointIndex === -1 || Math.abs(this.target.x - x) > 1 || Math.abs(this.target.z - z) > 1) {
            const waypoints = findNaivePath(this.level, this.x, this.z, this.target.x, this.target.z, this.width, this.length, this.target.width, this.target.length, angle, CollisionType.NORMAL);
            this.queueWaypoints(waypoints);
        }
    }

    // https://youtu.be/_NmFftkMm0I?si=xSgb8GCydgUXUayR&t=79
    // to allow p_walk (sets player destination tile) during walktriggers
    // we process walktriggers from regular movement in client input,
    // and for each interaction.
    processWalktrigger() {
        if (this.walktrigger !== -1 && !this.protect && !this.delayed) {
            const trigger = ScriptProvider.get(this.walktrigger);
            this.walktrigger = -1;
            if (trigger) {
                const script = ScriptRunner.init(trigger, this);
                this.runScript(script, true);
            }
        }
    }

    defaultOp() {
        const opTrigger = this.getOpTrigger();
        const apTrigger = this.getApTrigger();

        if (!Environment.node.production && !opTrigger && !apTrigger) {
            let debugname = '_';
            if (this.target instanceof Npc) {
                const type = NpcType.get(this.target.type);
                debugname = type.debugname ?? this.target.type.toString();
            } else if (this.target instanceof Loc) {
                const type = LocType.get(this.target.type);
                debugname = type.debugname ?? this.target.type.toString();
            } else if (this.target instanceof Obj) {
                debugname = ObjType.get(this.target.type)?.debugname ?? this.target.type.toString();
            } else if ((this.targetSubject.com !== -1 && this.targetOp === ServerTriggerType.APNPCT) || this.targetOp === ServerTriggerType.APPLAYERT || this.targetOp === ServerTriggerType.APLOCT || this.targetOp === ServerTriggerType.APOBJT) {
                debugname = Component.get(this.targetSubject.com)?.comName ?? this.targetSubject.toString();
            } else if (this.targetSubject.type !== -1) {
                debugname = ObjType.get(this.targetSubject.type)?.debugname ?? this.targetSubject.toString();
            }

            this.messageGame(`No trigger for [${ServerTriggerType[this.targetOp + 7].toLowerCase()},${debugname}]`);
        }

        this.messageGame('Nothing interesting happens.');
        this.clearWaypoints();
    }

    inOperableDistance(target: Entity): boolean {
        if (target.level !== this.level) {
            return false;
        }
        if (target instanceof PathingEntity) {
            return reachedEntity(this.level, this.x, this.z, target.x, target.z, target.width, target.length, this.width);
        } else if (target instanceof Loc) {
            const forceapproach = LocType.get(target.type).forceapproach;
            return reachedLoc(this.level, this.x, this.z, target.x, target.z, target.width, target.length, this.width, target.angle, target.shape, forceapproach);
        }
        // instanceof Obj
        return reachedEntity(this.level, this.x, this.z, target.x, target.z, target.width, target.length, this.width) || reachedObj(this.level, this.x, this.z, target.x, target.z, target.width, target.length, this.width);
    }

    tryInteract(allowOpScenery: boolean): boolean {
        if (!this.target || !this.hasInteraction() || !this.canAccess()) {
            return false;
        }

        const opTrigger = this.getOpTrigger();
        const apTrigger = this.getApTrigger();

        if (
            (this.targetOp === ServerTriggerType.APPLAYERU || this.targetOp === ServerTriggerType.APNPCU || this.targetOp === ServerTriggerType.APLOCU || this.targetOp === ServerTriggerType.APOBJU) &&
            !this.getInventory(InvType.INV)?.hasAt(this.lastUseSlot, this.lastUseItem)
        ) {
            this.clearInteraction();
            return false;
        }

        // Run the opTrigger if it exists and Player is within range
        // allowOpScenery controls if Locs and Objs can be op'd
        if (opTrigger && (this.target instanceof PathingEntity || allowOpScenery) && this.inOperableDistance(this.target)) {
            const target = this.target;

            this.target = null;
            this.clearWaypoints();

            this.executeScript(ScriptRunner.init(opTrigger, this, target), true);

            // If p_opnpc was called, remember it for later
            // For now, keep the current target
            this.nextTarget = this.target;
            this.target = target;
            return true;
        }

        // Run the apTrigger if it exists and Player is within range
        else if (apTrigger && this.inApproachDistance(this.apRange, this.target)) {
            // Reset apRangeCalled
            this.apRangeCalled = false;

            // Store initial values
            const wayPoints = this.waypoints;
            const waypointIndex = this.waypointIndex;
            const target = this.target;

            this.target = null;
            this.clearWaypoints();

            this.executeScript(ScriptRunner.init(apTrigger, this, target), true);

            // If p_opnpc was called, remember it for later
            // For now, keep the current target
            this.nextTarget = this.target;
            this.target = target;

            // If p_opnpc was called, make sure destination is not set
            if (this.nextTarget) {
                this.clearWaypoints();
            }
            // if aprange was called then we did not interact.
            else if (this.apRangeCalled) {
                this.waypoints = wayPoints;
                this.waypointIndex = waypointIndex;
                this.target = target;
                return false;
            }
            return true;
        }

        // Run the default apTrigger. This is the ap analog to the "NIH" default op
        else if (this.inApproachDistance(this.apRange, this.target)) {
            this.apRange = -1;
            return false;
        }

        // Run the default opTrigger if within range
        else if (this.target && (this.target instanceof PathingEntity || allowOpScenery) && this.inOperableDistance(this.target)) {
            this.defaultOp();
            return true;
        }
        return false;
    }

    validateTarget(): boolean {
        // Validate that the target is on the same floor
        if (this.target?.level !== this.level) {
            return false;
        }

        // This is effectively checking if the Npc or Loc did a changetype
        if ((this.target instanceof Npc || this.target instanceof Loc) && this.targetSubject.type !== this.target.type) {
            return false;
        }

        return this.target.isValid(this.hash64);
    }

    processInteraction() {
        this.followX = this.lastStepX;
        this.followZ = this.lastStepZ;
        this.nextTarget = null;

        // rs-sdk: nobody can target a player who is leaving (isValid), so they go for nobody either. Leaving takes a while
        // when many do it at once: whoever logs out with a crowd of their own could strike all that time.
        if (this.loggingOut && this.target instanceof PathingEntity) {
            this.clearInteraction();
        }

        const followOp = this.targetOp === ServerTriggerType.APPLAYER3 || this.targetOp === ServerTriggerType.OPPLAYER3;

        let interacted = false;

        // If there is a target and p_access is available, try to interact before movement
        if (this.target && this.canAccess()) {
            // Clear the interaction if target validation does not pass
            if (!this.validateTarget()) {
                this.clearInteraction();
                this.unsetMapFlag();
                return;
            }

            if (Environment.node.clientRoutefinder && !followOp) {
                this.processWalktrigger();
            }

            interacted = this.tryInteract(false);
        }

        // This block won't run if the initial interaction attempt was successful
        if (!interacted) {
            // Recalc path
            this.pathToPathingTarget();

            // Process walktrigger if there is waypoints
            if (this.hasWaypoints() && this.canAccess()) {
                this.processWalktrigger();
            }

            // If a stun clears the Player's waypoints, clear the interaction
            if (!this.hasWaypoints() && followOp) {
                this.clearInteraction();
            }

            this.updateMovement();
            // If there's a target and p_access is available, try to interact after moving
            if (this.target && this.canAccess() && !followOp) {
                interacted = this.tryInteract(this.stepsTaken === 0);

                // If Player did not interact, has no path, and did not move this cycle, terminate the interaction
                if (!interacted && !this.apRangeCalled && !this.hasWaypoints() && this.stepsTaken === 0) {
                    this.messageGame("I can't reach that!");
                    this.clearInteraction();
                }
            }
        }

        // If a script called p_op*, then nextTarget is prepped for next cycle
        if (this.nextTarget) {
            this.target = this.nextTarget;
        }

        // Otherwise, the interaction ran
        else if (interacted && !this.apRangeCalled) {
            this.clearInteraction();
        }

        // Remove mapflag if there are no waypoints
        if (!this.hasWaypoints() && this.stepsTaken > 0) {
            this.unsetMapFlag();
        }
    }

    processInputTracking(): void {
        this.input.onCycle();
    }

    // ----

    getAppearanceInSlot(slot: number) {
        let part = -1;
        if (slot === 8) {
            part = this.body[0];
        } else if (slot === 11) {
            part = this.body[1];
        } else if (slot === 4) {
            part = this.body[2];
        } else if (slot === 6) {
            part = this.body[3];
        } else if (slot === 9) {
            part = this.body[4];
        } else if (slot === 7) {
            part = this.body[5];
        } else if (slot === 10) {
            part = this.body[6];
        }

        if (part === -1) {
            return 0;
        } else {
            return 0x100 + part;
        }
    }

    getCombatLevel() {
        const base = 0.25 * (this.baseLevels[PlayerStat.DEFENCE] + this.baseLevels[PlayerStat.HITPOINTS] + Math.floor(this.baseLevels[PlayerStat.PRAYER] / 2));
        const melee = 0.325 * (this.baseLevels[PlayerStat.ATTACK] + this.baseLevels[PlayerStat.STRENGTH]);
        const range = 0.325 * (Math.floor(this.baseLevels[PlayerStat.RANGED] / 2) + this.baseLevels[PlayerStat.RANGED]);
        const magic = 0.325 * (Math.floor(this.baseLevels[PlayerStat.MAGIC] / 2) + this.baseLevels[PlayerStat.MAGIC]);
        return Math.floor(base + Math.max(melee, range, magic));
    }

    generateAppearance(): Uint8Array {
        const stream = Packet.alloc(0);

        stream.p1(this.gender);
        stream.p1(this.headicons);

        // todo: transmog support - write first "slot" with -1, followed by npc ID

        const skippedSlots = [];

        let worn = this.getInventory(this.appearanceInv);
        if (!worn) {
            worn = new Inventory(InvType.WORN, 0);
        }

        for (let i = 0; i < worn.capacity; i++) {
            const equip = worn.get(i);
            if (!equip) {
                continue;
            }

            const config = ObjType.get(equip.id);

            if (config.wearpos2 !== -1) {
                if (skippedSlots.indexOf(config.wearpos2) === -1) {
                    skippedSlots.push(config.wearpos2);
                }
            }

            if (config.wearpos3 !== -1) {
                if (skippedSlots.indexOf(config.wearpos3) === -1) {
                    skippedSlots.push(config.wearpos3);
                }
            }
        }

        for (let slot = 0; slot < 12; slot++) {
            if (this.npcId != -1) {
                stream.p2(-1);
                stream.p2(this.npcId);
                break;
            }

            if (skippedSlots.indexOf(slot) !== -1) {
                stream.p1(0);
                continue;
            }

            const equip = worn.get(slot);
            if (!equip) {
                const appearanceValue = this.getAppearanceInSlot(slot);
                if (appearanceValue < 1) {
                    stream.p1(0);
                } else {
                    stream.p2(appearanceValue);
                }
            } else {
                stream.p2(0x200 + equip.id);
            }
        }

        for (let i = 0; i < this.colors.length; i++) {
            stream.p1(this.colors[i]);
        }

        stream.p2(this.readyanim);
        stream.p2(this.turnanim);
        stream.p2(this.walkanim);
        stream.p2(this.walkanim_b);
        stream.p2(this.walkanim_l);
        stream.p2(this.walkanim_r);
        stream.p2(this.runanim);

        stream.p8(this.username37);
        stream.p1(this.combatLevel);
        stream.p2(this.skillLevel);

        const appearance: Uint8Array = new Uint8Array(stream.pos);
        stream.pos = 0;
        stream.gdata(appearance, 0, appearance.length);
        stream.release();

        this.lastAppearance = World.currentTick;
        this.appearanceBuf = appearance;
        return appearance;
    }

    // ----

    refreshInvs() {
        for (let i: number = 0; i < this.invListeners.length; i++) {
            const listener = this.invListeners[i];
            if (!listener) {
                continue;
            }
            listener.firstSeen = true;
        }
    }

    getInventoryFromListener(listener: InventoryListener | undefined) {
        if (!listener) {
            return null;
        } else if (listener.source === -1) {
            return World.getInventory(listener.type);
        } else {
            const player = World.getPlayerByUid(listener.source);
            if (!player) {
                return null;
            }

            return player.getInventory(listener.type);
        }
    }

    getInventory(inv: number): Inventory | null {
        if (inv === -1) {
            return null;
        }

        const invType = InvType.get(inv);
        let container = null;

        if (!invType) {
            return null;
        }

        if (invType.scope === InvType.SCOPE_SHARED) {
            container = World.getInventory(inv);
        } else {
            container = this.invs.get(inv);

            if (!container) {
                container = Inventory.fromType(inv);
                this.invs.set(inv, container);
            }
        }

        return container;
    }

    invListenOnCom(inv: number, com: number, source: number) {
        if (inv === -1) {
            return;
        }

        const sameTypeCom = this.invListeners.findIndex(l => l.type === inv && l.com === com);
        if (sameTypeCom !== -1) {
            return;
        }

        const sameCom = this.invListeners.findIndex(l => l.com === com);
        if (sameCom !== -1) {
            this.invListeners.splice(sameCom, 1);
        }

        const invType = InvType.get(inv);
        if (invType.scope === InvType.SCOPE_SHARED) {
            source = -1;
        }

        this.invListeners.push({ type: inv, com, source, firstSeen: true });
    }

    invStopListenOnCom(com: number) {
        const index = this.invListeners.findIndex(l => l.com === com);
        if (index === -1) {
            return;
        }

        this.invListeners.splice(index, 1);
        this.write(new UpdateInvStopTransmit(com));
    }

    invGetSlot(inv: number, slot: number) {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invGetSlot: Invalid inventory type: ' + inv);
        }

        if (!container.validSlot(slot)) {
            throw new Error('invGetSlot: Invalid slot: ' + slot);
        }

        return container.get(slot);
    }

    invClear(inv: number) {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invClear: Invalid inventory type: ' + inv);
        }

        container.removeAll();
    }

    invAdd(inv: number, obj: number, count: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invAdd: Invalid inventory type: ' + inv);
        }

        return container.add(obj, count, -1);
    }

    invSet(inv: number, obj: number, count: number, slot: number) {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invSet: Invalid inventory type: ' + inv);
        }

        if (!container.validSlot(slot)) {
            throw new Error('invSet: Invalid slot: ' + slot);
        }

        container.set(slot, { id: obj, count });
    }

    invDel(inv: number, obj: number, count: number, beginSlot: number = -1): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invDel: Invalid inventory type: ' + inv);
        }

        // has to start at -1
        if (beginSlot < -1 || beginSlot >= this.invSize(inv)) {
            throw new Error('invDel: Invalid beginSlot: ' + beginSlot);
        }

        return container.remove(obj, count, beginSlot);
    }

    invDelSlot(inv: number, slot: number) {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invDelSlot: Invalid inventory type: ' + inv);
        }

        if (!container.validSlot(slot)) {
            throw new Error('invDelSlot: Invalid slot: ' + slot);
        }

        container.delete(slot);
    }

    invSize(inv: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invSize: Invalid inventory type: ' + inv);
        }

        return container.capacity;
    }

    invTotal(inv: number, obj: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invTotal: Invalid inventory type: ' + inv);
        }

        return container.getItemCount(obj);
    }

    invFreeSpace(inv: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invFreeSpace: Invalid inventory type: ' + inv);
        }

        return container.freeSlotCount;
    }

    invItemSpace(inv: number, obj: number, count: number, size: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invItemSpace: Invalid inventory type: ' + inv);
        }

        const objType = ObjType.get(obj);

        // oc_uncert
        let uncert = obj;
        if (objType.certtemplate >= 0 && objType.certlink >= 0) {
            uncert = objType.certlink;
        }
        if (objType.stackable || uncert != obj || container.stackType == Inventory.ALWAYS_STACK) {
            const stockObj = InvType.get(inv).stockobj?.includes(obj) === true;
            if (this.invTotal(inv, obj) == 0 && this.invFreeSpace(inv) == 0 && !stockObj) {
                return count;
            }
            return Math.max(0, count - (Inventory.STACK_LIMIT - this.invTotal(inv, obj)));
        }
        return Math.max(0, count - (this.invFreeSpace(inv) - (this.invSize(inv) - size)));
    }

    invMoveToSlot(fromInv: number, toInv: number, fromSlot: number, toSlot: number) {
        const from = this.getInventory(fromInv);
        if (!from) {
            throw new Error('invMoveToSlot: Invalid inventory type: ' + fromInv);
        }

        if (!from.validSlot(fromSlot)) {
            throw new Error('invMoveToSlot: Invalid from slot: ' + fromSlot);
        }

        const to = this.getInventory(toInv);
        if (!to) {
            throw new Error('invMoveToSlot: Invalid inventory type: ' + toInv);
        }

        if (!to.validSlot(toSlot)) {
            throw new Error('invMoveToSlot: Invalid to slot: ' + toSlot);
        }

        const fromObj = this.invGetSlot(fromInv, fromSlot);
        const toObj = this.invGetSlot(toInv, toSlot);

        if (fromObj) {
            this.invSet(toInv, fromObj.id, fromObj.count, toSlot);
        } else {
            this.invDelSlot(toInv, toSlot);
        }
        if (toObj) {
            this.invSet(fromInv, toObj.id, toObj.count, fromSlot);
        } else {
            this.invDelSlot(fromInv, fromSlot);
        }
    }

    invMoveFromSlot(fromInv: number, toInv: number, fromSlot: number) {
        const from = this.getInventory(fromInv);
        if (!from) {
            throw new Error('invMoveFromSlot: Invalid inventory type: ' + fromInv);
        }

        const to = this.getInventory(toInv);
        if (!to) {
            throw new Error('invMoveFromSlot: Invalid inventory type: ' + toInv);
        }

        if (!from.validSlot(fromSlot)) {
            throw new Error('invMoveFromSlot: Invalid from slot: ' + fromSlot);
        }

        const fromObj = this.invGetSlot(fromInv, fromSlot);
        if (!fromObj) {
            throw new Error(`invMoveFromSlot: Invalid from obj was null. This means the obj does not exist at this slot: ${fromSlot}`);
        }

        this.invDelSlot(fromInv, fromSlot);

        return {
            overflow: fromObj.count - this.invAdd(toInv, fromObj.id, fromObj.count),
            fromObj: fromObj.id
        };
    }

    invTotalCat(inv: number, category: number): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invTotalCat: Invalid inventory type: ' + inv);
        }

        return container.itemsFiltered.filter(obj => ObjType.get(obj.id).category == category).reduce((count, obj) => count + obj.count, 0);
    }

    private _invTotalParam(inv: number, param: number, stack: boolean): number {
        const container = this.getInventory(inv);
        if (!container) {
            throw new Error('invTotalParam: Invalid inventory type: ' + inv);
        }

        const paramType: ParamType = ParamType.get(param);

        let total: number = 0;
        for (let slot: number = 0; slot < container.capacity; slot++) {
            const item = container.items[slot];
            if (!item || item.id < 0 || item.id >= ObjType.count) {
                continue;
            }

            const obj: ObjType = ObjType.get(item.id);
            const value: number = ParamHelper.getIntParam(paramType.id, obj, paramType.defaultInt);

            if (stack) {
                total += item.count * value;
            } else {
                total += value;
            }
        }

        return total;
    }

    invTotalParam(inv: number, param: number): number {
        return this._invTotalParam(inv, param, false);
    }

    invTotalParamStack(inv: number, param: number): number {
        return this._invTotalParam(inv, param, true);
    }

    // ----

    getVar(id: number) {
        const varp = VarPlayerType.get(id);
        if (!varp) {
            return 0;
        }

        return varp.type === ScriptVarType.STRING ? this.varsString[varp.id] : this.vars[varp.id];
    }

    setVar(id: number, value: number | string) {
        const varp = VarPlayerType.get(id);
        if (!varp) {
            return;
        }

        if (varp.type === ScriptVarType.STRING && typeof value === 'string') {
            this.varsString[varp.id] = value;
        } else if (typeof value === 'number') {
            this.vars[varp.id] = value;

            if (varp.transmit) {
                this.writeVarp(id, value);
            }
        }
    }

    /** The form of changing scenery that this player sees, or null when there is nothing for them to see. */
    visibleLoc(type: LocType): LocType | null {
        if (type.multiloc.length === 0) {
            return type;
        }
        const id = this.multiForm(type.multiloc, type.multivarbit, type.multivarp);
        return id === -1 ? null : LocType.get(id);
    }

    /** The same for a changing npc. */
    visibleNpc(type: NpcType): NpcType | null {
        if (type.multinpc.length === 0) {
            return type;
        }
        const id = this.multiForm(type.multinpc, type.multivarbit, type.multivarp);
        return id === -1 ? null : NpcType.get(id);
    }

    // multiVarId in the client
    private multiForm(forms: number[], varbit: number, varp: number): number {
        const value = varbit !== -1 ? this.getVarBit(varbit) : varp !== -1 ? (this.getVar(varp) as number) : -1;
        return forms[value] ?? -1;
    }

    getVarBit(id: number) {
        const varbit = VarBitType.get(id);
        if (!varbit) {
            return 0;
        }

        const { basevar, startbit, endbit } = varbit;
        const mask = Packet.bitmask[endbit - startbit + 1];

        return (this.vars[basevar] >> startbit) & mask;
    }

    setVarBit(id: number, value: number) {
        const varbit = VarBitType.get(id);
        if (!varbit) {
            return 0;
        }

        const { basevar, startbit, endbit } = varbit;
        let mask = Packet.bitmask[endbit - startbit + 1];

        if (value < 0 || value > mask) {
            value = 0;
        }

        mask <<= startbit;
        this.setVar(basevar, (mask & (value << startbit)) | (this.vars[basevar] & ~mask));
    }

    private writeVarp(id: number, value: number): void {
        if (value >= -128 && value <= 127) {
            this.write(new VarpSmall(id, value));
        } else {
            this.write(new VarpLarge(id, value));
        }
    }

    advancePlaytime(tickMs: number): void {
        this.playtime++;
        this.playtimeMs += tickMs;
    }

    disqualifyIronman(reason: IronmanDisqualifyReason): void {
        if (!this.ironman || reason === IronmanDisqualifyReason.NONE) {
            return;
        }
        this.ironman = false;
        this.ironmanReason = reason;
    }

    addIronmanPvpXp(postMultiXpTenths: number): void {
        if (postMultiXpTenths <= 0) {
            return;
        }
        this.ironmanPvpXp = Math.min(IRONMAN_COUNTER_MAX, this.ironmanPvpXp + Math.floor(postMultiXpTenths));
        if (this.ironman && this.ironmanPvpXp > IRONMAN_PVP_XP_LIMIT_TENTHS) {
            this.disqualifyIronman(IronmanDisqualifyReason.PVP_XP);
        }
    }

    /** Bought one unit from a shop. `normalPrice` is its price at default stock, or -1 if the shop doesn't stock it. */
    ironmanShopBuy(paid: number, normalPrice: number): void {
        if (normalPrice < 0) {
            this.disqualifyIronman(IronmanDisqualifyReason.SHOP_UNSTOCKED);
        } else if (paid <= normalPrice * IRONMAN_SHOP_OVERSTOCK_PRICE) {
            this.addIronmanShopAdvantage(normalPrice - paid);
        }
    }

    /** Sold one unit to a shop. `normalPrice` is its sell price at default stock (or 0-stock for unstocked items). */
    ironmanShopSell(received: number, normalPrice: number): void {
        if (normalPrice >= 0 && received > normalPrice && received >= normalPrice * IRONMAN_SHOP_UNDERSTOCK_SELL_PRICE) {
            this.addIronmanShopAdvantage(received - normalPrice);
        }
    }

    addIronmanShopAdvantage(gp: number): void {
        if (gp <= 0) {
            return;
        }
        this.ironmanShopAdvantageGp = Math.min(IRONMAN_COUNTER_MAX, this.ironmanShopAdvantageGp + Math.floor(gp));
        if (this.ironman && this.ironmanShopAdvantageGp > IRONMAN_SHOP_ADVANTAGE_LIMIT_GP) {
            this.disqualifyIronman(IronmanDisqualifyReason.SHOP_PRICE_MANIPULATION);
        }
    }

    addXp(stat: number, xp: number, allowMulti: boolean = true) {
        // require xp is >= 0. there is no reason for a requested addXp to be negative.
        if (xp < 0) {
            throw new Error(`Invalid xp parameter for addXp call: Stat was: ${stat}, Exp was: ${xp}`);
        }

        // if the xp arg is 0, then we do not have to change anything or send an unnecessary stat packet.
        if (xp == 0) {
            return;
        }

        const rate = stat === PlayerStat.SLAYER ? Environment.node.slayerXpRate : Environment.node.xpRate;
        const multi = allowMulti ? rate : 1;
        this.stats[stat] += xp * multi;

        // cap to 200m, this is represented as "2 billion" because we use 32-bit signed integers and divide by 10 to give us a decimal point
        if (this.stats[stat] > 2_000_000_000) {
            this.stats[stat] = 2_000_000_000;
        }

        const before = this.baseLevels[stat];
        if (this.levels[stat] === this.baseLevels[stat]) {
            // only update if no buff/debuff is active
            this.levels[stat] = getLevelByExp(this.stats[stat]);
        }
        this.baseLevels[stat] = getLevelByExp(this.stats[stat]);

        if (this.baseLevels[stat] > before) {
            this.levelPlaytime[stat] = this.playtime;
            this.levelPlaytimeMs[stat] = this.playtimeMs;
            this.levelRelogs[stat] = this.relogs;

            if (this.levels[stat] < before) {
                // replenish stat
                this.levels[stat] += this.baseLevels[stat] - before;
            }

            this.changeStat(stat);

            // fun logging for players :)
            this.addSessionLog(LoggerEventType.ADVENTURE, 'Levelled up ' + PlayerStatNameMap.get(stat)?.toLowerCase() + ' from ' + before + ' to ' + this.baseLevels[stat]);

            let total = 0;
            let freeTotal = 0;
            for (let stat = 0; stat < this.baseLevels.length; stat++) {
                if (!PlayerStatEnabled[stat]) {
                    continue;
                }

                total += this.baseLevels[stat];

                if (PlayerStatFree[stat]) {
                    freeTotal += this.baseLevels[stat];
                }
            }

            const milestone = 250; // Level milestones = multiple of this number (should be >= 100)
            const prevMilestone = ((total - (this.baseLevels[stat] - before)) / milestone) | 0;
            const currMilestone = (total / milestone) | 0;
            if (currMilestone > prevMilestone) {
                this.addSessionLog(LoggerEventType.ADVENTURE, `Reached total level ${currMilestone * milestone}`);
            }
            if (total === 1980) {
                this.addSessionLog(LoggerEventType.ADVENTURE, 'Reached total level 1980 - you beat p2p!');
            }
            if (freeTotal === 1485) {
                this.addSessionLog(LoggerEventType.ADVENTURE, 'Reached total level 1485 - you beat f2p!');
            }

            const script = ScriptProvider.getByTriggerSpecific(ServerTriggerType.ADVANCESTAT, stat, -1);
            if (script) {
                this.enqueueScript(script, PlayerQueueType.ENGINE);
            }
        }

        if (this.combatLevel != this.getCombatLevel()) {
            this.combatLevel = this.getCombatLevel();
            this.buildAppearance(this.appearanceInv);
        }
    }

    changeStat(stat: number) {
        const script = ScriptProvider.getByTrigger(ServerTriggerType.CHANGESTAT, stat, -1);
        if (script) {
            this.enqueueScript(script, PlayerQueueType.ENGINE);
        }
    }

    setLevel(stat: number, level: number) {
        level = Math.min(99, Math.max(1, level));

        this.baseLevels[stat] = level;
        this.levels[stat] = level;
        this.stats[stat] = getExpByLevel(level);

        if (this.combatLevel != this.getCombatLevel()) {
            this.combatLevel = this.getCombatLevel();
            this.buildAppearance(this.appearanceInv);
        }
    }

    buildAppearance(inv: number): void {
        this.appearanceInv = inv;
        this.masks |= PlayerInfoProt.APPEARANCE;
    }

    playAnimation(anim: number, delay: number) {
        if (anim >= SeqType.count || this.animProtect) {
            return;
        }

        if (anim == -1 || this.animId == -1 || SeqType.get(anim).priority >= SeqType.get(this.animId).priority) {
            this.animId = anim;
            this.animDelay = delay;
            this.masks |= PlayerInfoProt.ANIM;
        }
    }

    spotanim(spotanim: number, height: number, delay: number) {
        this.spotanimId = spotanim;
        this.spotanimHeight = height;
        this.spotanimTime = delay;
        this.masks |= PlayerInfoProt.SPOT_ANIM;
    }

    applyDamage(damage: number, type: number) {
        const current = this.levels[PlayerStat.HITPOINTS];
        if (current - damage <= 0) {
            this.levels[PlayerStat.HITPOINTS] = 0;
            damage = current;
        } else {
            this.levels[PlayerStat.HITPOINTS] = current - damage;
        }

        if (this.hitmarkSlot % 2 === 1) {
            this.hitmark2Damage = damage;
            this.hitmark2Type = type;
            this.masks |= PlayerInfoProt.DAMAGE2;
        } else {
            this.hitmarkDamage = damage;
            this.hitmarkType = type;
            this.masks |= PlayerInfoProt.DAMAGE;
        }
        this.hitmarkSlot++;
    }

    setVisibility(visibility: Visibility) {
        if (visibility === Visibility.SOFT) {
            this.messageGame(`vis: ${visibility} (not implemented - you are still on vis: ${this.visibility})`);
            return;
        }
        // This doesn't actually cancel interactions, source: https://youtu.be/ARS7eO3_Z8U?si=OkYfjW0sVhkQmQ8y&t=293
        this.visibility = visibility;
        if (visibility === Visibility.DEFAULT) {
            this.blockWalk = BlockWalk.PLAYER;
            changePlayerOccCollision(this.width, this.x, this.z, this.level, true);
        } else {
            this.blockWalk = BlockWalk.NONE;
            changeNpcCollision(this.width, this.x, this.z, this.level, false);
            changePlayerOccCollision(this.width, this.x, this.z, this.level, false);
        }
        this.messageGame(`vis: ${visibility}`);
    }

    say(message: string) {
        this.sayMessage = message;
        this.masks |= PlayerInfoProt.SAY;
    }

    faceSquare(x: number, z: number) {
        this.focus(CoordGrid.fine(x, 1), CoordGrid.fine(z, 1), true);
    }

    playSong(id: number) {
        this.write(new MidiSong(id));
    }

    playJingle(id: number): void {
        this.write(new MidiJingle(id, Midi.getLength(id)));
    }

    openMainModal(com: number) {
        if ((this.modalState & ModalState.CHAT) !== ModalState.NONE) {
            // close chat modal if we're opening a new main modal
            this.write(new IfClose());
            this.modalState &= ~ModalState.CHAT;
            this.modalChat = -1;
        }

        if ((this.modalState & ModalState.SIDE) !== ModalState.NONE) {
            // close side modal if we're opening a new main modal
            this.write(new IfClose());
            this.modalState &= ~ModalState.SIDE;
            this.modalSide = -1;
        }

        this.modalState |= ModalState.MAIN;
        this.modalMain = com;
        this.refreshModal = true;

        // clear old suspended scripts
        if (this.activeScript?.execution === ScriptState.COUNTDIALOG || this.activeScript?.execution === ScriptState.PAUSEBUTTON) {
            this.activeScript = null;
            this.resumeButtons = [];
        }
    }

    openMainOverlay(com: number) {
        if (this.overlay === com) {
            return;
        }

        if (com === -1) {
            this.clearComListeners(this.overlay);
        }

        this.overlay = com;
    }

    openChatModal(com: number) {
        if ((this.modalState & ModalState.MAIN) !== ModalState.NONE) {
            this.write(new IfClose());
            this.modalState &= ~ModalState.MAIN;
            this.modalMain = -1;
        }

        if ((this.modalState & ModalState.SIDE) !== ModalState.NONE) {
            this.write(new IfClose());
            this.modalState &= ~ModalState.SIDE;
            this.modalSide = -1;
        }

        this.modalState |= ModalState.CHAT;
        this.modalChat = com;
        this.refreshModal = true;

        // clear old suspended scripts
        if (this.activeScript?.execution === ScriptState.COUNTDIALOG || this.activeScript?.execution === ScriptState.PAUSEBUTTON) {
            this.activeScript = null;
            this.resumeButtons = [];
        }
    }

    openSideModal(com: number) {
        if ((this.modalState & ModalState.MAIN) !== ModalState.NONE) {
            this.write(new IfClose());
            this.modalState &= ~ModalState.MAIN;
            this.modalMain = -1;
        }

        if ((this.modalState & ModalState.CHAT) !== ModalState.NONE) {
            this.write(new IfClose());
            this.modalState &= ~ModalState.CHAT;
            this.modalChat = -1;
        }

        this.modalState |= ModalState.SIDE;
        this.modalSide = com;
        this.refreshModal = true;

        // clear old suspended scripts
        if (this.activeScript?.execution === ScriptState.COUNTDIALOG || this.activeScript?.execution === ScriptState.PAUSEBUTTON) {
            this.activeScript = null;
            this.resumeButtons = [];
        }
    }

    openTutorial(com: number) {
        this.write(new TutOpen(com));
        this.modalState |= ModalState.TUT;
        this.modalTutorial = com;
    }

    openMainSideModal(top: number, side: number) {
        if ((this.modalState & ModalState.CHAT) !== ModalState.NONE) {
            this.write(new IfClose());
            this.modalState &= ~ModalState.CHAT;
            this.modalChat = -1;
        }

        this.modalState |= ModalState.MAIN;
        this.modalMain = top;
        this.modalState |= ModalState.SIDE;
        this.modalSide = side;
        this.refreshModal = true;

        // clear old suspended scripts
        if (this.activeScript?.execution === ScriptState.COUNTDIALOG || this.activeScript?.execution === ScriptState.PAUSEBUTTON) {
            this.activeScript = null;
            this.resumeButtons = [];
        }
    }

    exactMove(startX: number, startZ: number, endX: number, endZ: number, startCycle: number, endCycle: number, direction: number) {
        this.teleport(endX, endZ, this.level);
        this.exactStartX = startX;
        this.exactStartZ = startZ;
        this.exactEndX = endX;
        this.exactEndZ = endZ;
        this.exactMoveStart = startCycle;
        this.exactMoveEnd = endCycle;
        this.exactMoveFacing = direction;
        this.masks |= PlayerInfoProt.EXACT_MOVE;
    }

    setTab(com: number, tab: number) {
        this.tabs[tab] = com;
        this.write(new IfSetTab(com, tab));
    }

    isComponentVisible(com: Component) {
        if (this.modalMain === com.rootLayer || this.modalChat === com.rootLayer || this.modalSide === com.rootLayer || this.modalTutorial === com.rootLayer) {
            return true;
        }
        if ((this.modalState & ModalState.SIDE) !== ModalState.NONE) {
            return false;
        }
        return this.tabs.indexOf(com.rootLayer) !== -1;
    }

    updateAfkZones(): void {
        this.lastAfkZone = Math.min(1000, this.lastAfkZone + 1);
        if (this.withinAfkZone()) {
            return;
        }
        const coord: number = CoordGrid.packCoord(0, this.x - 10, this.z - 10); // level doesn't matter.
        if (this.moveSpeed === MoveSpeed.INSTANT && this.jump) {
            this.afkZones[1] = coord;
        } else {
            this.afkZones[1] = this.afkZones[0];
        }
        this.afkZones[0] = coord;
        this.lastAfkZone = 0;
    }

    zonesAfk(): boolean {
        return this.lastAfkZone === 1000;
    }

    private withinAfkZone(): boolean {
        const size: number = 21;
        for (let index: number = 0; index < this.afkZones.length; index++) {
            const coord: CoordGrid = CoordGrid.unpackCoord(this.afkZones[index]);
            if (CoordGrid.intersects(this.x, this.z, this.width, this.length, coord.x, coord.z, size, size)) {
                return true;
            }
        }
        return false;
    }

    // copied from client
    isInWilderness(): boolean {
        if (this.x >= 2944 && this.x < 3392 && this.z >= 3520 && this.z < 6400) {
            return true;
        } else if (this.x >= 2944 && this.x < 3392 && this.z >= 9920 && this.z < 12800) {
            return true;
        } else {
            return false;
        }
    }

    // ----

    runScript(script: ScriptState, protect: boolean = false, force: boolean = false) {
        if (!force && protect && (this.protect || this.delayed)) {
            // can't get protected access, bye-bye
            // printDebug('No protected access:', script.script.name, protect, this.protect);
            return -1;
        }

        if (protect) {
            script.pointerAdd(ScriptPointer.ProtectedActivePlayer);
            this.protect = true;
        }

        const state = ScriptRunner.execute(script);

        if (protect) {
            this.protect = false;
        }

        if (script.pointerGet(ScriptPointer.ProtectedActivePlayer) && script._activePlayer) {
            script.pointerRemove(ScriptPointer.ProtectedActivePlayer);
            script._activePlayer.protect = false;
        }

        if (script.pointerGet(ScriptPointer.ProtectedActivePlayer2) && script._activePlayer2) {
            script.pointerRemove(ScriptPointer.ProtectedActivePlayer2);
            script._activePlayer2.protect = false;
        }

        return state;
    }

    executeScript(script: ScriptState, protect: boolean = false, force: boolean = false) {
        // printDebug('Executing', script.script.name);

        // clear weakqueue here instead of later so weakqueues added by resumed script
        // arent dropped in closeModal
        if (script === this.activeScript && (this.modalState & ModalState.MAIN) === ModalState.NONE) {
            this.weakQueue.clear();
        }
        const state = this.runScript(script, protect, force);
        if (state === -1) {
            // printDebug('Script did not run', script.script.name, protect, this.protect);
            return;
        }

        if (state !== ScriptState.FINISHED && state !== ScriptState.ABORTED) {
            if (state === ScriptState.WORLD_SUSPENDED) {
                World.enqueueScript(script, script.popInt());
            } else if (state === ScriptState.NPC_SUSPENDED) {
                script.activeNpc.activeScript = script;
            } else {
                script.activePlayer.activeScript = script;
                script.activePlayer.protect = protect; // preserve protected access when delayed
            }
        } else if (script === this.activeScript) {
            this.activeScript = null;
            this.resumeButtons = [];

            if ((this.modalState & ModalState.MAIN) === ModalState.NONE) {
                // close chat dialogues automatically and leave main modals alone
                this.closeModal(false);
            }
        }
    }

    wrappedMessageGame(mes: string) {
        const font = FontType.get(1);
        const lines = font.split(mes, 456);
        for (const line of lines) {
            this.messageGame(line);
        }
    }

    write(message: ServerGameMessage) {
        if (!isClientConnected(this)) {
            return;
        }

        this.writeInner(message);
    }

    unsetMapFlag() {
        this.clearWaypoints();
        this.write(new UnsetMapFlag());
    }

    hintNpc(nid: number) {
        this.write(new HintArrow(1, nid, 0, 0, 0, 0));
    }

    hintTile(offset: number, x: number, z: number, height: number) {
        this.write(new HintArrow(offset, 0, 0, x, z, height));
    }

    hintPlayer(playerSlot: number) {
        this.write(new HintArrow(10, 0, playerSlot, 0, 0, 0));
    }

    stopHint() {
        this.write(new HintArrow(-1, 0, 0, 0, 0, 0));
    }

    lastLoginInfo() {
        const lastDate: bigint = this.lastLoginTime === 0n ? BigInt(Date.now()) : this.lastLoginTime;
        const nextDate: bigint = BigInt(Date.now());

        const lastIp = 2130706433; // 127.0.0.1
        const daysSinceLogin: number = (Number(nextDate - lastDate) / (1000 * 60 * 60 * 24)) | 0;
        const daysSinceRecoveriesChanged = 201; // hide :)
        const warnMembersInNonMembers: boolean = !Environment.node.members && this.members;

        this.write(new LastLoginInfo(lastIp, daysSinceLogin, daysSinceRecoveriesChanged, this.messageCount, warnMembersInNonMembers));
        this.lastLoginTime = nextDate;
    }

    logout(): void {
        // to be overridden
    }

    terminate(): void {
        // to be overridden
    }

    messageGame(msg: string) {
        this.write(new MessageGame(msg));
    }

    isValid(_hash64?: bigint): boolean {
        if (this.loggingOut) {
            return false;
        }

        if (this.visibility !== Visibility.DEFAULT) {
            return false;
        }

        return super.isValid();
    }
}
