import { EntityLifeCycle } from '#/engine/entity/EntityLifeCycle.js';
import ObjType from '#/cache/config/ObjType.js';
import { IronmanDisqualifyReason, isPartnerQuestItem, ObjOrigin } from '#/engine/entity/Ironman.js';
import NonPathingEntity from '#/engine/entity/NonPathingEntity.js';
import World from '#/engine/World.js';

export default class Obj extends NonPathingEntity {
    /**
     * The number of ticks for an obj to reveal.
     */
    static readonly REVEAL: number = 100;
    static readonly NO_RECEIVER: bigint = -1n;
    static readonly SHARED_OWNER: bigint = -2n;

    // constructor properties
    type: number;
    count: number;

    // runtime
    receiver64: bigint = Obj.NO_RECEIVER;
    // rs-sdk: provenance survives Zone.revealObj (which clears receiver64) for implicit Iron Man checks
    owner64: bigint = Obj.NO_RECEIVER;
    origin: ObjOrigin = ObjOrigin.WORLD;
    reveal: number = -1;
    lastChange: number = -1;

    constructor(level: number, x: number, z: number, lifecycle: EntityLifeCycle, type: number, count: number) {
        super(level, x, z, 1, 1, lifecycle);
        this.type = type;
        this.count = count;
    }

    turn() {
        if (this.reveal > -1 && --this.reveal === 0) {
            World.revealObj(this);
        }

        // Decrement lifecycle tick
        --this.lifecycleTick;

        if (this.lifecycleTick === 0) {
            if (this.lifecycle === EntityLifeCycle.DESPAWN && this.isActive) {
                World.removeObj(this, 0);
            } else if (this.lifecycle === EntityLifeCycle.RESPAWN && !this.isActive) {
                World.addObj(this, Obj.NO_RECEIVER, 0);
            } else {
                // Fail safe in case no conditions are met (should never happen)
                this.setLifeCycle(-1);
                console.error('Obj is tracked but has no event');
            }
        } else if (this.lifecycleTick < 0) {
            // Fail safe in case this is tracked but isn't supposed to be
            this.setLifeCycle(-1);
            console.error('Obj is tracked but has a negative lifecycle tick');
        }
    }

    isValid(hash64?: bigint): boolean {
        if (this.reveal > -1 && hash64 && hash64 !== this.receiver64) {
            return false;
        }

        if (this.count < 1) {
            return false;
        }

        return super.isValid();
    }

    /** rs-sdk: why taking or using this ground item ends Iron Man eligibility, or NONE if it doesn't. */
    ironmanReasonFor(hash64: bigint): IronmanDisqualifyReason {
        if (this.lifecycle !== EntityLifeCycle.DESPAWN || this.owner64 === Obj.NO_RECEIVER || this.owner64 === hash64) {
            return IronmanDisqualifyReason.NONE;
        }
        if (isPartnerQuestItem(ObjType.get(this.type).debugname)) {
            return IronmanDisqualifyReason.NONE;
        }
        if (this.origin === ObjOrigin.PVP_LOOT) return IronmanDisqualifyReason.PVP_LOOT;
        if (this.origin === ObjOrigin.PARTY_ROOM) return IronmanDisqualifyReason.PARTY_ROOM;
        return IronmanDisqualifyReason.GROUND_PICKUP;
    }
}
