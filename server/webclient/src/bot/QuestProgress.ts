// QuestProgress.ts - Quest status from the quest list's colours, and stage from the
// varps the server colours it by. Shared by the browser Client and the LiteClient.

import IfType from '#/config/IfType.js';
import type { QuestProgress, QuestStatus } from './types.js';

export type { QuestProgress, QuestStatus };

/** %qp, the player's quest points (server/content/pack/varp.pack: `101=qp`). */
export const VARP_QUEST_POINTS = 101;

export interface QuestDef {
    /** The quest's questlist component debugname, e.g. `cook` for `questlist:cook`. */
    id: string;
    /** Its line in the quest tab. */
    component: number;
    /** Where its progress lives; `bits` is an inclusive [startbit, endbit] range. */
    progress: { varp: number; bits?: readonly [number, number] };
    /** The stage at which the server colours the quest complete. */
    complete: number;
}

const PHOENIXGANG = 146;
const PHOENIXGANG_COMPLETE = 10;
const IBANMULTI = 162;
const UPASS_STARTED_BIT = 11;
const ONESMALLFAVOURMULTI = 417;
const REWARD_LAMPS_USED_BITS = [29, 30] as const;

/**
 * Every quest `[proc,update_questlist]` (content general/scripts/quests.rs2)
 * colours, in its order. The client has no varp names or quest constants, so this
 * can't come from the cache; QuestProgress.test.ts holds it to content and prints
 * the corrected rows when it drifts.
 */
