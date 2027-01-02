// ActionExecutor.ts - Executes bot actions by calling client methods
// Maps BotAction types to actual game client operations

import type { Client, ClientActionResult } from '#/client/Client.js';
import type { BotAction, NearbyLoc, GroundItem } from './types.js';
import { getDialogPageId } from './dialog-page.js';

export interface ActionResult {
    success: boolean;
    message: string;
    data?: any;  // Optional data payload for scan results
    /** Stage reached by this primitive action. Success here means dispatched, not effect-complete. */
    phase?: 'validation' | 'routing' | 'dispatch' | 'observation' | 'completion';
    /** Stable failure category suitable for retry decisions. */
    reason?: string;
}

export type ActionResultOrPromise = ActionResult | Promise<ActionResult>;

// Interface for on-demand scanning and component discovery (provided by StateCollector)
export interface ScanProvider {
    scanNearbyLocs(radius?: number): NearbyLoc[];
    scanGroundItems(radius?: number): GroundItem[];
    getPrayerComponentId(prayerIndex: number): number;
}

export class ActionExecutor {
    private client: Client;
    private scanProvider: ScanProvider | null = null;
    /** Last warn time per target - see warnUnreachable. */
    private routeFailureWarnings = new Map<string, number>();
    private static readonly ROUTE_WARN_INTERVAL_MS = 10_000;

    constructor(client: Client) {
        this.client = client;
    }

    setScanProvider(provider: ScanProvider): void {
        this.scanProvider = provider;
    }

