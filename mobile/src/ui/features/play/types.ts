/** One entry the online play surface can offer. */
export type ActionChoice =
  | { id: string; kind: 'act'; label: string; intent: string }
  | { id: string; kind: 'inspect'; label: string; target?: 'knowledge' | 'quests' | 'combatants' | 'scene_encounters' }
  | { id: string; kind: 'start_encounter'; label: string; sceneEntryId: string }
  | { id: string; kind: 'attack'; label: string; targetActorId: string }
  | { id: string; kind: 'rescue'; label: string; targetActorId: string }
  | { id: string; kind: 'retreat'; label: string };
