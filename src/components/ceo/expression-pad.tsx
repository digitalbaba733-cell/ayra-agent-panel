import {
  EXPRESSIONS,
  express,
  clearExpression,
  useExpression,
  type ExpressionId,
  type Group,
} from "@/lib/ceo/avatar/expression";
import { cn } from "@/lib/utils";

const GROUPS: Group[] = ["Smiles", "Feelings", "Thinking", "Movement"];
const IDS = Object.keys(EXPRESSIONS) as ExpressionId[];

/** Buttons that make AYRA show one expression at a time. */
export function ExpressionPad() {
  const on = useExpression((s) => s.id);
  return (
    <section
      aria-label="Expressions"
      className="shrink-0 space-y-2.5 border-b border-offwhite/16 p-3"
    >
      {GROUPS.map((group) => (
        <div key={group}>
          <h3 className="mb-1.5 text-xs font-medium text-offwhite/60">{group}</h3>
          <div className="flex flex-wrap gap-1.5">
            {IDS.filter((id) => EXPRESSIONS[id].group === group).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={on === id}
                onClick={() => (on === id ? clearExpression() : express(id))}
                className={cn(
                  "key-3d cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium",
                  on === id
                    ? "border-mint text-mint [--face:var(--navy)]"
                    : "border-offwhite/14 hover:border-mint/45",
                )}
              >
                {EXPRESSIONS[id].label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
