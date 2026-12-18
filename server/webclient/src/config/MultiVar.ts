import VarBitType from '#/config/VarBitType.js';

/**
 * Which entry of a multinpc or multiloc list a player sees, or -1 for nothing.
 * The list is indexed by a varbit, or by a whole varp when there is no varbit.
 */
export function multiVarId(multi: Int32Array, multivarbit: number, multivarp: number, vars: ArrayLike<number>): number {
    let index: number = -1;

    if (multivarbit !== -1) {
        const varbit = VarBitType.list[multivarbit];
        index = (vars[varbit.basevar] >>> varbit.startbit) & (2 ** (varbit.endbit - varbit.startbit + 1) - 1);
    } else if (multivarp !== -1) {
        index = vars[multivarp];
    }

    return multi[index] ?? -1;
}

/** Reads the two variable ids (65535 is none) and the list. */
export function decodeMulti(dat: { g1(): number; g2(): number }): { multivarbit: number; multivarp: number; multi: Int32Array } {
    const id = (): number => {
        const value = dat.g2();
        return value === 65535 ? -1 : value;
    };

    const multivarbit = id();
    const multivarp = id();
    const multi = new Int32Array(dat.g1() + 1);
    for (let i = 0; i < multi.length; i++) {
        multi[i] = id();
    }

    return { multivarbit, multivarp, multi };
}
