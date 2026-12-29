// Whoever asks for a puzzle in a hard clue gives another box when it is lost.
import { strict as assert } from 'node:assert';

import { alchemy, check, count, done, give, npc, play, run, spawn } from './setup.js';

check('Oziach still gives a box', () => {
    const p = spawn(3069, 3516);
    give(p, 'trail_clue_hard_riddle014');
    run('[opnpc1,oziach]', p, npc('oziach', 3069, 3517));
    play(p);
    assert.equal(count(p, 'trail_clue_hard_riddle014_puzzlebox'), 1);
});
for (const n of [14, 16, 17, 18, 19, 20, 21, 25, 26]) {
    check(`alchemy pays one coin for the box of riddle ${n}`, () => assert.equal(alchemy(`trail_clue_hard_riddle0${n}_puzzlebox`), 1));
}
done();
