/** Native Figma art. Runtime values remain supplied by the verified event stream. */
import type { SymbolName } from './contract';
export const ART_ROOT = './assets/the-gates/art/';
export const UI_ART_ROOT = './assets/the-gates/ui/';
export const MOTION_ROOT = `${ART_ROOT}animations/`;
export type ArtTier = 'normal' | 'super' | 'hidden';
export const artTier = (tier: string | null | undefined): ArtTier =>
	tier === 'super' || tier === 'hidden' ? tier : 'normal';
export const PORTRAIT_ART_ROOT = './assets/the-gates/portrait/';

export const BASE_GATE_ROOT = './assets/the-gates/gates-base/';

/** Base/Chance/Feature share blue-gold portals; bonus tiers retain their own palettes. */
export const portalTier = (tier: string | null | undefined): 'base' | ArtTier =>
	tier == null ? 'base' : artTier(tier);

/**
 * 2026-12-07 restyle (Figma XnhcL9KfnIfkShPq3yF1EK: symbols v4 11696:20401, Key v2 11749:23541,
 * Wild v2 11751:23541, base game v2 11696:20344). Each symbol is a complete 220x180 tile: art on
 * its own rounded card. The board draws card + symbol as separate layers (SYMBOL_CARDS +
 * SYMBOL_ICONS); only the loading warm-up (Amber) and the gate Wild still use a full tile, so only those two
 * ship; all 12 Figma tiles live in tools/restyle/source/symbols. Literal paths for the packager.
 */
export const SYMBOL_TILES = {
	AMBER_GEM: './assets/the-gates/restyle/symbols/amber.webp',
	WILD: './assets/the-gates/restyle/symbols/wild.webp',
} as const;
/**
 * The designer's card-less symbols (Figma 11856:23628 'Symbols v6', user 2026-12-11; 440x360
 * transparent WebP downscaled from the designer-framed originals in tools/restyle/source/icons-v6 by
 * tools/restyle/build-icons-v6.py): the board's symbol layer and the DOM menus (paytable, buy
 * confirmations).
 */
export const SYMBOL_ICONS: Record<SymbolName, string> = {
	AMBER_GEM: './assets/the-gates/restyle/icons/amber.webp',
	GREEN_GEM: './assets/the-gates/restyle/icons/emerald.webp',
	PURPLE_GEM: './assets/the-gates/restyle/icons/amethyst.webp',
	RED_GEM: './assets/the-gates/restyle/icons/ruby.webp',
	BLUE_GEM: './assets/the-gates/restyle/icons/lapis.webp',
	SACRED_EYE: './assets/the-gates/restyle/icons/eye.webp',
	RUNE_CHALICE: './assets/the-gates/restyle/icons/ankh.webp',
	SUN_MEDALLION: './assets/the-gates/restyle/icons/sun.webp',
	GUARDIAN_MASK: './assets/the-gates/restyle/icons/scarab.webp',
	CRYSTAL_ORB: './assets/the-gates/restyle/icons/fireorb.webp',
	KEY: './assets/the-gates/restyle/icons/key.webp',
	WILD: './assets/the-gates/restyle/icons/wild.webp',
};
/**
 * Each tile's card on its own (440x360), built by tools/restyle/build-symbol-cards.py: the board
 * draws it under the symbol so the symbol can move without its card.
 */
export const SYMBOL_CARDS: Record<SymbolName, string> = {
	AMBER_GEM: './assets/the-gates/restyle/cards/amber.webp',
	GREEN_GEM: './assets/the-gates/restyle/cards/emerald.webp',
	PURPLE_GEM: './assets/the-gates/restyle/cards/amethyst.webp',
	RED_GEM: './assets/the-gates/restyle/cards/ruby.webp',
	BLUE_GEM: './assets/the-gates/restyle/cards/lapis.webp',
	SACRED_EYE: './assets/the-gates/restyle/cards/eye.webp',
	RUNE_CHALICE: './assets/the-gates/restyle/cards/ankh.webp',
	SUN_MEDALLION: './assets/the-gates/restyle/cards/sun.webp',
	GUARDIAN_MASK: './assets/the-gates/restyle/cards/scarab.webp',
	CRYSTAL_ORB: './assets/the-gates/restyle/cards/fireorb.webp',
	KEY: './assets/the-gates/restyle/cards/key.webp',
	WILD: './assets/the-gates/restyle/cards/wild.webp',
};
/** Tile card size in design units; every symbol file is this aspect (1x or 2x). */
export const SYMBOL_TILE_SIZE = { width: 220, height: 180 } as const;
// v2 (user 2026-12-10): the sunset terrace, built by tools/restyle/build-base-background.py.
export const BASE_BACKGROUND = './assets/the-gates/restyle/base-background-v2.jpg';
export const PORTRAIT_BASE_BACKGROUND = './assets/the-gates/portrait/base-background-v2.webp';
// v3 (user 2026-12-11, Figma 11992:6133): fitted to v2's opening by tools/restyle/build-board-frame-v3.py.
export const BOARD_FRAME = './assets/the-gates/restyle/board-frame-v3.webp';
/**
 * Board v2 (Figma 11869:52608): the side panels are frame_1 instances (the dialog rim, tinted
 * #EBBC54), the tumble pips the gem-in-ring badges.
 */
export const STAT_PANEL = './assets/the-gates/dialog/frame-1-gold.webp';
export const PIP_ON = './assets/the-gates/restyle/pip-on-v2.png';
export const PIP_OFF = './assets/the-gates/restyle/pip-off-v2.png';

// The Press Play bar's glyphs, shared with Blob Split / Forest Gang. Literal paths: the asset
// packager (tools/package-assets.mjs) keeps only files it can read straight out of the source.
export const BAR = {
	menu: './assets/the-gates/bar/menu.svg',
	spin: './assets/the-gates/bar/spin.svg',
	auto: './assets/the-gates/bar/auto.svg',
	arrow: './assets/the-gates/bar/arrow.svg',
	bonusMark: './assets/the-gates/bar/bonus-mark.svg',
	turboOff: './assets/the-gates/bar/turbo-off.svg',
	turbo: './assets/the-gates/bar/turbo.svg',
	turboSuper: './assets/the-gates/bar/turbo-super.svg',
	minus: './assets/the-gates/bar/minus.svg',
	plus: './assets/the-gates/bar/plus.svg',
} as const;
