// Every packet a client can send that does something in the game, by the name of its message.
import CloseModal from '../../src/network/game/client/handler/CloseModalHandler.js';
import IfButton from '../../src/network/game/client/handler/IfButtonHandler.js';
import InvButtonD from '../../src/network/game/client/handler/InvButtonDHandler.js';
import InvButton from '../../src/network/game/client/handler/InvButtonHandler.js';
import MoveClick from '../../src/network/game/client/handler/MoveClickHandler.js';
import OpHeld from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpHeldT from '../../src/network/game/client/handler/OpHeldTHandler.js';
import OpHeldU from '../../src/network/game/client/handler/OpHeldUHandler.js';
import OpLoc from '../../src/network/game/client/handler/OpLocHandler.js';
import OpLocT from '../../src/network/game/client/handler/OpLocTHandler.js';
import OpLocU from '../../src/network/game/client/handler/OpLocUHandler.js';
import OpNpc from '../../src/network/game/client/handler/OpNpcHandler.js';
import OpNpcT from '../../src/network/game/client/handler/OpNpcTHandler.js';
import OpNpcU from '../../src/network/game/client/handler/OpNpcUHandler.js';
import OpObj from '../../src/network/game/client/handler/OpObjHandler.js';
import OpObjT from '../../src/network/game/client/handler/OpObjTHandler.js';
import OpObjU from '../../src/network/game/client/handler/OpObjUHandler.js';
import OpPlayer from '../../src/network/game/client/handler/OpPlayerHandler.js';
import OpPlayerT from '../../src/network/game/client/handler/OpPlayerTHandler.js';
import OpPlayerU from '../../src/network/game/client/handler/OpPlayerUHandler.js';
import ResumePauseButton from '../../src/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePCountDialog from '../../src/network/game/client/handler/ResumePCountDialogHandler.js';
import { NetworkPlayer } from '../../src/engine/entity/NetworkPlayer.js';

export const HANDLERS = { CloseModal, IfButton, InvButtonD, InvButton, MoveClick, OpHeld, OpHeldT, OpHeldU, OpLoc, OpLocT, OpLocU, OpNpc, OpNpcT, OpNpcU, OpObj, OpObjT, OpObjU, OpPlayer, OpPlayerT, OpPlayerU, ResumePauseButton, ResumePCountDialog };
export type Packet = keyof typeof HANDLERS;

/** Hands a packet to the server as if this player's client had sent it. The fields are those of the class in src/network/game/client/model. */
export function send(p: NetworkPlayer, kind: Packet, fields: Record<string, unknown> = {}): boolean {
    return new (HANDLERS[kind] as any)().handle(fields, p);
}
