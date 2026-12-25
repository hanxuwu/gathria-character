import { ArrowUpRight, BookOpen } from "lucide-react";
import { COLLECTION_URL, CORE_LOOKS, coreLookHref } from "./core-looks";
import maleDay from "../../docs/character-collection/preview/034-idle.png";
import maleWedding from "../../docs/character-collection/preview/037-idle.png";
import femaleDay from "../../docs/character-collection/preview/089-idle.png";
import femaleWedding from "../../docs/core-look-continuity/thumbnails/cards/female-wedding-finished-collar.png";
import maleSide from "../../docs/character-collection/preview/114-idle.png";
import femaleSide from "../../docs/character-collection/preview/123-idle.png";
import "./core-looks.css";

const previews = {
  "male-day": maleDay,
  "male-wedding": maleWedding,
  "female-day": femaleDay,
  "female-wedding": femaleWedding,
  "male-side": maleSide,
  "female-side": femaleSide,
};

export function CoreLookCollection({
  preserveSession = false,
}: {
  preserveSession?: boolean;
}) {
  return (
    <section
      className="core-look-collection"
      id="core-looks"
      aria-labelledby="core-looks-heading"
    >
      <details>
        <summary>
          <span>
            <BookOpen size={18} aria-hidden="true" /> 按造型开始
          </span>
          <span className="core-look-summary">六套核心搭配 · 原视角与侧视</span>
        </summary>
        <div className="core-look-heading">
          <div>
            <h2 id="core-looks-heading">核心造型 · 推荐起点</h2>
            <p>
              选择一套开始试穿和检查动作。推荐起点仍有局部接缝待复核；历史修订与其他款式可在完整总集中查看。
            </p>
            {preserveSession && (
              <p className="core-look-session-note">
                在新工作台打开所选搭配，当前项目、未保存修改和暂停姿势继续保留。
              </p>
            )}
          </div>
          <a
            className="core-look-all"
            href={COLLECTION_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            完整造型与服装总集 <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
        <div className="core-look-grid">
          {CORE_LOOKS.map((look) => (
            <article
              className="core-look-card"
              key={look.id}
              data-core-look={look.id}
            >
              <div className="core-look-art">
                <img
                  src={previews[look.preview]}
                  alt={`${look.name}站姿预览`}
                  width="320"
                  height="460"
                  loading="lazy"
                />
                <span>
                  {look.view === "side" ? "侧视" : "原视角"} · 推荐起点
                </span>
              </div>
              <div className="core-look-content">
                <h3>{look.name}</h3>
                <p>{look.review}</p>
                <a
                  href={coreLookHref(look)}
                  target={preserveSession ? "_blank" : undefined}
                  rel={preserveSession ? "noopener noreferrer" : undefined}
                >
                  {preserveSession ? "在新工作台打开" : "选择这套造型"}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
        <div className="core-look-candidate">
          <span>独立候选 · 尚未定稿</span>
          <a
            href="/workbench.html?character=male&mode=side-view&collection=landing-candidate"
            target={preserveSession ? "_blank" : undefined}
            rel={preserveSession ? "noopener noreferrer" : undefined}
          >
            男版落地衔接实验 <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <p>低位接跑补绘仍有滑步和画风接缝，单独保留供审阅。</p>
        </div>
      </details>
    </section>
  );
}
