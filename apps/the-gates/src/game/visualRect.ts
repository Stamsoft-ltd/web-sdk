/**
 * Where an element really is on screen, in viewport px, whatever the CSS `zoom` around it.
 *
 * The game stage is fitted to the window with CSS `zoom`. Chrome (standardised zoom) returns
 * getBoundingClientRect() in visual px; Safari 26 still returns it in the zoomed element's own
 * un-zoomed px (measured 2026-12-10: the 1200-wide stage at zoom 1.1667 reported 1200 wide, top
 * 17.4 for a visual 20.3). Pixi draws in viewport px, so on Safari every board/panel/caption
 * position was off by the zoom: the tumble caption sank behind the bar in a smaller window
 * (user report 2026-12-10).
 */
let scaled: boolean | undefined;

/** Does this engine already apply CSS zoom to getBoundingClientRect()? Probed once. */
function rectsIncludeZoom() {
	if (scaled !== undefined) return scaled;
	const probe = document.createElement('div');
	probe.style.cssText =
		'position:absolute;left:0;top:0;width:10px;height:10px;zoom:2;visibility:hidden;pointer-events:none';
	document.body.appendChild(probe);
	scaled = probe.getBoundingClientRect().width > 15;
	probe.remove();
	return scaled;
}

/** Product of every CSS zoom from the element up to the root (the element's own included). */
function zoomOf(element: Element) {
	let zoom = 1;
	for (let node: Element | null = element; node; node = node.parentElement) {
		const value = parseFloat(getComputedStyle(node).zoom);
		if (Number.isFinite(value) && value > 0) zoom *= value;
	}
	return zoom;
}

export function visualRect(element: Element): DOMRect {
	const rect = element.getBoundingClientRect();
	if (rectsIncludeZoom()) return rect;
	const zoom = zoomOf(element);
	if (Math.abs(zoom - 1) < 1e-4) return rect;
	return new DOMRect(rect.x * zoom, rect.y * zoom, rect.width * zoom, rect.height * zoom);
}
