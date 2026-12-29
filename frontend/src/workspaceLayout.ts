import type { Preferences } from "./workspace";
export function workspaceLayout(
  p: Preferences,
  width: number,
  height: number,
  focus: boolean,
) {
  const leftActive = p.leftVisible && !p.leftCollapsed && !focus;
  const rightActive = p.rightVisible && !p.rightCollapsed && !focus;
  const collapsed =
    (p.leftVisible && p.leftCollapsed && !focus ? 34 : 0) +
    (p.rightVisible && p.rightCollapsed && !focus ? 34 : 0);
  const rail = p.toolsVisible && !focus ? 49 : 0;
  const separators = (Number(leftActive) + Number(rightActive)) * 5;
  const minimum = (leftActive ? 160 : 0) + (rightActive ? 230 : 0);
  // Keep usable artwork space rather than allowing fixed-size sidebars to
  // consume it. Narrow web layouts use the same minimum widths as overlays.
  const reserve = Math.min(240, Math.max(120, Math.floor(width * 0.27)));
  const budget = Math.max(
    minimum,
    width - rail - collapsed - separators - reserve,
  );
  let left = leftActive ? Math.min(520, Math.max(160, p.leftWidth)) : 0;
  let right = rightActive ? Math.min(660, Math.max(230, p.rightWidth)) : 0;
  if (left + right > budget) {
    const available = budget - minimum;
    const leftFlex = left - (leftActive ? 160 : 0),
      rightFlex = right - (rightActive ? 230 : 0);
    const leftGain =
      leftFlex + rightFlex
        ? Math.floor((available * leftFlex) / (leftFlex + rightFlex))
        : 0;
    left = (leftActive ? 160 : 0) + leftGain;
    right = (rightActive ? 230 : 0) + available - leftGain;
  }
  const leftMax = Math.max(160, Math.min(520, budget - right));
  const rightMax = Math.max(230, Math.min(660, budget - left));
  const timelineMax = Math.max(
    150,
    Math.min(580, Math.floor(height * 0.56), height - 320),
  );
  return {
    leftPx: leftActive ? left : Math.min(p.leftWidth, leftMax),
    rightPx: rightActive ? right : Math.min(p.rightWidth, rightMax),
    leftMax,
    rightMax,
    timelineMax,
    timelinePx: Math.min(p.timelineHeight, timelineMax),
  };
}
