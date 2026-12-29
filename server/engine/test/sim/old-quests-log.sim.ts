// Legends' Quest: the quest log tells of Gujuo as soon as he has been met. At the end he takes the seeds that are left over, those in the bank too.
import assert from 'node:assert/strict';

import { answers, hero, last, sim } from './old-quests.js';

const p = hero('Swinger', ['bullroarer'], { at: [2870, 2920], bank: ['yommiseeds*3'] });
p.setVarpNamed('legendsquest', 3);
const log = (): string => {
    p.texts.clear();
    p.button('questlist:legends');
    p.close();
    return [...p.texts.values()].join('\n').replace(/@\w{3}@/g, '');
};
assert.match(log(), /Legends/);
assert.doesNotMatch(log(), /I've met/);
const gujuo = (...wishes: RegExp[]): void => {
    p.goto(2870, 2920);
    for (let i = 0; i < 20 && sim.npcs('gujuo', p, 14, p).length === 0; i++) {
        p.held('Swing', 'bullroarer');
        p.wait(8);
    }
    p.close();
    p.npc('Talk-to', 'gujuo');
    answers(p, ...wishes);
};
gujuo(/mistake/);
assert.equal(p.varp('legendsquest'), 4, last(p));
assert.match(log(), /I've met/);

p.setVarpNamed('legendsquest', 40);
gujuo();
assert.deepEqual([p.varp('legendsquest'), p.count('thtotempolegift'), p.count('yommiseeds', 'bank')], [45, 1, 0], last(p));

sim.done('the quest log of Legends\' Quest tells of Gujuo');
