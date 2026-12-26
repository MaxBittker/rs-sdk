import type { SimPlayer } from './Sim.js';

/** Most people of the Mountain Camp walk about, and one click does not always get round a corner to them. This player clicks again, up to three times, from where they stood at first, as long as nothing has been said. */
export function patient(p: SimPlayer): SimPlayer {
    const click = p.npc.bind(p);
    p.npc = (op, who, ...picks) => {
        const { x, z, level } = p;
        for (let i = 0; ; i++) {
            if (i > 0) p.goto(x, z, level);
            const from = p.lines.length;
            let error: unknown = null;
            try {
                click(op, who, ...picks);
            } catch (e) {
                error = e;
            }
            const said = p.lines.slice(from);
            if (said.length === 0 && i < 3) continue;
            if (error) throw error;
            return said;
        }
    };
    return p;
}