    execute(action: BotAction): ActionResultOrPromise {
        try {
            switch (action.type) {
                case 'none':
                    return { success: true, message: 'No action' };

                case 'wait':
                    return { success: true, message: `Waiting ${action.ticks || 1} ticks` };

                case 'walkTo': {
                    // walkTo already sets its own cross visual via projectTileToScreen
                    const walk = this.client.walkTo(action.x, action.z, action.running ?? true);
                    if (!walk.moved) {
                        return walk.outOfRange
                            ? { success: false, message: `(${action.x}, ${action.z}) is outside the current build area and no path leads toward its edge`, phase: 'validation', reason: 'out_of_range' }
                            : { success: false, message: 'Failed to walk', phase: 'validation', reason: 'client_rejected' };
                    }
                    if (walk.outOfRange) {
                        return {
                            success: true,
                            message: `Walking toward (${action.x}, ${action.z}) - outside the current build area, this is a leg to the scene edge`,
                            phase: 'dispatch',
                            data: { outOfRange: true }
                        };
                    }
                    return { success: true, message: `Walking to (${action.x}, ${action.z})`, phase: 'dispatch' };
                }

                case 'talkToNpc': {
                    const result = this.wrapClientAction(
                        this.client.talkToNpc(action.npcIndex),
                        `Talking to NPC #${action.npcIndex}`,
                        'Failed to talk to NPC'
                    );
                    if (result.success) this.showNpcClickVisual(action.npcIndex);
                    return result;
                }

                case 'interactNpc': {
                    const result = this.wrapClientAction(
                        this.client.interactNpc(action.npcIndex, action.optionIndex),
                        `Interacting with NPC #${action.npcIndex}`,
                        'Failed to interact with NPC'
                    );
                    if (result.success) this.showNpcClickVisual(action.npcIndex);
                    return result;
                }

                case 'interactPlayer': {
                    const result = this.wrapClientAction(
                        this.client.interactPlayer(action.playerIndex, action.optionIndex, action.approach !== false),
                        `Interacting with player #${action.playerIndex}`,
                        'Failed to interact with player'
                    );
                    if (result.success) this.showPlayerClickVisual(action.playerIndex);
                    return result;
                }

                case 'interactLoc': {
                    const result = this.wrapClientAction(
                        this.client.interactLoc(action.x, action.z, action.locId, action.optionIndex),
                        `Interacting with loc ${action.locId}`,
                        'Failed to interact with location'
                    );
                    if (result.success) this.showTileClickVisual(action.x, action.z);
                    return result;
                }

                case 'useInventoryItem':
                    return this.wrapBool(
                        action.interfaceId !== undefined
                            ? this.client.useInventoryItem(action.slot, action.optionIndex, action.interfaceId)
                            : this.client.useInventoryItem(action.slot, action.optionIndex),
                        `Using inventory slot ${action.slot}`,
                        'Failed to use inventory item'
                    );

                case 'dropItem':
                    return this.wrapBool(
                        this.client.dropInventoryItem(action.slot),
                        `Dropping item at slot ${action.slot}`,
                        'Failed to drop item'
                    );

                case 'pickupItem': {
                    const result = this.wrapClientAction(
                        this.client.pickupGroundItem(action.x, action.z, action.itemId),
                        `Picking up item ${action.itemId}`,
                        'Failed to pickup item'
                    );
                    if (result.success) this.showTileClickVisual(action.x, action.z);
                    return result;
                }

                case 'clickDialogOption': {
                    if (action.guard !== undefined) {
                        const { pageId, componentId } = action.guard;
                        // Validate and dispatch synchronously: no packet can change
                        // the dialogue between this check and the actual click.
                        if (typeof pageId !== 'string' || getDialogPageId(this.client) !== pageId ||
                            !this.client.getDialogOptions().some(option =>
                                option.componentId === componentId && option.index === action.optionIndex)) {
                            return {
                                success: false,
                                phase: 'validation',
                                reason: 'stale_dialog',
                                message: 'Dialogue changed before the click; read fresh state and choose again'
                            };
                        }
                    }
                    return this.wrapBool(
                        this.client.clickDialogOption(action.optionIndex),
                        `Clicked dialog option ${action.optionIndex}`,
                        'Failed to click dialog option'
                    );
                }

                case 'searchGE':
                    return this.wrapBool(this.client.searchGE(action.query), 'GE search dispatched', 'Open the GE catalogue before searching');

                case 'clickComponent':
                    // IF_BUTTON packet - for simple buttons, spellcasting, etc.
                    return this.wrapBool(
                        this.client.clickComponent(action.componentId),
                        `Clicked component ${action.componentId}`,
                        'Failed to click component'
                    );

                case 'clickComponentWithOption':
                    // INV_BUTTON packet - for components with inventory operations (smithing, crafting, etc.)
                    return this.wrapBool(
                        this.client.clickInterfaceIop(action.componentId, action.optionIndex, action.slot ?? 0),
                        `Clicked component ${action.componentId} option ${action.optionIndex} slot ${action.slot ?? 0}`,
                        'Failed to click component with option'
                    );

                case 'useItemOnItem':
                    return this.wrapBool(
                        this.client.useItemOnItem(action.sourceSlot, action.targetSlot),
                        `Using slot ${action.sourceSlot} on ${action.targetSlot}`,
                        'Failed to use item on item'
                    );

                case 'useItemOnLoc': {
                    const result = this.wrapClientAction(
                        this.client.useItemOnLoc(action.itemSlot, action.x, action.z, action.locId),
                        `Using item on location`,
                        'Failed to use item on location'
                    );
                    if (result.success) this.showTileClickVisual(action.x, action.z);
                    return result;
                }

                case 'useItemOnNpc': {
                    const result = this.wrapClientAction(
                        this.client.useItemOnNpc(action.itemSlot, action.npcIndex),
                        `Using item on NPC #${action.npcIndex}`,
                        'Failed to use item on NPC'
                    );
                    if (result.success) this.showNpcClickVisual(action.npcIndex);
                    return result;
                }

                case 'useEquipmentItem':
                    // Use INV_BUTTON for equipment (not OPHELD) - triggers inv_button1 script for unequip
                    return this.wrapBool(
                        this.client.clickEquipmentSlot(action.slot, action.optionIndex),
                        `Using equipment slot ${action.slot}`,
                        'Failed to use equipment item'
                    );

                case 'shopBuy':
                    return this.wrapBool(
                        this.client.shopBuy(action.slot, action.amount),
                        `Buying from slot ${action.slot}`,
                        'Failed to buy from shop'
                    );

                case 'shopSell':
                    return this.wrapBool(
                        this.client.shopSell(action.slot, action.amount),
                        `Selling from slot ${action.slot}`,
                        'Failed to sell to shop'
                    );

                case 'closeShop':
                    return this.wrapBool(
                        this.client.closeShop(),
                        'Closed shop',
                        'Failed to close shop'
                    );

                case 'closeModal':
                    return this.wrapBool(
                        this.client.closeBotModal(),
                        'Closed modal',
                        'Failed to close modal'
                    );

                case 'setCombatStyle':
                    return this.wrapBool(
                        this.client.setCombatStyle(action.style),
                        `Set combat style to ${action.style}`,
                        'Failed to set combat style'
                    );

                case 'setSpecialAttack':
                    return this.client.setSpecialAttack(action.on);

                case 'spellOnNpc': {
                    const result = this.wrapClientAction(
                        this.client.spellOnNpc(action.npcIndex, action.spellComponent),
                        `Casting spell on NPC #${action.npcIndex}`,
                        'Failed to cast spell on NPC'
                    );
                    if (result.success) this.showNpcClickVisual(action.npcIndex);
                    return result;
                }

                case 'spellOnPlayer': {
                    const result = this.wrapClientAction(
                        this.client.spellOnPlayer(action.playerIndex, action.spellComponent),
                        `Casting spell on player #${action.playerIndex}`,
                        'Failed to cast spell on player'
                    );
                    if (result.success) this.showPlayerClickVisual(action.playerIndex);
                    return result;
                }

                case 'spellOnItem':
                    return this.wrapBool(
                        this.client.spellOnItem(action.slot, action.spellComponent),
                        `Casting spell on item slot ${action.slot}`,
                        'Failed to cast spell on item'
                    );

                case 'spellOnGroundItem':
                    return this.wrapClientAction(
                        this.client.spellOnGroundItem(action.x, action.z, action.itemId, action.spellComponent),
                        `Casting spell on ground item ${action.itemId} at (${action.x}, ${action.z})`,
                        'Failed to cast spell on ground item'
                    );

                case 'spellOnLoc': {
                    const result = this.wrapClientAction(
                        this.client.spellOnLoc(action.x, action.z, action.locId, action.spellComponent),
                        `Casting spell on loc ${action.locId} at (${action.x}, ${action.z})`,
                        'Failed to cast spell on location'
                    );
                    if (result.success) this.showTileClickVisual(action.x, action.z);
                    return result;
                }

                case 'setTab':
                    return this.wrapBool(
                        this.client.setTab(action.tabIndex),
                        `Switched to tab ${action.tabIndex}`,
                        'Failed to switch tab'
                    );

                case 'bankDeposit': {
                    const needsCountDialog = action.amount !== 1 && action.amount !== 5 && action.amount !== 10 && action.amount !== -1 && action.amount < 2147483647;
                    const depositOk = this.client.bankDeposit(action.slot, action.amount);
                    if (!depositOk) return { success: false, message: 'Failed to deposit' };
                    if (needsCountDialog) {
                        return this.waitForCountDialogAndSubmit(action.amount, `Depositing ${action.amount} from slot ${action.slot}`);
                    }
                    return { success: true, message: `Depositing from slot ${action.slot}` };
                }

                case 'bankWithdraw': {
                    const needsCountDialog = action.amount !== 1 && action.amount !== 5 && action.amount !== 10 && action.amount !== -1 && action.amount < 2147483647;
                    const withdrawOk = this.client.bankWithdraw(action.slot, action.amount);
                    if (!withdrawOk) return { success: false, message: 'Failed to withdraw' };
                    if (needsCountDialog) {
                        return this.waitForCountDialogAndSubmit(action.amount, `Withdrawing ${action.amount} from slot ${action.slot}`);
                    }
                    return { success: true, message: `Withdrawing from slot ${action.slot}` };
                }

                case 'submitCountDialog':
                    return this.waitForCountDialogAndSubmit(action.value, `Submitted ${action.value} to count dialog`);

                case 'acceptCharacterDesign':
                    // TODO: Should be parameterized as (gender, kits[7], colours[5])
                    // Currently uses hidden client state
                    return this.wrapBool(
                        this.client.acceptCharacterDesign(),
                        'Character design accepted',
                        'Failed to accept character design'
                    );

                case 'randomizeCharacterDesign':
                    return this.wrapBool(
                        this.client.randomizeCharacterDesign(),
                        'Character design randomized',
                        'Failed to randomize character design'
                    );

                case 'interactGroundItem': {
                    const result = this.wrapClientAction(
                        this.client.interactGroundItem(action.x, action.z, action.itemId, action.optionIndex),
                        `Interacting with ground item ${action.itemId}`,
                        'Failed to interact with ground item'
                    );
                    if (result.success) this.showTileClickVisual(action.x, action.z);
                    return result;
                }

                case 'say': {
                    const say = this.client.say(action.message);
                    if (!say.ok) {
                        return { success: false, message: 'Failed to send message' };
                    }
                    let message = `Said: ${say.finalText}`;
                    if (say.truncated) message += ` (truncated to ${this.client.getMaxMessageLength()} chars)`;
                    if (say.filtered) message += ' (word-filtered)';
                    return {
                        success: true,
                        message,
                        data: {
                            sent: true,
                            truncated: say.truncated,
                            filtered: say.filtered,
                            finalText: say.finalText
                        }
                    };
                }

                case 'addIgnore': {
                    const res = this.client.addIgnorePlayer(action.targetName);
                    return res.ok
                        ? { success: true, message: res.message, phase: 'dispatch' }
                        : { success: false, message: res.message, reason: 'invalid_target' };
                }

                case 'removeIgnore': {
                    const res = this.client.removeIgnorePlayer(action.targetName);
                    return res.ok
                        ? { success: true, message: res.message, phase: 'dispatch' }
                        : { success: false, message: res.message, reason: 'invalid_target' };
                }

                case 'privateMessage': {
                    const pm = this.client.sendPrivateMessage(action.targetName, action.message);
                    if (!pm.ok) {
                        return { success: false, message: `Failed to send PM to ${action.targetName}` };
                    }
                    let message = `PM to ${action.targetName}: ${pm.finalText}`;
                    if (pm.truncated) message += ` (truncated to ${this.client.getMaxMessageLength()} chars)`;
                    if (pm.filtered) message += ' (word-filtered)';
                    return {
                        success: true,
                        message,
                        data: {
                            sent: true,
                            truncated: pm.truncated,
                            filtered: pm.filtered,
                            finalText: pm.finalText
                        }
                    };
                }

                case 'scanNearbyLocs':
                    if (!this.scanProvider) {
                        return { success: false, message: 'No scan provider available' };
                    }
                    return {
                        success: true,
                        message: `Scanned nearby locations`,
                        data: this.scanProvider.scanNearbyLocs(action.radius)
                    };

                case 'scanGroundItems':
                    if (!this.scanProvider) {
                        return { success: false, message: 'No scan provider available' };
                    }
                    return {
                        success: true,
                        message: `Scanned ground items`,
                        data: this.scanProvider.scanGroundItems(action.radius)
                    };

                case 'togglePrayer': {
                    if (!this.scanProvider) {
                        return { success: false, message: 'No scan provider available' };
                    }
                    if (action.prayerIndex < 0 || action.prayerIndex > 14) {
                        return { success: false, message: `Invalid prayer index: ${action.prayerIndex}` };
                    }
                    const componentId = this.scanProvider.getPrayerComponentId(action.prayerIndex);
                    if (componentId === -1) {
                        return { success: false, message: `Prayer component not found for index ${action.prayerIndex}` };
                    }
                    return this.wrapBool(
                        this.client.clickComponent(componentId),
                        `Toggled prayer ${action.prayerIndex}`,
                        `Failed to toggle prayer ${action.prayerIndex}`
                    );
                }

                default:
                    return { success: false, message: `Unknown action type: ${(action as any).type}` };
            }
        } catch (e) {
            return { success: false, message: `Error: ${e}` };
        }
    }

