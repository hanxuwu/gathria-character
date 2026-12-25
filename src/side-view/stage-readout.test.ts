import { describe, expect, it } from "vitest";
import { updateSideStageReadout } from "./stage-readout";

function observedReadout() {
  const mutations: string[] = [];
  const attributes: Record<string, string> = { testid: "side-stage" };
  const stage = {
    dataset: new Proxy(attributes, {
      set(target, key: string, value: string) {
        mutations.push(key);
        target[key] = value;
        return true;
      },
    }),
  };
  let text: string | null = null;
  const travel = {
    get textContent() {
      return text;
    },
    set textContent(value: string | null) {
      mutations.push("travel-text");
      text = value;
    },
  };
  return { stage, travel, mutations };
}

describe("side stage live readout", () => {
  it("does not mutate the paused DOM on repeated display ticks", () => {
    const { stage, travel, mutations } = observedReadout();
    const paused = {
      frameId: "65",
      paused: "true",
      elapsedMs: "83.333",
      pending: "",
      facing: "right",
      selection: '{"top":"chalk-sailor"}',
    };
    updateSideStageReadout(stage, paused, travel, "+0 px");
    mutations.length = 0;
    for (let tick = 0; tick < 120; tick++)
      updateSideStageReadout(stage, { ...paused }, travel, "+0 px");
    expect(mutations).toEqual([]);
    expect(stage.dataset).toEqual({ testid: "side-stage", ...paused });
    expect(travel.textContent).toBe("+0 px");
  });

  it("updates elapsed time and travel between native frames without rewriting the pose", () => {
    const { stage, travel, mutations } = observedReadout();
    updateSideStageReadout(
      stage,
      { frameId: "42", paused: "false", elapsedMs: "0.000", position: "0.000" },
      travel,
      "+0 px",
    );
    mutations.length = 0;
    updateSideStageReadout(
      stage,
      {
        frameId: "42",
        paused: "false",
        elapsedMs: "16.667",
        position: "11.667",
      },
      travel,
      "+12 px",
    );
    expect(mutations).toEqual(["elapsedMs", "position", "travel-text"]);
    expect(stage.dataset.frameId).toBe("42");
    expect(stage.dataset.elapsedMs).toBe("16.667");
    expect(travel.textContent).toBe("+12 px");
  });

  it("publishes facing, preparation and queued-action changes while the frame stays fixed", () => {
    const { stage, travel, mutations } = observedReadout();
    updateSideStageReadout(
      stage,
      {
        frameId: "65",
        paused: "false",
        pending: "run",
        facing: "right",
        selection: "old",
      },
      travel,
      "+0 px",
    );
    mutations.length = 0;
    updateSideStageReadout(
      stage,
      {
        frameId: "65",
        paused: "true",
        pending: "",
        facing: "left",
        selection: "new",
      },
      travel,
      "+0 px",
    );
    expect(mutations).toEqual(["paused", "pending", "facing", "selection"]);
    expect(stage.dataset).toMatchObject({
      frameId: "65",
      paused: "true",
      pending: "",
      facing: "left",
      selection: "new",
    });
  });

  it("initializes a replacement canvas and repairs metadata removed from the DOM", () => {
    const first = observedReadout();
    const values = { frameId: "0", character: "male" };
    updateSideStageReadout(first.stage, values, null, "+0 px");
    delete first.stage.dataset.frameId;
    first.mutations.length = 0;
    updateSideStageReadout(first.stage, values, null, "+0 px");
    expect(first.mutations).toEqual(["frameId"]);
    const next = observedReadout();
    updateSideStageReadout(next.stage, values, next.travel, "+0 px");
    expect(next.stage.dataset).toEqual({ testid: "side-stage", ...values });
    expect(next.mutations).toEqual(["frameId", "character", "travel-text"]);
  });
});
