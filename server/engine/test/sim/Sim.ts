// Plays the game without a network: the real world loop, the real map and the compiled scripts (bun run build first),
// driven by virtual players who click through the same packet handlers a client uses. A quest that takes an hour to
// play runs in seconds, so a test can go from the first line of dialogue to the reward scroll.
//
//   const sim = await Sim.boot();
//   const p = sim.player({ at: [3171, 3036], all: 60, inv: ['coins*100', 'shark*5'], varbits: { deserttreasure: 3 } });
//   p.npc('Talk-to', 'fourdiamonds_indiana', 'What is this?', /^yes/i);  // walk there, click, answer menus in this order
//   p.loc('Open', 'fd_bandit_shutchest');
//   p.use('silver_bar', { npc: 'malak' });
//   console.log(p.flush().join('\n'));   // everything the client was told since the last flush, in order
//   sim.done();                          // fails if any script broke on the way, then exits
//
// Names are the ones in content/pack. For scenery and npcs that change per player, either the placed name or the one
// this player currently sees works. Every click returns the lines it produced:
//   "Archaeologist: Hello there."     a page of dialogue        "* You open the chest."   a line in the chat box
//   "? Yes. | No.  -> Yes."           a menu and the answer      "[main questscroll] ..." a screen that opened
//   "(sound x)" "(jingle x)" "(music x)" "(hint npc x)" "(camera)"
import './env.js';

import { readFileSync } from 'node:fs';

import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import LocType from '../../src/cache/config/LocType.js';
import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import VarBitType from '../../src/cache/config/VarBitType.js';
import VarPlayerType from '../../src/cache/config/VarPlayerType.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import { EntityLifeCycle } from '../../src/engine/entity/EntityLifeCycle.js';
import Loc from '../../src/engine/entity/Loc.js';
import { NetworkPlayer } from '../../src/engine/entity/NetworkPlayer.js';
import Npc from '../../src/engine/entity/Npc.js';
import { NpcStat } from '../../src/engine/entity/NpcStat.js';
import Obj from '../../src/engine/entity/Obj.js';
import { getExpByLevel } from '../../src/engine/entity/Player.js';
import { PlayerLoading } from '../../src/engine/entity/PlayerLoading.js';
import { PlayerStat } from '../../src/engine/entity/PlayerStat.js';
import { findPath, findPathToEntity, findPathToLoc } from '../../src/engine/GameMap.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';
import Packet from '../../src/io/Packet.js';
import CloseModalHandler from '../../src/network/game/client/handler/CloseModalHandler.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import InvButtonHandler from '../../src/network/game/client/handler/InvButtonHandler.js';
import MoveClickHandler from '../../src/network/game/client/handler/MoveClickHandler.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpHeldTHandler from '../../src/network/game/client/handler/OpHeldTHandler.js';
import OpHeldUHandler from '../../src/network/game/client/handler/OpHeldUHandler.js';
import OpLocHandler from '../../src/network/game/client/handler/OpLocHandler.js';
import OpLocTHandler from '../../src/network/game/client/handler/OpLocTHandler.js';
import OpLocUHandler from '../../src/network/game/client/handler/OpLocUHandler.js';
import OpNpcHandler from '../../src/network/game/client/handler/OpNpcHandler.js';
import OpNpcTHandler from '../../src/network/game/client/handler/OpNpcTHandler.js';
import OpNpcUHandler from '../../src/network/game/client/handler/OpNpcUHandler.js';
import OpObjHandler from '../../src/network/game/client/handler/OpObjHandler.js';
import OpObjUHandler from '../../src/network/game/client/handler/OpObjUHandler.js';
import OpPlayerHandler from '../../src/network/game/client/handler/OpPlayerHandler.js';
import OpPlayerTHandler from '../../src/network/game/client/handler/OpPlayerTHandler.js';
import OpPlayerUHandler from '../../src/network/game/client/handler/OpPlayerUHandler.js';
import ResumePauseButtonHandler from '../../src/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePCountDialogHandler from '../../src/network/game/client/handler/ResumePCountDialogHandler.js';
import CloseModal from '../../src/network/game/client/model/CloseModal.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import InvButton from '../../src/network/game/client/model/InvButton.js';
import MoveClick from '../../src/network/game/client/model/MoveClick.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpHeldT from '../../src/network/game/client/model/OpHeldT.js';
import OpHeldU from '../../src/network/game/client/model/OpHeldU.js';
import OpLoc from '../../src/network/game/client/model/OpLoc.js';
import OpLocT from '../../src/network/game/client/model/OpLocT.js';
import OpLocU from '../../src/network/game/client/model/OpLocU.js';
import OpNpc from '../../src/network/game/client/model/OpNpc.js';
import OpNpcT from '../../src/network/game/client/model/OpNpcT.js';
import OpNpcU from '../../src/network/game/client/model/OpNpcU.js';
import OpObj from '../../src/network/game/client/model/OpObj.js';
import OpObjU from '../../src/network/game/client/model/OpObjU.js';
import OpPlayer from '../../src/network/game/client/model/OpPlayer.js';
import OpPlayerT from '../../src/network/game/client/model/OpPlayerT.js';
import OpPlayerU from '../../src/network/game/client/model/OpPlayerU.js';
import ResumePauseButton from '../../src/network/game/client/model/ResumePauseButton.js';
import ResumePCountDialog from '../../src/network/game/client/model/ResumePCountDialog.js';
import CamLookAt from '../../src/network/game/server/model/CamLookAt.js';
import CamMoveTo from '../../src/network/game/server/model/CamMoveTo.js';
import CamReset from '../../src/network/game/server/model/CamReset.js';
import HintArrow from '../../src/network/game/server/model/HintArrow.js';
import IfOpenChat from '../../src/network/game/server/model/IfOpenChat.js';
import IfOpenMain from '../../src/network/game/server/model/IfOpenMain.js';
import IfOpenMainSide from '../../src/network/game/server/model/IfOpenMainSide.js';
import IfOpenOverlay from '../../src/network/game/server/model/IfOpenOverlay.js';
import IfSetText from '../../src/network/game/server/model/IfSetText.js';
import MessageGame from '../../src/network/game/server/model/MessageGame.js';
import MidiJingle from '../../src/network/game/server/model/MidiJingle.js';
import MidiSong from '../../src/network/game/server/model/MidiSong.js';
import SynthSound from '../../src/network/game/server/model/SynthSound.js';
import ServerGameMessage from '../../src/network/game/server/ServerGameMessage.js';
import ClientSocket from '../../src/server/ClientSocket.js';

