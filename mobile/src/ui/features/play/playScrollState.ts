/**
 * Pure scroll-state helpers for PlayScreen, NarrativeFeed, and HarborScreen.
 *
 * Prevents scroll-triggered layout feedback loops (oscillation / flash-jumps)
 * by enforcing wide hysteresis bands, overflow floors, and post-resize
 * cooldowns. Kept free of React Native imports so unit tests can exhaustively
 * verify every boundary condition.
 */

export const REVIEW_ENTER_DISTANCE = 140;
export const REVIEW_EXIT_DISTANCE = 24;
export const LAYOUT_RESIZE_COOLDOWN_MS = 350;
export const LAYOUT_HEIGHT_JITTER_DP = 8;

export const JUMP_PILL_SHOW_DISTANCE = 160;
export const JUMP_PILL_HIDE_DISTANCE = 24;

export const HARBOR_COLLAPSE_OFFSET_Y = 64;
export const HARBOR_EXPAND_OFFSET_Y = 4;
/**
 * Minimum overflow above viewport before HarborScreen collapses DynamicStage.
 * Exceeds the maximum stage height delta (~197dp) so collapsing the stage
 * never snaps contentOffset.y back to 0 and triggers a collapse/expand loop.
 */
export const HARBOR_COLLAPSE_MIN_OVERFLOW = 220;

export interface NarrativeReviewInput {
  currentReviewing: boolean;
  contentOffsetY: number;
  contentHeight: number;
  viewportHeight: number;
  nowMs: number;
  layoutGuardUntilMs: number;
}

export function resolveNarrativeReviewState(input: NarrativeReviewInput): boolean {
  if (input.nowMs < input.layoutGuardUntilMs) {
    return input.currentReviewing;
  }
  if (input.viewportHeight <= 0 || input.contentHeight <= input.viewportHeight + 16) {
    return false;
  }
  const distanceFromBottom = input.contentHeight - (input.contentOffsetY + input.viewportHeight);
  if (input.currentReviewing) {
    return distanceFromBottom > REVIEW_EXIT_DISTANCE;
  }
  return distanceFromBottom > REVIEW_ENTER_DISTANCE;
}

export interface JumpPillInput {
  currentlyVisible: boolean;
  scrollY: number;
  viewportHeight: number;
  contentHeight: number;
  /** Y coordinate of the decision dock inside the unified ScrollView, if measured. */
  dockY?: number;
}

/**
 * Decides whether the non-layout-shifting floating "回到当前抉择 ↓" pill should show.
 * Uses wide hysteresis so small finger wobbles never flicker the pill.
 */
export function resolveJumpPillVisible(input: JumpPillInput): boolean {
  if (input.viewportHeight <= 0) return false;
  const visibleBottom = input.scrollY + input.viewportHeight;
  const targetY =
    input.dockY !== undefined && input.dockY > 0
      ? input.dockY
      : input.contentHeight;
  const distanceBelowFold = targetY - visibleBottom;
  if (input.currentlyVisible) {
    return distanceBelowFold > JUMP_PILL_HIDE_DISTANCE;
  }
  return distanceBelowFold > JUMP_PILL_SHOW_DISTANCE;
}

export interface HarborCollapseInput {
  currentlyCollapsed: boolean;
  contentOffsetY: number;
  contentHeight: number;
  viewportHeight: number;
  nowMs: number;
  guardUntilMs: number;
}

export function resolveHarborStageCollapsed(input: HarborCollapseInput): boolean {
  if (input.nowMs < input.guardUntilMs) {
    return input.currentlyCollapsed;
  }
  if (!input.currentlyCollapsed) {
    const overflow = input.contentHeight - input.viewportHeight;
    if (overflow < HARBOR_COLLAPSE_MIN_OVERFLOW) return false;
    return input.contentOffsetY > HARBOR_COLLAPSE_OFFSET_Y;
  }
  return input.contentOffsetY > HARBOR_EXPAND_OFFSET_Y;
}

/**
 * Computes the clamped scroll target for landing on the latest chapter without
 * overshooting past the end of the unified scroll view.
 */
export function computeLandingScrollY(
  latestTurnY: number,
  contentHeight: number,
  viewportHeight: number,
  topPadding = 12,
): number {
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  if (maxScroll <= 0) return 0;
  return Math.max(0, Math.min(latestTurnY - topPadding, maxScroll));
}