    // Helper to wrap boolean client methods
    private wrapBool(result: boolean, successMsg: string, failMsg: string): ActionResult {
        return result
            ? { success: true, message: successMsg, phase: 'dispatch' }
            : { success: false, message: failMsg, phase: 'validation', reason: 'client_rejected' };
    }

    private wrapClientAction(result: ClientActionResult, successMsg: string, failMsg: string): ActionResult {
        if (result.success) {
            // routed:false = the op dispatched without a client route (ap-range
            // attempt); the server owns the reach check from here. Surface it
            // so callers can still blacklist genuinely unreachable targets.
            if (result.routed === false) {
                this.warnUnreachable(successMsg);
                return { success: true, message: `${successMsg} (unrouted - ap-range attempt)`, phase: 'dispatch', data: { routed: false } };
            }
            return { success: true, message: successMsg, phase: 'dispatch' };
        }
        if (result.reason === 'cant_reach') {
            this.warnUnreachable(successMsg);
        }
        return {
            success: false,
            message: `${failMsg}: ${result.reason}`,
            phase: result.reason === 'cant_reach' ? 'routing' : 'validation',
            reason: result.reason
        };
    }

    /**
     * Leave a trace when a route fails, because nothing else does: no packet is
     * sent, so there is no game message and no error, and a loop that discards
     * this ActionResult just looks like it is thinking. Rate limited per target
     * so a tight retry loop doesn't bury the console.
     */
    private warnUnreachable(target: string): void {
        const now = Date.now();
        const last = this.routeFailureWarnings.get(target) ?? 0;
        if (now - last < ActionExecutor.ROUTE_WARN_INTERVAL_MS) {
            return;
        }

        if (this.routeFailureWarnings.size > 64) {
            for (const [key, when] of this.routeFailureWarnings) {
                if (now - when >= ActionExecutor.ROUTE_WARN_INTERVAL_MS) this.routeFailureWarnings.delete(key);
            }
        }
        this.routeFailureWarnings.set(target, now);

        console.warn(`[bot] cant_reach: ${target} - no route, so nothing was sent and the server will not reply. Prefer a target whose \`reachable\` flag is true.`);
    }