export type Pick = string | RegExp | number;
type Near = { x: number; z: number } | [number, number];
// by skill id
const STATS = ['attack', 'defence', 'strength', 'hitpoints', 'ranged', 'prayer', 'magic', 'cooking', 'woodcutting', 'fletching', 'fishing', 'firemaking', 'crafting', 'smithing', 'mining', 'herblore', 'agility', 'thieving', 'slayer', 'farming', 'runecraft'] as const;
export type StatName = (typeof STATS)[number];

export interface Character {
    name?: string;
    at: [x: number, z: number, level?: number];
    all?: number; // every skill at this level; stats overrides single ones
    stats?: Partial<Record<StatName, number>>;
    inv?: string[]; // 'shark', 'shark*5' or 'coins*1000'
    worn?: string[];
    bank?: string[];
    varps?: Record<string, number>;
    varbits?: Record<string, number>;
    god?: boolean; // hitpoints, prayer and run energy refill every tick
}

const W = World as any;
const NOBODY: Set<Npc> = new Set();
const packNames = new Map<string, string[]>();
function packName(type: string, id: number): string {
    let names = packNames.get(type);
    if (!names) {
        names = [];
        for (const line of readFileSync(`../content/pack/${type}.pack`, 'utf8').split('\n')) {
            const eq = line.indexOf('=');
            if (eq > 0) names[parseInt(line)] = line.slice(eq + 1).trim();
        }
        packNames.set(type, names);
    }
    return names[id] ?? `${id}`;
}

function need(type: { getId(name: string): number }, name: string, what: string): number {
    const id = type.getId(name);
    if (id === -1) throw new Error(`there is no ${what} called ${name}`);
    return id;
}

const parseItem = (spec: string): [id: number, count: number] => {
    const [name, count] = spec.split('*');
    return [need(ObjType as any, name, 'item'), count ? parseInt(count) : 1];
};

const rootTexts = new Map<number, Component[]>();
function textsOf(root: number): Component[] {
    if (rootTexts.size === 0) {
        for (let id = 0; id < 65535; id++) {
            const com = Component.get(id);
            if (!com || (com.comType !== Component.TYPE_TEXT && com.buttonType !== Component.PAUSE_BUTTON)) continue;
            const list = rootTexts.get(com.rootLayer);
            if (list) list.push(com);
            else rootTexts.set(com.rootLayer, [com]);
        }
    }
    return rootTexts.get(root) ?? [];
}

class SimSocket extends ClientSocket {
    override remoteAddress = '127.0.0.1';
    override state = 1;
    override out = Packet.alloc(100000);
    send() {}
    close() {}
    terminate() {}
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const place = (near: Near) => (Array.isArray(near) ? { x: near[0], z: near[1] } : near);

/** The type this player sees for scenery or an npc that differs per player, or null if they see nothing. */
function seen(p: NetworkPlayer, type: any, get: (id: number) => any, multi: 'multiloc' | 'multinpc'): any {
    const list = type[multi];
    if (!list || list.length === 0) return type;
    const state = type.multivarbit !== -1 ? p.getVarBit(type.multivarbit) : type.multivarp !== -1 ? (p.getVar(type.multivarp) as number) : -1;
    const id = list[state] ?? -1;
    return id === -1 || id === 65535 ? null : get(id);
}

export class SimPlayer extends NetworkPlayer {
    declare sim: Sim;
    declare inbox: Array<() => unknown>;
    declare lines: string[];
    declare messages: string[];
    declare texts: Map<number, string>;
    declare god: boolean;
    declare quietSounds: boolean;

    // ---- what the client would have received

    override read(): boolean {
        this.lastResponse = World.currentTick; // a client says something every tick; without it the server logs the player out after 1000
        const packet = this.inbox.shift();
        if (!packet) return false;
        packet();
        this.userLimit++;
        return true;
    }

