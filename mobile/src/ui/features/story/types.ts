import type { CommittedScene } from '../../../../../src/application/campaign/decisionProjection';
import type { readAdventure } from '../../../adventure';

export type Page = Awaited<ReturnType<typeof readAdventure>>;
export type Step = Page['steps'][number];
export type Story = NonNullable<Page['story']>;
export type Scenes = CommittedScene[];