export const QUESTS: readonly QuestDef[] = [
    { id: 'runemysteries', component: 7335, progress: { varp: 63 }, complete: 6 }, // runemysteries
    { id: 'doric', component: 7336, progress: { varp: 31 }, complete: 100 }, // doricquest
    { id: 'cook', component: 7333, progress: { varp: 29 }, complete: 2 }, // cookquest
    { id: 'romeojuliet', component: 7343, progress: { varp: 144 }, complete: 100 }, // rjquest
    { id: 'hetty', component: 7348, progress: { varp: 67 }, complete: 3 }, // hetty
    { id: 'chompybird', component: 673, progress: { varp: 293 }, complete: 65 }, // chompybird
    { id: 'priest', component: 7337, progress: { varp: 107 }, complete: 5 }, // prieststart
    { id: 'squire', component: 7346, progress: { varp: 122 }, complete: 7 }, // squire
    { id: 'imp', component: 7340, progress: { varp: 160 }, complete: 2 }, // imp
    { id: 'druid', component: 7355, progress: { varp: 80 }, complete: 4 }, // druidquest
    { id: 'gobdip', component: 7338, progress: { varp: 62 }, complete: 6 }, // goblinquest
    { id: 'sheep', component: 7344, progress: { varp: 179 }, complete: 22 }, // sheep
    { id: 'fluffs', component: 7360, progress: { varp: 180 }, complete: 6 }, // fluffs
    { id: 'demon', component: 7334, progress: { varp: 222 }, complete: 30 }, // demonstart
    { id: 'prince', component: 7342, progress: { varp: 273 }, complete: 110 }, // princequest
    { id: 'fortress', component: 7332, progress: { varp: 130 }, complete: 4 }, // spy
    { id: 'haunted', component: 7339, progress: { varp: 32 }, complete: 3 }, // haunted
    { id: 'hunt', component: 7341, progress: { varp: 71 }, complete: 4 }, // hunt
    { id: 'drunkmonk', component: 7369, progress: { varp: 30 }, complete: 80 }, // drunkmonkquest
    { id: 'vampire', component: 7347, progress: { varp: 178 }, complete: 3 }, // vampire
    { id: 'totem', component: 7381, progress: { varp: 200 }, complete: 5 }, // totemquest
    { id: 'fishingcompo', component: 7359, progress: { varp: 11 }, complete: 5 }, // fishingcompo
    { id: 'scorpcatcher', component: 7373, progress: { varp: 76 }, complete: 6 }, // scorpcatcher
    { id: 'zanaris', component: 7367, progress: { varp: 147 }, complete: 6 }, // zanaris
    { id: 'dragon', component: 7383, progress: { varp: 176 }, complete: 10 }, // dragonquest
    { id: 'blackarmgang', component: 7345, progress: { varp: 145 }, complete: 4 }, // blackarmgang
    { id: 'elena', component: 7372, progress: { varp: 165 }, complete: 29 }, // elenaquest
    { id: 'seaslug', component: 7374, progress: { varp: 159 }, complete: 12 }, // seaslugquest
    { id: 'arthur', component: 7368, progress: { varp: 14 }, complete: 7 }, // arthur
    { id: 'tree', component: 7380, progress: { varp: 111 }, complete: 9 }, // treequest
    { id: 'waterfall', component: 7350, progress: { varp: 65 }, complete: 10 }, // waterfall_quest
    { id: 'grail', component: 7364, progress: { varp: 5 }, complete: 10 }, // grail
    { id: 'ball', component: 7351, progress: { varp: 226 }, complete: 7 }, // ballquest
    { id: 'murder', component: 7370, progress: { varp: 192 }, complete: 2 }, // murderquest
    { id: 'itexam', component: 7354, progress: { varp: 131, bits: [0, 3] }, complete: 9 }, // itexamlevel bits 0-3
    { id: 'misc', component: 6518, progress: { varp: 359 }, complete: 100 }, // misc_quest
    { id: 'hazeelcult', component: 7362, progress: { varp: 223 }, complete: 9 }, // hazeelcultquest
    { id: 'hero', component: 7363, progress: { varp: 188 }, complete: 15 }, // heroquest
    { id: 'itgronigen', component: 7371, progress: { varp: 112 }, complete: 7 }, // itgronigen
    { id: 'arena', component: 7358, progress: { varp: 17 }, complete: 14 }, // arenaquest
    { id: 'junglepotion', component: 7365, progress: { varp: 175 }, complete: 12 }, // junglepotion
    { id: 'ikov', component: 7378, progress: { varp: 26 }, complete: 80 }, // ikov
    { id: 'biohazard', component: 7352, progress: { varp: 68 }, complete: 16 }, // biohazard
    { id: 'sheepherder', component: 7375, progress: { varp: 60 }, complete: 3 }, // sheepherderquest
    { id: 'mcannon', component: 7356, progress: { varp: 0 }, complete: 11 }, // mcannon
    { id: 'cog', component: 7353, progress: { varp: 10, bits: [0, 3] }, complete: 8 }, // cogquest bits 0-3
    { id: 'grandtree', component: 7361, progress: { varp: 150 }, complete: 160 }, // grandtree
    { id: 'upass', component: 9927, progress: { varp: 161 }, complete: 10 }, // upass
    { id: 'zombiequeen', component: 7376, progress: { varp: 116 }, complete: 15 }, // zombiequeen
    { id: 'crest', component: 7357, progress: { varp: 148 }, complete: 11 }, // crestquest
    { id: 'desertrescue', component: 7379, progress: { varp: 197 }, complete: 30 }, // desertrescue
    { id: 'itwatchtower', component: 7349, progress: { varp: 212 }, complete: 13 }, // itwatchtower
    { id: 'legends', component: 7366, progress: { varp: 139 }, complete: 75 }, // legendsquest
    { id: 'elemental_workshop', component: 7459, progress: { varp: 299 }, complete: 1048575 }, // elemental_workshop_bits
    { id: 'priestperil', component: 8115, progress: { varp: 302 }, complete: 60 }, // priestperil
    { id: 'druidspirit', component: 8137, progress: { varp: 307 }, complete: 110 }, // druidspirit
    { id: 'death', component: 8438, progress: { varp: 314 }, complete: 80 }, // death_equiproom
    { id: 'troll', component: 191, progress: { varp: 317 }, complete: 50 }, // troll_quest
    { id: 'troll_love', component: 11858, progress: { varp: 385 }, complete: 45 }, // troll_love
    { id: 'tbwt', component: 1740, progress: { varp: 320 }, complete: 6 }, // tbwt_main
    { id: 'mortton', component: 8969, progress: { varp: 339 }, complete: 85 }, // morttonquest
    { id: 'regicide', component: 8576, progress: { varp: 328 }, complete: 15 }, // regicide_quest
    { id: 'viking', component: 10115, progress: { varp: 347 }, complete: 10 }, // viking
    { id: 'horror', component: 10135, progress: { varp: 351, bits: [0, 10] }, complete: 10 }, // horrorquest in deephorror
    { id: 'creatureoffenkenstrain', component: 12129, progress: { varp: 399 }, complete: 8 }, // fenk_quest
    { id: 'ahoy', component: 12282, progress: { varp: 408, bits: [28, 31] }, complete: 8 }, // ahoy_questvar in ahoy_varbits_1
    { id: 'mdaughter', component: 12389, progress: { varp: 423, bits: [0, 7] }, complete: 70 }, // mdaughter_quest_var in mdaughter_var
    { id: 'dwarfrock', component: 12772, progress: { varp: 433, bits: [0, 7] }, complete: 110 }, // dwarfrock_quest in dwarfrock_main
    { id: 'roving', component: 12139, progress: { varp: 402 }, complete: 6 }, // roving_elves_quest
    { id: 'eadgar', component: 8679, progress: { varp: 335 }, complete: 110 }, // eadgar_quest
    { id: 'mm', component: 11132, progress: { varp: 365 }, complete: 9 }, // mm_main
    { id: 'routequest', component: 11907, progress: { varp: 387 }, complete: 105 }, // routequest
    { id: 'hauntedmine', component: 11857, progress: { varp: 382 }, complete: 11 }, // hauntedmine
    { id: 'deserttreasure', component: 12852, progress: { varp: 440, bits: [0, 14] }, complete: 15 }, // deserttreasure in deserttreasuremain
    { id: 'golem', component: 12839, progress: { varp: 437, bits: [0, 4] }, complete: 10 }, // golem_a in golem_quest
    { id: 'feud', component: 12836, progress: { varp: 435, bits: [0, 5] }, complete: 28 }, // feud_var in main_feud_var
    { id: 'favour', component: 12345, progress: { varp: 416 }, complete: 285 } // onesmallfavour
];

