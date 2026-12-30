import { strict as assert } from 'node:assert';

import type { NetworkPlayer } from '../../src/engine/entity/NetworkPlayer.js';
import { PlayerLoading } from '../../src/engine/entity/PlayerLoading.js';
import World from '../../src/engine/World.js';
import Packet from '../../src/io/Packet.js';
import ClientSocket from '../../src/server/ClientSocket.js';

World.reload(false);

const SHUFFLERATE = 150;

class Socket extends ClientSocket {
    constructor(ip: string) {
        super();
        this.remoteAddress = ip;
    }
    send() {}
    close() {}
    terminate() {}
}

function logIn(name: string, ip: string) {
    const player = PlayerLoading.load(name, new Packet(new Uint8Array()), new Socket(ip)) as NetworkPlayer;
    player.onLogin = () => {};
    World.newPlayers.add(player);
    (World as any).processLogins();
}

const order = () => [...World.playerLoop.all()].map(p => p.username);

function cycle() {
    for (const p of World.playerLoop.all()) p.lastConnected = p.lastResponse = World.currentTick;
    World.cycle(); // (the next one it asks for never comes: this process ends first)
}

World.currentTick = 1;

// Addresses that used to put the later login first: 10.0.0.15 fell in the last of eight buckets, the others earlier.
const names = ['first', 'second', 'third', 'fourth'];
const addresses = ['10.0.0.15', '10.0.0.8', '2001:db8::1', 'not an address'];
names.forEach((name, i) => logIn(name, addresses[i]));
assert.deepEqual(order(), names, 'a login goes last whatever its address');

// The order holds between two draws, and a draw keeps everybody.
cycle();
assert.deepEqual(order(), names, 'no draw between the marks');

const DRAWS = 2000;
const leads = new Map(names.map(name => [name, 0]));
for (let draw = 1; draw <= DRAWS; draw++) {
    World.currentTick = draw * SHUFFLERATE;
    cycle();
    const now = order();
    assert.deepEqual([...now].sort(), [...names].sort(), 'everybody once');
    leads.set(now[0], leads.get(now[0])! + 1);
}
// Expected 500 each, standard deviation 19: 150 away is eight of them.
for (const [name, led] of leads) assert(Math.abs(led - DRAWS / names.length) < 150, `${name} led ${led} of ${DRAWS} draws`);

console.log('player-order ok', Object.fromEntries(leads));
process.exit(0);