    override writeInner(message: ServerGameMessage): void {
        super.writeInner(message); // so a message that cannot be encoded fails here too
        const say = (line: string) => void this.lines.push(line);
        if (message instanceof MessageGame) {
            this.messages.push(message.msg);
            say(`* ${message.msg}`);
        } else if (message instanceof IfSetText) this.texts.set(message.component, message.text);
        else if (message instanceof IfOpenMain || message instanceof IfOpenMainSide) say(`[main ${Component.get(message instanceof IfOpenMain ? message.component : this.modalMain)?.comName?.split(':')[0]}] ${this.screen()}`);
        else if (message instanceof IfOpenOverlay) {
            say(message.component === -1 ? '[overlay closed]' : `[overlay ${Component.get(message.component)?.comName?.split(':')[0]}]`);
            if (message.component > 32767) console.error(`the client reads the number of an overlay as a signed 16-bit value: ${message.component}`);
        }
        else if (message instanceof IfOpenChat) { /* read when it is answered, once its text is complete */ }
        else if (message instanceof MidiJingle) say(`(jingle ${packName('midi', message.id)})`);
        else if (message instanceof MidiSong && !this.quietSounds) say(`(music ${packName('midi', message.id)})`);
        else if (message instanceof SynthSound && !this.quietSounds) say(`(sound ${packName('synth', message.synth)})`);
        else if (message instanceof HintArrow) say(message.type === 1 ? `(hint npc ${W.npcs.get?.(message.nid) ? NpcType.get(W.npcs.get(message.nid).type).debugname : message.nid})` : message.type === -1 ? '(hint off)' : `(hint tile ${message.x},${message.z})`);
        else if (message instanceof CamMoveTo) say('(camera moves)');
        else if (message instanceof CamLookAt) say('(camera turns)');
        else if (message instanceof CamReset) say('(camera back)');
    }

    /** All lines since the last flush. */
    flush(): string[] {
        return this.lines.splice(0);
    }

    text(com: Component): string {
        return (this.texts.get(com.id) ?? com.text ?? '').replace(/\\n|\|/g, ' ').trim();
    }

    /** The words on the open main screen. */
    screen(): string {
        return textsOf(this.modalMain).map(com => this.text(com)).filter(t => t && t !== 'Close Window').join(' / ').slice(0, 1500);
    }

    /** The name of the open main screen, e.g. 'questscroll', or null. */
    get main(): string | null {
        return this.modalMain === -1 ? null : (Component.get(this.modalMain)?.comName?.split(':')[0] ?? null);
    }

    /** The menu on offer in the chat box. */
    get options(): string[] {
        return this.resumeButtons.map(id => this.text(Component.get(id)));
    }

    private get paused(): number {
        return this.activeScript?.execution ?? -1;
    }

    private page(): string {
        const parts = textsOf(this.modalChat).filter(com => com.buttonType !== Component.PAUSE_BUTTON).map(com => this.text(com)).filter(t => t && !/^(Click here to continue|Please wait\.\.\.)$/i.test(t));
        const name = Component.get(this.modalChat)?.comName?.split(':')[0] ?? '';
        const words = (lines: string[]) => lines.join(' ').replace(/(?<=\w-) /g, ''); // a line may end in the middle of "re-enchant"
        if (/^(np?c?chat|npcchat|chat|chat_np|npcchat_np)/.test(name) && parts.length > 1) {
            // the speaker's name is one of the lines: find the component the game fills with it
            return `${parts[0]}: ${words(parts.slice(1))}`;
        }
        return `[${name}] ${words(parts)}`;
    }

    // ---- time

    /** Let the world run until this player has nothing left to do, answering dialogue on the way. */
    play(picks: Pick[] = [], max = 150): string[] {
        const from = this.lines.length;
        const todo = [...picks];
        let still = 0;
        for (let i = 0; i < max && still < 3; i++) {
            if (this.paused === ScriptState.PAUSEBUTTON && this.resumeButtons.length > 0) {
                const options = this.options;
                if (todo.length === 0) {
                    this.lines.push(`? ${options.join(' | ')}`);
                    break;
                }
                const pick = todo.shift()!;
                const index = options.findIndex(o => (typeof pick === 'number' ? false : typeof pick === 'string' ? o === pick || o.toLowerCase().startsWith(pick.toLowerCase()) : pick.test(o)));
                if (index === -1) throw new Error(`no option matches ${pick}; the menu is: ${options.join(' | ')}\n${this.lines.slice(-12).join('\n')}`);
                this.lines.push(`? ${options.join(' | ')}  -> ${options[index]}`);
                const com = this.resumeButtons[index];
                this.inbox.push(() => new IfButtonHandler().handle(new IfButton(com), this));
            } else if (this.paused === ScriptState.PAUSEBUTTON && this.modalChat !== -1) {
                this.lines.push(this.page());
                this.inbox.push(() => new ResumePauseButtonHandler().handle(new ResumePauseButton(), this));
            } else if (this.paused === ScriptState.COUNTDIALOG) {
                if (typeof todo[0] !== 'number') {
                    this.lines.push('? (enter a number)');
                    break;
                }
                const n = todo.shift() as number;
                this.lines.push(`? (enter a number)  -> ${n}`);
                this.inbox.push(() => new ResumePCountDialogHandler().handle(new ResumePCountDialog(n), this));
            } else if (this.paused === ScriptState.PAUSEBUTTON) {
                break; // a main screen is waiting for a button: see button()
            }
            this.sim.tick();
            const busy = this.activeScript !== null || this.delayed || this.target !== null || this.hasWaypoints() || this.modalChat !== -1 || [...this.queue.all()].some(q => q.delay < 10) || [...this.engineQueue.all()].length > 0; // not what is only due minutes from now
            still = busy ? 0 : still + 1;
        }
        if (todo.length > 0) throw new Error(`the conversation ended before ${todo.join(', ')} was asked\n${this.lines.slice(-12).join('\n')}`);
        return this.lines.slice(from);
    }

