import catalog from "../../docs/kling-studio-side/catalog.json" with { type: "json" };

/** A style has independent source-bound artwork in each view. Links only choose
 * the matching preset; they never move native clothing across registrations. */
export function studioSideLookUrl(
  character?: string,
  preset?: string,
): string | null {
  const group = catalog.groups.find(
    (g) => g.character === character && g.presets.some((p) => p.id === preset),
  );
  if (!group || !preset) return null;
  const query = new URLSearchParams({
    character: group.character,
    mode: "side-view",
    collection: group.collection,
    look: preset,
  });
  return `./workbench.html?${query}`;
}

export function studioOriginalPreset(
  character: string,
  preset: string | null,
): string | undefined {
  return catalog.groups.some(
    (g) => g.character === character && g.presets.some((p) => p.id === preset),
  )
    ? (preset ?? undefined)
    : undefined;
}
