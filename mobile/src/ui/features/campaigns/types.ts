/** Shared shapes for the campaign/branch lists. */
export interface CampaignListItemView {
  campaignId: string;
  title: string;
  worldId: string;
  status: string;
  createdAt: string;
}

export interface CampaignBranchView {
  branchId: string;
  parentBranchId: string | null;
  stateVersion: number;
  createdAt: string;
}

/** The branch `createCampaign` mints for a new campaign. */
export function mainBranchIdOf(campaignId: string): string {
  return `${campaignId}-main`;
}