    /** Go on with the open dialogue. */
    answer(...picks: Pick[]): string[] {
        return this.play(picks);
    }

    wait(ticks: number): string[] {
        const from = this.lines.length;
        this.sim.tick(ticks);
        return this.lines.slice(from);
    }

    waitFor(what: () => unknown, max = 200): boolean {
        for (let i = 0; i < max; i++) {
            if (what()) return true;
            this.sim.tick();
        }
        return !!what();
    }

    // ---- moving

    /** Put the player somewhere, without walking (tests only). */
    goto(x: number, z: number, level = 0): this {
        this.closeModal();
        this.clearPendingAction();
        this.clearWaypoints();
        this.teleJump(x, z, level);
        this.sim.tick(2);
        return this;
    }

    private send(handle: () => unknown): void {
        if (this.modalMain !== -1) this.inbox.push(() => new CloseModalHandler().handle(new CloseModal(), this));
        this.inbox.push(handle);
    }

    private path(waypoints: Uint32Array, opClick: boolean): void {
        if (waypoints.length === 0) return;
        const path = [...waypoints].map(c => CoordGrid.unpackCoord(c)).map(({ x, z }) => ({ x, z }));
        this.inbox.push(() => new MoveClickHandler().handle(new MoveClick(path, 1, opClick), this));
    }

    /** Walk, opening nothing on the way. Returns whether the player got there. */
    walk(x: number, z: number, within = 0): boolean {
        if (this.modalMain !== -1) this.inbox.push(() => new CloseModalHandler().handle(new CloseModal(), this));
        for (let leg = 0; leg < 12 && distance(this, { x, z }) > within; leg++) {
            const before = `${this.x},${this.z}`;
            const far = distance(this, { x, z });
            const step = far > 50 ? { x: this.x + Math.round(((x - this.x) * 50) / far), z: this.z + Math.round(((z - this.z) * 50) / far) } : { x, z };
            this.path(findPath(this.level, this.x, this.z, step.x, step.z), false);
            this.sim.tick(1);
            for (let i = 0; i < 120 && this.hasWaypoints() && distance(this, { x, z }) > within; i++) this.sim.tick();
            if (before === `${this.x},${this.z}`) break;
        }
        return distance(this, { x, z }) <= within;
    }

    // ---- clicking

    private option(list: (string | null)[] | null, op: string | number, what: string): number {
        if (typeof op === 'number') return op;
        const index = (list ?? []).findIndex(o => o?.toLowerCase() === op.toLowerCase());
        if (index === -1) throw new Error(`${what} has no option "${op}", it has ${(list ?? []).filter(Boolean).join(', ') || 'none'}`);
        return index + 1;
    }

    findNpc(name: string, near: Near = this, max = 64): Npc {
        const npc = this.sim.npcs(name, near, max, this).find(n => n.level === this.level);
        if (!npc) throw new Error(`no ${name} within ${max} tiles of ${place(near).x},${place(near).z},${this.level}`);
        return npc;
    }

    findLoc(name: string, near: Near = this, max = 52): Loc {
        const loc = this.sim.locs(name, near, this.level, max, this)[0];
        if (!loc) throw new Error(`no ${name} within ${max} tiles of ${place(near).x},${place(near).z},${this.level}`);
        return loc;
    }

    findObj(name: string, near: Near = this, max = 40): Obj {
        const id = need(ObjType as any, name, 'item');
        const at = place(near);
        let best: Obj | null = null;
        for (const zone of this.sim.zones(at, this.level, max)) for (const obj of zone.getAllObjsSafe()) if (obj.type === id && (!best || distance(obj, at) < distance(best, at)) && World.getObj(obj.x, obj.z, this.level, id, this.hash64)) best = obj;
        if (!best) throw new Error(`no ${name} on the ground within ${max} tiles`);
        return best;
    }

    /** Click an npc: npc('Talk-to', 'hans', 'first answer', /second answer/). */
    npc(op: string | number, who: string | Npc, ...picks: Pick[]): string[] {
        const from = this.lines.length;
        if (typeof op === 'number' || op === 'Attack') this.clickNpc(op, who);
        else this.untilThere(() => this.clickNpc(op, who));
        this.play(picks);
        return this.lines.slice(from);
    }

