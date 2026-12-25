/** Keep live inspection metadata current without mutating unchanged DOM on
 * every display tick, including when playback is paused or preparing a look. */
export function updateSideStageReadout(
  stage: Pick<HTMLCanvasElement, "dataset">,
  values: Record<string, string>,
  travelOutput: Pick<HTMLOutputElement, "textContent"> | null,
  travelText: string,
): void {
  for (const [key, value] of Object.entries(values))
    if (stage.dataset[key] !== value) stage.dataset[key] = value;
  if (travelOutput && travelOutput.textContent !== travelText)
    travelOutput.textContent = travelText;
}