    // Show red click cross at an NPC's screen position
    private showNpcClickVisual(npcIndex: number): void {
        const pos = this.client.projectNpcToScreen(npcIndex);
        if (pos) {
            this.client.setBotClickVisual(pos.x, pos.y, 2);
        }
    }

    // Show red click cross at a player's screen position
    private showPlayerClickVisual(playerIndex: number): void {
        const pos = this.client.projectPlayerToScreen(playerIndex);
        if (pos) {
            this.client.setBotClickVisual(pos.x, pos.y, 2);
        }
    }

    // Show red click cross at a world tile's screen position
    private showTileClickVisual(worldX: number, worldZ: number): void {
        const pos = this.client.projectTileToScreen(worldX, worldZ);
        if (pos) {
            this.client.setBotClickVisual(pos.x, pos.y, 2);
        }
    }

    // Wait for the server to open the count dialog (P_COUNTDIALOG), then submit the value
    private async waitForCountDialogAndSubmit(amount: number, successMsg: string): Promise<ActionResult> {
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
            if (this.client.isChatBackInputOpen()) {
                const ok = this.client.submitCountDialog(amount);
                if (ok) {
                    return { success: true, message: successMsg };
                }
                return { success: false, message: 'Failed to submit count dialog' };
            }
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        return { success: false, message: 'Timeout waiting for count dialog' };
    }
}