    /** Clicks, and once more when nothing came of it because the npc strolled off meanwhile: the server gives up without a word then, and whoever plays clicks again. */
    private untilThere(click: () => Npc): void {
        for (let i = 0; i < 5; i++) {
            const from = this.lines.length;
            const npc = click();
            const something = () => this.lines.length > from || this.modalChat !== -1 || this.modalMain !== -1 || this.delayed || this.activeScript !== null;
            this.waitFor(() => something() || (this.target === null && !this.hasWaypoints()), 60);
            if (something() || this.target !== null || !npc.isActive || this.inOperableDistance(npc)) return;
        }
    }

    /** Click an npc and return at once, e.g. to attack it. */
    clickNpc(op: string | number, who: string | Npc): Npc {
        const npc = typeof who === 'string' ? this.findNpc(who) : who;
        this.reach(npc);
        const type = seen(this, NpcType.get(npc.type), id => NpcType.get(id), 'multinpc');
        if (!type) throw new Error(`${NpcType.get(npc.type).debugname} is not there for this player`);
        const n = this.option(type.op, op, type.debugname);
        this.walkTo(npc);
        this.send(() => new OpNpcHandler().handle(new OpNpc(n, npc.nid), this));
        this.sim.tick();
        return npc;
    }

    private walkTo(target: Npc | NetworkPlayer): void {
        this.path(findPathToEntity(this.level, this.x, this.z, target.x, target.z, this.width, target.width, target.length), true);
    }

    /** Clients only know npcs and players within 15 tiles, so walk up first. */
    private reach(target: { x: number; z: number }): void {
        if (distance(this, target) > 12) this.walk(target.x, target.z, 8);
        this.sim.tick();
    }

    loc(op: string | number, what: string | Loc, ...picks: Pick[]): string[] {
        const from = this.lines.length;
        this.clickLoc(op, what);
        this.play(picks);
        return this.lines.slice(from);
    }

    clickLoc(op: string | number, what: string | Loc): Loc {
        const loc = typeof what === 'string' ? this.findLoc(what) : what;
        const type = seen(this, LocType.get(loc.type), id => LocType.get(id), 'multiloc');
        if (!type) throw new Error(`${LocType.get(loc.type).debugname} is not there for this player`);
        const n = this.option(type.op, op, type.debugname);
        this.pathToLoc(loc);
        this.send(() => new OpLocHandler().handle(new OpLoc(n, loc.x, loc.z, loc.type), this));
        this.sim.tick();
        return loc;
    }

    private pathToLoc(loc: Loc): void {
        this.path(findPathToLoc(this.level, this.x, this.z, loc.x, loc.z, this.width, loc.width, loc.length, loc.angle, loc.shape, LocType.get(loc.type).forceapproach), true);
    }

    /** Click something on the ground: ground('Take', 'bones'). */
    ground(op: string | number, name: string, near: Near = this): string[] {
        const from = this.lines.length;
        const obj = this.findObj(name, near);
        const n = op === 'Take' ? 3 : this.option(ObjType.get(obj.type).op, op, name);
        this.path(findPath(this.level, this.x, this.z, obj.x, obj.z), true);
        this.send(() => new OpObjHandler().handle(new OpObj(n, obj.x, obj.z, obj.type), this));
        this.sim.tick();
        this.play();
        return this.lines.slice(from);
    }

    private slotOf(name: string, inv = 'inv'): { id: number; slot: number } {
        const id = need(ObjType as any, name, 'item');
        const slot = this.getInventory(InvType.getId(inv))!.items.findIndex(i => i?.id === id);
        if (slot === -1) throw new Error(`the player has no ${name}, only ${this.items(inv).join(', ') || 'nothing'}`);
        return { id, slot };
    }

    /** Click something carried: held('Read', 'four_diamonds_translation_primer'). */
    held(op: string | number, name: string, ...picks: Pick[]): string[] {
        const from = this.lines.length;
        const { id, slot } = this.slotOf(name);
        const n = op === 'Drop' ? 5 : this.option(ObjType.get(id).iop, op, name);
        this.send(() => new OpHeldHandler().handle(new OpHeld(n, id, slot, Component.getId('inventory:inv')), this));
        this.sim.tick();
        this.play(picks);
        return this.lines.slice(from);
    }

    /** Use something carried on something else. */
    use(name: string, on: { loc?: string | Loc; npc?: string | Npc; item?: string; obj?: string; player?: SimPlayer }, ...picks: Pick[]): string[] {
        const from = this.lines.length;
        const { id, slot } = this.slotOf(name);
        const com = Component.getId('inventory:inv');
        if (on.loc) {
            const loc = typeof on.loc === 'string' ? this.findLoc(on.loc) : on.loc;
            this.pathToLoc(loc);
            this.send(() => new OpLocUHandler().handle(new OpLocU(loc.x, loc.z, loc.type, id, slot, com), this));
        } else if (on.npc) {
            const npc = typeof on.npc === 'string' ? this.findNpc(on.npc) : on.npc;
            this.untilThere(() => {
                this.reach(npc);
                this.walkTo(npc);
                this.send(() => new OpNpcUHandler().handle(new OpNpcU(npc.nid, id, slot, com), this));
                this.sim.tick();
                return npc;
            });
            this.play(picks);
            return this.lines.slice(from);
        } else if (on.item) {
            const other = this.slotOf(on.item);
            this.send(() => new OpHeldUHandler().handle(new OpHeldU(other.id, other.slot, com, id, slot, com), this));
        } else if (on.obj) {
            const obj = this.findObj(on.obj);
            this.path(findPath(this.level, this.x, this.z, obj.x, obj.z), true);
            this.send(() => new OpObjUHandler().handle(new OpObjU(obj.x, obj.z, obj.type, id, slot, com), this));
        } else if (on.player) {
            const other = on.player;
            if (distance(this, other) > 12) this.reach(other);
            this.walkTo(other);
            this.send(() => new OpPlayerUHandler().handle(new OpPlayerU(other.slot, id, slot, com), this));
        }
        this.sim.tick();
        this.play(picks);
        return this.lines.slice(from);
    }