function read(vars: ArrayLike<number>, varp: number, bits?: readonly [number, number]): number {
    const value = vars[varp] ?? 0;
    if (!bits) return value;
    const [start, end] = bits;
    const width = end - start + 1;
    return width >= 32 ? value >>> start : (value >>> start) & ((1 << width) - 1);
}

// The three update_questlist branches that don't read one varp against one constant.
function stageOf(quest: QuestDef, vars: ArrayLike<number>): { stage: number; complete: number } {
    const stage = read(vars, quest.progress.varp, quest.progress.bits);
    if (quest.id === 'blackarmgang' && read(vars, PHOENIXGANG) > 0 && stage !== quest.complete) {
        return { stage: read(vars, PHOENIXGANG), complete: PHOENIXGANG_COMPLETE };
    }
    if (quest.id === 'upass' && read(vars, IBANMULTI, [UPASS_STARTED_BIT, UPASS_STARTED_BIT]) === 1 && stage !== quest.complete) {
        return { stage: 1, complete: quest.complete };
    }
    if (quest.id === 'favour' && stage === quest.complete && read(vars, ONESMALLFAVOURMULTI, REWARD_LAMPS_USED_BITS) < 2) {
        return { stage: quest.complete - 1, complete: quest.complete };
    }
    return { stage, complete: quest.complete };
}

/**
 * `[proc,send_quest_progress_colour]` paints each line red, yellow or green. IF_SETCOLOUR
 * carries 5 bits a channel, so compare channels, not exact values; an unpainted line keeps
 * the cache's red.
 */
export function questStatusFromColour(colour: number): QuestStatus {
    const red = (colour >> 16) & 0xff;
    const green = (colour >> 8) & 0xff;
    if (red >= 0x80 && green >= 0x80) return 'in_progress';
    return green >= 0x80 ? 'complete' : 'not_started';
}

/** Every quest in the quest list: its status as the server painted it, and the stage behind it. */
export function questProgress(vars: ArrayLike<number>): QuestProgress[] {
    return QUESTS.map(quest => {
        const line = IfType.list[quest.component];
        const { stage, complete } = stageOf(quest, vars);
        return {
            id: quest.id,
            name: line?.text || quest.id,
            status: questStatusFromColour(line?.colour ?? 0),
            stage,
            completeStage: complete,
            componentId: quest.component
        };
    });
}
