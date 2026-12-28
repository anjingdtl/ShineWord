/**
 * Pure §3.1 space-budget rules shared by offline HarborScreen and online PlayScreen.
 * No React Native imports: every screen size × font × keyboard/battle state is
 * unit-testable and obeys one hard invariant in non-flow mode:
 *   estimatedStageHeight + theaterMinHeight + dockMaxHeight <= contentHeight
 * so the story never collapses to 0 and the dock never paints into system insets.
 */

export function stageBudget(height: number, font: number, compact: boolean): number {
  if (font >= 1.6) return compact ? 64 : 68;
  if (compact) return font >= 1.3 ? 60 : height >= 800 ? 58 : 56;
  if (font >= 1.3) return Math.round(Math.min(150, Math.max(132, height * 0.19)));
  if (height < 700) return Math.round(Math.min(156, Math.max(140, height * 0.23)));
  if (height < 800) return Math.round(Math.min(205, Math.max(188, height * 0.27)));
  return Math.round(Math.min(255, Math.max(225, height * 0.27)));
}

export function dockRatio(
  height: number,
  fontScale: number,
  options: { editing?: boolean; expanded?: boolean } = {},
): number {
  if (options.editing) return height < 540 ? 0.62 : 0.48;
  if (options.expanded) {
    if (fontScale >= 1.3) return 0.56;
    if (height < 700) return 0.58;
    if (height < 800) return 0.54;
    return 0.5;
  }
  if (fontScale >= 1.3) return 0.48;
  if (height < 700) return 0.48;
  if (height < 800) return 0.46;
  return 0.44;
}

export interface SpaceBudgetInput {
  contentHeight: number;
  windowHeight: number;
  fontScale: number;
  battle?: boolean;
  expanded?: boolean;
  editing?: boolean;
  keyboardVisible?: boolean;
  reviewing?: boolean;
  measuredStageHeight?: number;
}

export interface SpaceBudgetResult {
  flow: boolean;
  compactStage: boolean;
  stageNormalHeight: number;
  stageCompactHeight: number;
  /** Non-battle exact stage box height (non-flow only). */
  stageMaxHeight?: number;
  /** Battle board viewport cap (non-flow battle only). */
  boardMaxHeight?: number;
  /** Upper-bound stage box height reserved in the non-flow allocation. */
  estimatedStageHeight?: number;
  dockMaxHeight?: number;
  theaterMinHeight: number;
}

export function computeSpaceBudget(input: SpaceBudgetInput): SpaceBudgetResult {
  const { windowHeight, fontScale } = input;
  const flow = fontScale >= 1.6;
  const stNormal = stageBudget(windowHeight, fontScale, false);
  const stCompact = stageBudget(windowHeight, fontScale, true);
  const compactStage = Boolean(input.expanded || input.editing || input.reviewing || input.keyboardVisible);

  if (flow) {
    return {
      flow: true,
      compactStage: true,
      stageNormalHeight: stNormal,
      stageCompactHeight: stCompact,
      theaterMinHeight: 0,
    };
  }

  const H = Math.max(180, Math.floor(input.contentHeight));
  const minDock = 120;
  const idealTheater = input.keyboardVisible || input.editing ? 48 : 116;
  const rawTheater = Math.floor((H - minDock) * 0.45);
  const theaterMinHeight = Math.min(idealTheater, Math.max(H >= 220 ? 40 : 16, rawTheater));
  const stageRoom = Math.max(56, H - theaterMinHeight - minDock);

  const capRatio = dockRatio(windowHeight, fontScale, { editing: input.editing, expanded: input.expanded });
  const capH = Math.max(minDock, Math.floor(windowHeight * capRatio));

  let stageMaxHeight: number | undefined;
  let boardMaxHeight: number | undefined;
  let estimatedStageHeight: number;

  if (input.battle) {
    const headerAllowance = fontScale >= 1.3 ? 110 : 72;
    const preferredBoard = Math.round(
      windowHeight * (input.expanded ? 0.22 : windowHeight < 700 ? 0.28 : 0.32),
    );
    boardMaxHeight = Math.max(48, Math.min(preferredBoard, stageRoom - headerAllowance));
    estimatedStageHeight = Math.min(
      stageRoom,
      input.measuredStageHeight !== undefined
        ? Math.min(stageRoom, input.measuredStageHeight)
        : headerAllowance + boardMaxHeight,
    );
  } else {
    const preferredStage = compactStage ? stCompact : stNormal;
    // DynamicStage uses minHeight (never maxHeight) so header text never clips;
    // reserve measured height once laid out, and a conservative estimate before.
    const headerFloor = fontScale >= 1.3 ? 88 : 64;
    const estimate = Math.max(preferredStage, headerFloor);
    estimatedStageHeight = Math.min(
      stageRoom,
      input.measuredStageHeight !== undefined ? input.measuredStageHeight : estimate,
    );
    stageMaxHeight = undefined;
  }

  const roomForDock = H - theaterMinHeight - estimatedStageHeight;
  const dockMaxHeight = Math.max(minDock, Math.min(capH, roomForDock));

  return {
    flow: false,
    compactStage,
    stageNormalHeight: stNormal,
    stageCompactHeight: stCompact,
    stageMaxHeight,
    boardMaxHeight,
    estimatedStageHeight,
    dockMaxHeight,
    theaterMinHeight,
  };
}