    /** Cast a spell from its button, e.g. cast('magic_zaros:zs_ice1', { npc: 'guard1' }). Returns at once. */
    cast(button: string, on: { loc?: string | Loc; npc?: string | Npc; item?: string; player?: SimPlayer }): void {
        const spell = need(Component as any, button, 'button');
        if (on.npc) {
            const npc = typeof on.npc === 'string' ? this.findNpc(on.npc) : on.npc;
            this.reach(npc);
            this.walkTo(npc);
            this.send(() => new OpNpcTHandler().handle(new OpNpcT(npc.nid, spell), this));
        } else if (on.player) {
            const other = on.player;
            if (distance(this, other) > 12) this.reach(other);
            this.walkTo(other);
            this.send(() => new OpPlayerTHandler().handle(new OpPlayerT(other.slot, spell), this));
        } else if (on.loc) {
            const loc = typeof on.loc === 'string' ? this.findLoc(on.loc) : on.loc;
            this.pathToLoc(loc);
            this.send(() => new OpLocTHandler().handle(new OpLocT(loc.x, loc.z, loc.type, spell), this));
        } else if (on.item) {
            const { id, slot } = this.slotOf(on.item);
            this.send(() => new OpHeldTHandler().handle(new OpHeldT(id, slot, Component.getId('inventory:inv'), spell), this));
        }
        this.sim.tick();
    }

    /** Click another player: player('Attack', other). */
    player(op: 'Attack' | 'Follow' | 'Trade with' | number, other: SimPlayer): void {
        const n = typeof op === 'number' ? op : { Attack: 2, Follow: 3, 'Trade with': 4 }[op];
        if (distance(this, other) > 12) this.reach(other);
        this.walkTo(other);
        this.send(() => new OpPlayerHandler().handle(new OpPlayer(n, other.slot), this));
        this.sim.tick();
    }

    /** Click a button on a screen or tab: button('magic:varrock_teleport'). */
    button(name: string, ...picks: Pick[]): string[] {
        const from = this.lines.length;
        const com = need(Component as any, name, 'button');
        this.inbox.push(() => new IfButtonHandler().handle(new IfButton(com), this));
        this.sim.tick();
        this.play(picks);
        return this.lines.slice(from);
    }

    /** Click an item on a screen (shop, bank, worn equipment): slot(1, 'wornitems:wear', 3). */
    slotButton(op: number, name: string, slot: number, inv: string): string[] {
        const from = this.lines.length;
        const com = need(Component as any, name, 'button');
        const id = this.getInventory(InvType.getId(inv))?.get(slot)?.id ?? World.getInventory(InvType.getId(inv))?.get(slot)?.id ?? -1;
        this.inbox.push(() => new InvButtonHandler().handle(new InvButton(op, id, slot, com), this));
        this.sim.tick();
        this.play();
        return this.lines.slice(from);
    }

    close(): void {
        this.inbox.push(() => new CloseModalHandler().handle(new CloseModal(), this));
        this.sim.tick();
    }

    /** Wear or wield something carried. */
    wear(name: string): string[] {
        return this.held(2, name);
    }

    /** Attack until it dies. weak: true drops it to 1 hitpoint first. Returns whether it died. */
    kill(who: string | Npc, opts: { weak?: boolean; max?: number } = {}): boolean {
        const npc = this.clickNpc('Attack', who);
        const uid = npc.uid;
        for (let i = 0; i < (opts.max ?? 400); i++) {
            if (opts.weak && npc.levels[3] > 1) npc.levels[3] = 1;
            if (!npc.isActive || npc.uid !== uid || npc.levels[3] === 0) {
                this.sim.tick(5);
                return true;
            }
            if (this.levels[PlayerStat.HITPOINTS] === 0) return false;
            if (this.target === null && !this.delayed && this.modalChat === -1) this.clickNpc('Attack', npc);
            else if (this.modalChat !== -1) this.play([], 5);
            this.sim.tick();
        }
        return false;
    }

    // ---- state

    give(...items: string[]): this {
        for (const item of items) {
            const [id, count] = parseItem(item);
            this.invAdd(InvType.getId('inv'), id, count);
        }
        return this;
    }

    count(name: string, inv = 'inv'): number {
        return this.invTotal(InvType.getId(inv), need(ObjType as any, name, 'item'));
    }

