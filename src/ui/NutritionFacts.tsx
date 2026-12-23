import { NUTRIENTS, SOURCE_TEXT } from "../lib/nutrition.ts";
import type { Nutrition } from "../lib/types.ts";

export function NutritionFacts({ nutrition }: { nutrition: Nutrition }) {
  const about = nutrition.source === "estimate" ? "about " : "";
  return (
    <>
      <dl>
        {NUTRIENTS.filter(({ key }) => nutrition.values[key] !== null).map(({ key, label, unit, partOf }) => (
          <div key={key} className={key === "calories" ? "main" : partOf && "part"}>
            <dt>{label}</dt>
            <dd>{key === "calories" ? `${about}${nutrition.values[key]}` : `${nutrition.values[key]} ${unit}`}</dd>
          </div>
        ))}
      </dl>
      <p className="quiet">{SOURCE_TEXT[nutrition.source]}</p>
      {nutrition.outdated && <p className="problem">The ingredients or portions changed after this estimate.</p>}
    </>
  );
}
