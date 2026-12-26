// Whoever is on the way out of the game cannot be struck any more. So he strikes nobody either, and a blow that was on its way ends the wish to leave.
import { strict as assert } from 'node:assert';

import { check, done, logouts, run, script, spawn, step } from './setup.js';
import { Interaction } from '../../../src/engine/entity/Interaction.js';
import type Player from '../../../src/engine/entity/Player.js';
import { PlayerQueueType } from '../../../src/engine/entity/PlayerQueueRequest.js';
import ServerTriggerType from '../../../src/engine/script/ServerTriggerType.js';
import Environment from '../../../src/util/Environment.js';

/** He clicks Logout while something is on its way to him: he has to wait for it. */
const leaving = () => {
    const p = spawn(3222, 3222);
    const heard: string[] = [];
    p.messageGame = text => void heard.push(text);
    p.enqueueScript(script('[queue,recoil_damage]'), PlayerQueueType.NORMAL, 3, [0]);
    p.requestLogout = true;
    assert.deepEqual(logouts(), []);
    assert(p.loggingOut && !p.isValid());
    return { p, heard };
};
const struck = (p: Player) => run('[proc,combat_preventlogout]', p);
check('struck then, he stays, can be struck like everybody else, and has to ask again', () => {
    const { p, heard } = leaving();
    struck(p);
    assert.deepEqual(logouts(), []);
    assert(!p.loggingOut && p.isValid());
    assert.match(heard.join(), /You can't log out until 10 seconds after the end of combat/);
    step(17);
    assert.deepEqual(logouts(), []);
    p.requestLogout = true;
    assert.deepEqual(logouts(), [p.username]);
});
check('not struck, he is gone as soon as nothing holds him', () => {
    const { p } = leaving();
    step(5);
    assert.deepEqual(logouts(), [p.username]);
});
check('a kick stays a kick, before and after a blow', () => {
    for (const asked of [false, true]) {
        const p = asked ? leaving().p : spawn(3222, 3222);
        if (asked) {
            struck(p);
            logouts(); // his wish is void
        }
        p.loggingOut = true; // as a moderator's kick does, and a ban
        struck(p);
        step(5);
        assert.deepEqual(logouts(), [p.username]);
    }
});
check('a script that breaks off throws nobody out of a fight, only afterwards', () => {
    const p = spawn(3222, 3222);
    let told = 0;
    p.logout = () => void told++; // what sends the client back to its title screen
    const code = script('[proc,damage_self]').opcodes, first = code[0], { error } = console;
    const breaks = () => {
        code[0] = 65000; // no such command
        Environment.node.production = true; // elsewhere it throws nobody out
        console.error = () => {};
        run('[proc,damage_self]', p, null, [0]);
        console.error = error;
        Environment.node.production = false;
        code[0] = first;
    };
    struck(p);
    breaks();
    assert(!told && !p.loggingOut && p.isValid(), 'he would stand there without a client');
    assert.deepEqual(logouts(), []);
    step(17);
    breaks();
    assert(told && p.loggingOut, 'it did not break');
    assert.deepEqual(logouts(), [p.username]);
});
check('on the way out he goes for nobody', () => {
    const [p, v] = [spawn(3222, 3222), spawn(3224, 3222)];
    const follow = () => p.setInteraction(Interaction.ENGINE, v, ServerTriggerType.APPLAYER3);
    follow();
    step();
    assert(p.target === v, 'he could before');
    p.loggingOut = true;
    step();
    assert(p.target === null);
});
done();