    items(inv = 'inv'): string[] {
        return this.getInventory(InvType.getId(inv))!.items.filter(i => i).map(i => `${ObjType.get(i!.id).debugname}${i!.count > 1 ? `*${i!.count}` : ''}`);
    }

    varp(name: string): number {
        return this.getVar(need(VarPlayerType as any, name, 'varp')) as number;
    }

    varbit(name: string): number {
        return this.getVarBit(need(VarBitType as any, name, 'varbit'));
    }

    setVarpNamed(name: string, value: number): this {
        this.setVar(need(VarPlayerType as any, name, 'varp'), value);
        return this;
    }

    setVarbitNamed(name: string, value: number): this {
        this.setVarBit(need(VarBitType as any, name, 'varbit'), value);
        return this;
    }

    skill(name: StatName, level?: number): number {
        const stat = STATS.indexOf(name);
        if (level !== undefined) {
            this.stats[stat] = getExpByLevel(level);
            this.baseLevels[stat] = level;
            this.levels[stat] = level;
            this.combatLevel = this.getCombatLevel(); // others see it, and monsters go by it
        }
        return this.levels[stat];
    }

    xp(name: StatName): number {
        return this.stats[STATS.indexOf(name)] / 10;
    }

    where(): string {
        return `${this.x},${this.z},${this.level}`;
    }
}

export class Sim {
    readonly players: SimPlayer[] = [];
    /** Script errors and engine complaints, as they happen. */
    readonly errors: string[] = [];
    private static instance: Sim | null = null;
    private born = 0;
    private sleepers = new Set<Npc>();
    /** Most of a tick goes into 9000 npcs whom nobody is near. Set to true before the first tick that needs all of them, or run with SIM_WHOLE=1. */
    whole = !!process.env.SIM_WHOLE;

