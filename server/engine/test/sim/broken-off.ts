// Shared by checks that count what people own: what everybody owns together, a talk that is broken off after so many pages,
// a logout by the world's own rules, and clicks that arrive in one and the same tick.
import { Sim, SimPlayer } from './Sim.js'; // first, and as a whole: it sets the world up
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';
import Packet from '../../src/io/Packet.js';
import CloseModalHandler from '../../src/network/game/client/handler/CloseModalHandler.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import MoveClickHandler from '../../src/network/game/client/handler/MoveClickHandler.js';
import ResumePauseButtonHandler from '../../src/network/game/client/handler/ResumePauseButtonHandler.js';
import CloseModal from '../../src/network/game/client/model/CloseModal.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import MoveClick from '../../src/network/game/client/model/MoveClick.js';
import ResumePauseButton from '../../src/network/game/client/model/ResumePauseButton.js';

const W = World as any;
console.warn = () => {}; // the world tells of every logout
export type Answer = string | RegExp;

const waiting = (p: SimPlayer) => (p as any).activeScript?.execution === ScriptState.PAUSEBUTTON;

/** Answer so many pages and menus and then stop. A menu gets the first of the answers it offers. Tells how many there were. */
export function pages(p: SimPlayer, n: number, ...answers: Answer[]): number {
    let done = 0;
    for (let still = 0, i = 0; done < n && still < 5 && i < 400; i++) {
        if (waiting(p) && p.resumeButtons.length > 0) {
            const options = p.options;
            const index = answers.map(a => options.findIndex(o => (typeof a === 'string' ? o.toLowerCase().startsWith(a.toLowerCase()) : a.test(o)))).find(x => x !== -1);
            if (index === undefined) throw new Error(`no answer for ${options.join(' | ')}`);
            const com = p.resumeButtons[index];
            p.inbox.push(() => new IfButtonHandler().handle(new IfButton(com), p));
            done++;
            still = 0;
        } else if (waiting(p) && p.modalChat !== -1) {
            p.inbox.push(() => new ResumePauseButtonHandler().handle(new ResumePauseButton(), p));
            done++;
            still = 0;
        } else if ((p as any).activeScript === null && !p.delayed && p.target === null && !p.hasWaypoints()) still++;
        p.sim.tick();
    }
    return done;
}

/** A click elsewhere: ends whatever talk is open. */
export function breakOff(p: SimPlayer): void {
    p.inbox.push(() => new CloseModalHandler().handle(new CloseModal(), p));
    p.inbox.push(() => new MoveClickHandler().handle(new MoveClick([{ x: p.x, z: p.z }], 1, false), p));
    p.sim.tick(2);
}

/** Ask the world to log out and come back with what it saved. It decides itself when it lets go (delays and queues first). */
export function logOutAndIn(sim: Sim, p: SimPlayer, away = 1): SimPlayer {
    W.logoutRequests.clear();
    for (let i = 0; i < 60 && !W.logoutRequests.has(p.username); i++) {
        p.preventLogoutUntil = 0; // the ten seconds after a fight are waited out elsewhere
        p.requestLogout = true;
        sim.tick();
    }
    const request = W.logoutRequests.get(p.username);
    if (!request) throw new Error(`${p.username} was not let go`);
    const bytes = new Uint8Array(request.save);
    W.logoutRequests.clear();
    sim.players.splice(sim.players.indexOf(p), 1);
    sim.tick(away);
    const next = (sim as any).enter(p.username, new Packet(bytes), () => {}) as SimPlayer;
    next.god = p.god;
    return next;
}


let born = 0;

/**
 * Play a talk from the start, break it off after 0, 1, 2 ... pages in each of three ways (a click elsewhere, a logout, a click on the same man),
 * start again and play it to its end twice. Calls `count` when all is over and collects what it says for each way.
 */
export function breakOffEverywhere(sim: Sim, make: (name: string) => SimPlayer, start: (p: SimPlayer) => void, answers: Answer[], count: (p: SimPlayer) => string): Map<string, string[]> {
    const results = new Map<string, string[]>();
    const note = (result: string, how: string) => results.set(result, [...(results.get(result) ?? []), how]);
    const total = (() => {
        const p = make(`whole${born++}`);
        start(p);
        const n = pages(p, 999, ...answers);
        note(count(p), `whole (${n} pages)`);
        W.removePlayer(p);
        sim.players.splice(0);
        return n;
    })();
    for (const how of ['away', 'logout', 'again']) {
        for (let n = 0; n <= total; n++) {
            let p = make(`talk${born++}`);
            start(p);
            pages(p, n, ...answers);
            if (how === 'away') breakOff(p);
            if (how === 'logout') p = logOutAndIn(sim, p);
            for (let again = 0; again < 2; again++) {
                start(p);
                pages(p, 999, ...answers);
                if (p.main) p.close();
                pages(p, 999, ...answers);
            }
            note(count(p), `${how} ${n}`);
            W.logoutRequests.clear();
            W.removePlayer(p);
            sim.players.splice(0);
        }
    }
    return results;
}
