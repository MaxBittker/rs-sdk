import Packet from '#/io/Packet.js';

export type ConfigIdx = { size: number, pos: number[], len: number[], dat: Packet };

// Revision 291 added a varp after the varbit in loc code 77 (289 and earlier only have the varbit).
export function multiVarpFormat(): boolean {
    return parseInt(process.argv[2] ?? '289') >= 291;
}