    static async boot(): Promise<Sim> {
        if (Sim.instance) return Sim.instance;
        const sim = new Sim();
        // whoever logs in first has the first turn, always: the stories count ticks, and live the order is random
        W.playerLoop.join = (p: any) => W.playerLoop.add(0n, p);
        W.playerLoop.rerollIfDue = () => false;
        // nothing here may reach a login, friend or log server
        // (the idle threads stay: stopping them while they start crashes Bun)
        for (const name of ['loginThread', 'friendThread', 'loggerThread']) {
            W[name].removeAllListeners('message');
            W[name] = { postMessage() {}, on() {}, terminate() {} };
        }
        const log = console.log;
        const error = console.error;
        console.error = (...args: unknown[]) => {
            const line = args.join(' ').replace(/\x1b\[\d+m/g, ''); // eslint-disable-line no-control-regex
            if (/thread exited|thread error/.test(line)) return;
            sim.errors.push(line.replace(/^.*?ERROR\s*/, ''));
            if (process.env.SIM_VERBOSE) error(...args);
        };
        if (!process.env.SIM_VERBOSE) console.log = () => {};
        await World.start(false, false);
        console.log = log;
        // Every five minutes a player may be marked for a random event, which swallows their next skill action. SIM_EVENTS=1 leaves them on.
        if (!process.env.SIM_EVENTS) (World.constructor as unknown as { AFK_CHANCE1: number; AFK_CHANCE2: number }).AFK_CHANCE1 = (World.constructor as unknown as { AFK_CHANCE2: number }).AFK_CHANCE2 = 0;
        Sim.instance = sim;
        const npcs = W.npcs;
        const all = npcs[Symbol.iterator].bind(npcs);
        npcs[Symbol.iterator] = function* () {
            for (const npc of all()) if (!sim.sleepers.has(npc)) yield npc;
        };
        sim.tick(2);
        return sim;
    }

    /** Npcs of the map that are alive, whole, idle, without a timer of their own and more than 48 tiles from every player: nothing about them can matter to anybody. */
    private asleep(): Set<Npc> {
        const set = new Set<Npc>();
        for (const npc of W.npcs as Iterable<Npc>) {
            if (!npc.isActive || npc.lifecycle !== EntityLifeCycle.RESPAWN || npc.lifecycleTick > 0 || npc.target !== null || npc.delayed || npc.activeScript !== null || npc.timerInterval > 0) continue;
            if (npc.levels[NpcStat.HITPOINTS] !== npc.baseLevels[NpcStat.HITPOINTS] || npc.queue.head() !== null) continue;
            if (this.players.every(p => Math.abs(p.x - npc.x) > 48 || Math.abs(p.z - npc.z) > 48)) set.add(npc);
        }
        return set;
    }

    /** One game tick is 0.6 seconds of play and a few milliseconds here. */
    tick(n = 1): void {
        const later = globalThis.setTimeout;
        for (let i = 0; i < n; i++) {
            for (const p of this.players) {
                p.lastResponse = p.lastConnected = World.currentTick; // a client that is there answers all the time
                if (!p.god || p.levels[PlayerStat.HITPOINTS] === 0) continue;
                p.levels[PlayerStat.HITPOINTS] = p.baseLevels[PlayerStat.HITPOINTS];
                p.levels[PlayerStat.PRAYER] = p.baseLevels[PlayerStat.PRAYER];
                p.runenergy = 10000;
            }
            // the world books its own next cycle: here the test decides when that is
            (globalThis as any).setTimeout = () => 0;
            if (!this.whole && World.currentTick > 2) this.sleepers = this.asleep();
            try {
                World.cycle();
            } finally {
                this.sleepers = NOBODY;
                globalThis.setTimeout = later;
            }
        }
    }

    player(who: Character): SimPlayer {
        return this.enter(who.name ?? `sim${++this.born}`, new Packet(new Uint8Array()), p => {
            p.x = who.at[0];
            p.z = who.at[1];
            p.level = who.at[2] ?? 0;
            p.vars[281] = 1000; // ^tutorial_complete
            p.vars[need(VarPlayerType as any, 'world_edition', 'varp')] = 1; // at home on this map, see login_logout/world_edition.rs2
            for (const name of STATS) {
                const level = who.stats?.[name] ?? who.all;
                if (level !== undefined) p.skill(name, name === 'hitpoints' ? Math.max(10, level) : level);
            }
            p.god = who.god ?? false;
            for (const [name, value] of Object.entries(who.varps ?? {})) p.vars[need(VarPlayerType as any, name, 'varp')] = value;
            for (const spec of who.inv ?? []) p.give(spec);
            for (const spec of who.bank ?? []) p.invAdd(InvType.getId('bank'), ...parseItem(spec));
            for (const spec of who.worn ?? []) {
                const [id, count] = parseItem(spec);
                p.invSet(InvType.getId('worn'), id, count, ObjType.get(id).wearpos);
            }
            for (const [name, value] of Object.entries(who.varbits ?? {})) p.setVarbitNamed(name, value);
        });
    }

    private enter(name: string, sav: Packet, prepare: (p: SimPlayer) => void): SimPlayer {
        const p = PlayerLoading.load(name, sav, new SimSocket()) as SimPlayer;
        Object.setPrototypeOf(p, SimPlayer.prototype);
        Object.assign(p, { sim: this, inbox: [], lines: [], messages: [], texts: new Map(), god: false, quietSounds: false });
        prepare(p);
        World.newPlayers.add(p);
        this.players.push(p);
        this.tick(2);
        if (p.slot === -1 || W.players[p.slot] !== p) throw new Error(`${name} could not log in`);
        p.flush();
        p.messages.length = 0;
        return p;
    }

    /** Save, log out and log back in after `away` ticks: what is not saved is gone. */
    relog(p: SimPlayer, away = 1): SimPlayer {
        W.runLogoutTrigger(p); // like the world: [logout,_] first, it turns clock-based variables into time left
        const bytes = p.save();
        World.removePlayer(p);
        this.players.splice(this.players.indexOf(p), 1);
        this.tick(away);
        W.logoutRequests.clear();
        const god = p.god;
        const next = this.enter(p.username, new Packet(new Uint8Array(bytes)), () => {});
        next.god = god;
        return next;
    }

    *zones(at: { x: number; z: number }, level: number, max: number) {
        for (let x = (at.x - max) & ~7; x <= at.x + max; x += 8) for (let z = (at.z - max) & ~7; z <= at.z + max; z += 8) if (x >= 0 && z >= 0) yield World.gameMap.getZone(x, z, level);
    }

    /** Npcs by pack name, nearest first. Give a player to also match what that player sees. */
    npcs(name: string, near: Near, max = 64, p?: SimPlayer): Npc[] {
        const id = need(NpcType as any, name, 'npc');
        const at = place(near);
        const out: Npc[] = [];
        for (const npc of World.npcs) {
            if (!npc.isActive || distance(npc, at) > max) continue;
            if (npc.type === id || (p && seen(p, NpcType.get(npc.type), i => NpcType.get(i), 'multinpc')?.id === id)) out.push(npc);
        }
        return out.sort((a, b) => distance(a, at) - distance(b, at));
    }

    locs(name: string, near: Near, level = 0, max = 52, p?: SimPlayer): Loc[] {
        const id = need(LocType as any, name, 'loc');
        const at = place(near);
        const out: Loc[] = [];
        for (const zone of this.zones(at, level, max)) {
            for (const loc of zone.getAllLocsSafe()) {
                if (distance(loc, at) > max) continue;
                if (loc.type === id || (p && seen(p, LocType.get(loc.type), i => LocType.get(i), 'multiloc')?.id === id)) out.push(loc);
            }
        }
        return out.sort((a, b) => distance(a, at) - distance(b, at));
    }

    spawn(name: string, x: number, z: number, level = 0): Npc {
        const type = NpcType.get(need(NpcType as any, name, 'npc'));
        const npc = new Npc(level, x, z, type.size, type.size, EntityLifeCycle.DESPAWN, World.getNextNid(), type.id, type.blockwalk);
        World.addNpc(npc, -1);
        this.tick(1);
        return npc;
    }

    /** Script errors so far (then cleared), without the noise of the harness itself. */
    takeErrors(): string[] {
        return this.errors.splice(0);
    }

    /** End of a stand-alone script: non-zero exit if a script broke. */
    done(message = 'ok'): never {
        const broken = this.takeErrors();
        if (broken.length > 0) {
            console.log(`${broken.length} script errors:\n${broken.join('\n')}`);
            process.exit(1);
        }
        console.log(message);
        process.exit(0);
    }
}
