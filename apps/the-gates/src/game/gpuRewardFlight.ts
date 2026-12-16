import { Container, Graphics, NineSliceSprite, Sprite, type Texture } from 'pixi.js';
import type { GpuEngine } from './gpuRenderer';
import { PLAQUE_TEXT_FIT, PLAQUE_TEXT_MAX_WIDTH, rewardVisual, rewardMotion } from './rewardVisual';
import { drawRewardBadge, RewardLabel } from './gpuRewardBadge';
import { MULT_PLAQUE_SLICE, multRingBox } from './multiplierRing';
import {
	deliveryTargets,
	rewardFlight,
	rewardFlightPoint,
	type RewardDelivery,
} from './rewardDelivery';
/** Retained reward labels + arrival rings on the existing canvas; no independent clock. */
export function createRewardFlight(
	engine: GpuEngine,
	parent: Container,
	arrive: (id: string, index: number) => void,
	wildTexture: Texture,
	plaqueTexture?: Texture,
) {
	const root = new Container(),
		rings = new Graphics();
	parent.addChild(root);
	root.addChild(rings);
	let id = '',
		labels: Container[] = [];
	const clear = () => {
		for (const label of labels) {
			root.removeChild(label);
			label.destroy({ children: true });
		}
		labels = [];
		rings.clear();
	};
	return {
		draw(
			delivery: RewardDelivery | null,
			text: string,
			now: number,
			scale: number,
			reduced: boolean,
		) {
			if (!delivery) {
				root.visible = false;
				return;
			}
			root.visible = true;
			if (id !== delivery.id) {
				clear();
				id = delivery.id;
				labels = deliveryTargets(delivery).map(() => {
					if (delivery.reward.kind === 'stickyWild') {
						const symbol = new Container(),
							tile = new Sprite(wildTexture);
						tile.anchor.set(0.5);
						tile.width = 134;
						tile.height = (134 * 180) / 220;
						symbol.addChild(tile);
						root.addChild(symbol);
						return symbol;
					}
					const visual = rewardVisual(delivery.reward),
						group = new Container(),
						badge = new Graphics(),
						label = new RewardLabel(text);
					label.setColors(visual.fill, visual.accent);
					const bounds = label.getLocalBounds();
					drawRewardBadge(badge, visual, bounds.width, bounds.height);
					group.addChild(badge);
					if (visual.badge === 'rounded' && plaqueTexture) {
						// The portal's plaque (Figma 11901:24242), sized as it sits in the portal.
						const box = multRingBox('plaque'),
							k = box.width / plaqueTexture.width,
							plaque = new NineSliceSprite({
								texture: plaqueTexture,
								leftWidth: MULT_PLAQUE_SLICE,
								rightWidth: MULT_PLAQUE_SLICE,
								topHeight: MULT_PLAQUE_SLICE,
								bottomHeight: MULT_PLAQUE_SLICE,
							}),
							fit = Math.min(PLAQUE_TEXT_FIT, PLAQUE_TEXT_MAX_WIDTH / Math.max(1, bounds.width)),
							w = Math.max(box.width, bounds.width * fit + 34) / k;
						plaque.width = w;
						plaque.height = plaqueTexture.height;
						plaque.pivot.set(w / 2, plaqueTexture.height / 2);
						plaque.scale.set(k / fit);
						group.addChild(plaque);
					}
					group.addChild(label);
					root.addChild(group);
					return group;
				});
			}
			rings.clear();
			const age = (now - delivery.startedAt) * (delivery.speedFactor ?? 1);
			const visual = rewardVisual(delivery.reward);
			deliveryTargets(delivery).forEach((key, index) => {
				const flight = rewardFlight(age, index, reduced),
					label = labels[index],
					target = engine.rewardTargets.get(key);
				label.visible = flight.started && !flight.arrived && !!target && !reduced;
				if (!target) return;
				const from = { x: engine.app.screen.width / 2, y: engine.app.screen.height / 2 },
					p = rewardFlightPoint(from, target, flight.progress);
				const bounds = label.getLocalBounds(),
					start = scale * Math.min(1, 185 / Math.max(1, bounds.width)),
					end = Math.min(
						(target.width * 0.85) / Math.max(1, bounds.width),
						(target.height * 0.8) / Math.max(1, bounds.height),
					);
				label.position.set(p.x, p.y);
				label.scale.set(start + (end - start) * flight.progress);
				label.rotation = visual.badge
					? rewardMotion(delivery.reward.kind, age, flight.progress, reduced).flightRotation
					: reduced
						? 0
						: Math.sin(flight.progress * Math.PI) * 0.15 * (index % 2 ? -1 : 1);
				if (flight.arrived) {
					if (!delivery.arrived.includes(index)) arrive(delivery.id, index);
					if (flight.pulse < 1) {
						const pulse = flight.pulse,
							alpha = (1 - pulse) * 0.95,
							radius =
								Math.max(12, Math.min(target.width, target.height) * 0.65) * (1 + pulse * 0.8);
						rings
							.circle(target.x, target.y, radius)
							.stroke({ color: visual.accent, width: Math.max(2, radius * 0.06), alpha });
						if (!reduced)
							for (let ray = 0; ray < 6; ray++) {
								const angle = (ray * Math.PI) / 3,
									distance = radius * (1.15 + pulse * 0.4);
								rings
									.moveTo(
										target.x + Math.cos(angle) * distance,
										target.y + Math.sin(angle) * distance,
									)
									.lineTo(
										target.x + Math.cos(angle) * (distance + 8 * (1 - pulse)),
										target.y + Math.sin(angle) * (distance + 8 * (1 - pulse)),
									)
									.stroke({ color: 0xfff7bb, width: 2, alpha });
							}
					}
				}
			});
		},
		destroy() {
			clear();
			root.destroy({ children: true });
		},
	};
}
