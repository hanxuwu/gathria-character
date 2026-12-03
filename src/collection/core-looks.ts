import type { KlingCharacterId } from "../consumer/kling-catalog";

/** A small explicit entry list, not an assertion that every motion is art-final.
 * Keep the route tied to a character, view and exact built-in selection. */
export interface CoreLook {
  id: string;
  character: KlingCharacterId;
  view: "original" | "side";
  name: string;
  mode: "wardrobe" | "side-view";
  presetId?: string;
  collection?: "tailored" | "core-daily";
  preview:
    | "male-day"
    | "male-wedding"
    | "female-day"
    | "female-wedding"
    | "male-side"
    | "female-side";
  review: string;
}

export const COLLECTION_URL =
  "https://github.com/hanxuwu/gathria-character/blob/80ec0a9c7417f7157232aa568b33a35cc9b5e4c4/docs/character-collection/README.md";

export const CORE_LOOKS: readonly CoreLook[] = [
  {
    id: "male-original-day",
    character: "male",
    view: "original",
    name: "男版 · 日常衬衫",
    mode: "wardrobe",
    presetId: "day-joined-sleeve",
    preview: "male-day",
    review: "接袖修订；抬臂袖口与下蹲腰线仍需逐帧复核。",
  },
  {
    id: "male-original-wedding",
    character: "male",
    view: "original",
    name: "男版 · 婚礼西装",
    mode: "wardrobe",
    presetId: "wedding-core-cuff",
    preview: "male-wedding",
    review: "下蹲袖口局部修订；其他前臂和腰线仍需复核。",
  },
  {
    id: "female-original-day",
    character: "female",
    view: "original",
    name: "女版 · 珊瑚日常裙",
    mode: "wardrobe",
    presetId: "day-raised-collar",
    preview: "female-day",
    review: "抬高圆领与手臂连接修订；肩带和部分晚段细灰边仍需复核。",
  },
  {
    id: "female-original-wedding",
    character: "female",
    view: "original",
    name: "女版 · 象牙婚礼裙",
    mode: "wardrobe",
    presetId: "wedding-finished-collar",
    preview: "female-wedding",
    review: "圆领与肩带颜色修订；保留描线和自然阴影，困难姿势仍需复核。",
  },
  {
    id: "male-side-day",
    character: "male",
    view: "side",
    name: "男版 · 侧视日常",
    mode: "side-view",
    collection: "core-daily",
    preview: "male-side",
    review: "侧视衬衫与长裤；腋下、袖口与落地衔接仍需复核。",
  },
  {
    id: "female-side-day",
    character: "female",
    view: "side",
    name: "女版 · 侧视日常",
    mode: "side-view",
    collection: "core-daily",
    preview: "female-side",
    review: "跑步与跳跃袖型统一修订；旧走路袖型、腰线和源姿势衔接仍待完善。",
  },
];

export function coreLookHref(look: CoreLook): string {
  const params = new URLSearchParams({
    character: look.character,
    mode: look.mode,
    look: look.id,
  });
  if (look.collection) params.set("collection", look.collection);
  return `/workbench.html?${params}`;
}

/** Consume only an exact, unambiguous entry route. A look must never redirect
 * another character/view or inject an arbitrary garment URL into a session. */
export function coreLookFromQuery(query: URLSearchParams): CoreLook | null {
  if (
    ["look", "character", "mode"].some((key) => query.getAll(key).length !== 1)
  )
    return null;
  const look = CORE_LOOKS.find(
    (candidate) => candidate.id === query.get("look"),
  );
  if (
    !look ||
    look.character !== query.get("character") ||
    look.mode !== query.get("mode")
  )
    return null;
  if (look.collection) {
    if (
      query.getAll("collection").length !== 1 ||
      query.get("collection") !== look.collection
    )
      return null;
  } else if (query.has("collection")) return null;
  return look;
}