// Format action for display in logs
export function formatAction(action: BotAction): string {
    switch (action.type) {
        case 'walkTo': return `Walk to (${action.x}, ${action.z})`;
        case 'interactNpc': return `Interact NPC #${action.npcIndex} opt ${action.optionIndex}`;
        case 'interactPlayer': return `Interact player #${action.playerIndex} opt ${action.optionIndex}`;
        case 'talkToNpc': return `Talk to NPC #${action.npcIndex}`;
        case 'interactLoc': return `Interact loc ${action.locId} at (${action.x}, ${action.z})`;
        case 'useInventoryItem': return `Use inv slot ${action.slot} opt ${action.optionIndex}`;
        case 'dropItem': return `Drop slot ${action.slot}`;
        case 'pickupItem': return `Pickup item ${action.itemId} at (${action.x}, ${action.z})`;
        case 'interactGroundItem': return `Interact ground item ${action.itemId} at (${action.x}, ${action.z})`;
        case 'clickDialogOption': return `Dialog option ${action.optionIndex}`;
        case 'clickComponent': return `Click component ${action.componentId}`;
        case 'setSpecialAttack': return `Special attack ${action.on ? 'on' : 'off'}`;
        case 'clickComponentWithOption': return `Click component ${action.componentId} option ${action.optionIndex}`;
        case 'useItemOnItem': return `Use slot ${action.sourceSlot} on ${action.targetSlot}`;
        case 'useItemOnNpc': return `Use slot ${action.itemSlot} on NPC #${action.npcIndex}`;
        case 'spellOnNpc': return `Cast ${action.spellComponent} on NPC #${action.npcIndex}`;
        case 'spellOnPlayer': return `Cast ${action.spellComponent} on player #${action.playerIndex}`;
        case 'spellOnLoc': return `Cast ${action.spellComponent} on loc ${action.locId} at (${action.x}, ${action.z})`;
        case 'shopBuy': return `Buy slot ${action.slot} x${action.amount}`;
        case 'shopSell': return `Sell slot ${action.slot} x${action.amount}`;
        case 'wait': return `Wait ${action.ticks || 1} ticks`;
        case 'acceptCharacterDesign': return 'Accept character design';
        case 'randomizeCharacterDesign': return 'Randomize character design';
        case 'say': return `Say: ${action.message}`;
        case 'privateMessage': return `PM ${action.targetName}: ${action.message}`;
        case 'addIgnore': return `Ignore ${action.targetName}`;
        case 'removeIgnore': return `Unignore ${action.targetName}`;
        case 'togglePrayer': return `Toggle prayer ${action.prayerIndex}`;
        default: return action.type;
    }
}
