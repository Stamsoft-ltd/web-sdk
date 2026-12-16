/**
 * Board removal portal (user 2026-12-09: "use the old one just restyle it in the new style"):
 * the old swirl, recoloured to the v6 multiplier palette (board-portal/vortex.webp, built by
 * tools/restyle/build-board-vortex.py), inside the v6 gold ring, gems and sparkles (Figma
 * 11901:24243). No plaque or value text: those belong to gate awards.
 *
 * The layers ride the rig's own slots, so the old removal animation still drives them: the swirl
 * on `portal-vortex` (it spins with the swirl bone, as before), ring + gems + sparkles on
 * `portal-rim` (wobble, open/close scale and slot alpha). The rig's own attachments in those
 * slots are made transparent.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { multRingBox, type BoardPortalLayer } from './multiplierRing';
export { BOARD_PORTAL_FILES, BOARD_PORTAL_ORDER } from './multiplierRing';
import type { GpuPose } from './gpuRenderer';

/** multRingBox is in gate-rig units (lifebuoy 340 wide); the symbol rigs' lifebuoy is 128. */
export const BOARD_PORTAL_SCALE = 128 / 340;
export const BOARD_PORTAL_SLOTS = {
	'portal-vortex': ['vortex'],
	'portal-rim': ['ring', 'gems', 'sparkles'],
} as const satisfies Record<string, readonly BoardPortalLayer[]>;

function layerGroup(names: readonly BoardPortalLayer[], textures: Record<BoardPortalLayer, Texture>) {
	const holder = new Container(),
		art = new Container();
	for (const name of names) {
		const box = multRingBox(name === 'vortex' ? 'disc' : name),
			sprite = new Sprite(textures[name]);
		sprite.anchor.set(0.5);
		sprite.position.set(box.x, box.y);
		sprite.width = box.width;
		sprite.height = box.height;
		art.addChild(sprite);
	}
	// Skeleton space is y-up.
	art.scale.set(BOARD_PORTAL_SCALE, -BOARD_PORTAL_SCALE);
	holder.addChild(art);
	return holder;
}

/** Attach the v6 portal to a symbol pose. Returns false for rigs without portal slots (WILD). */
export function attachBoardPortal(pose: GpuPose, textures: Record<BoardPortalLayer, Texture>) {
	const skeleton = pose.actor.skeleton;
	let attached = false;
	for (const [slotName, names] of Object.entries(BOARD_PORTAL_SLOTS)) {
		const slot = skeleton.findSlot(slotName);
		if (!slot) continue;
		const old = skeleton.getAttachment(slot.data.index, slotName) as { color?: { a: number } } | null;
		if (old?.color) old.color.a = 0;
		pose.view.addSlotObject(slotName, layerGroup(names, textures));
		attached = true;
	}
	return attached;
}
