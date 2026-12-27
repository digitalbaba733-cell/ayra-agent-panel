import { Smile } from "lucide-react";
import { useState, type ReactNode } from "react";

import { AgentSidebar } from "@/components/agent/sidebar";
import { useGo } from "@/lib/ceo/nav";

import { AyraFigure } from "./ayra-figure";
import { ExpressionPad } from "./expression-pad";

const AYRA = { id: "ayra", name: "AYRA" };

/** AYRA's sidebar: the shared agent sidebar with her name and her living portrait. */
export function AyraPanel({ phone = false, corner }: { phone?: boolean; corner?: ReactNode }) {
  const go = useGo();
  const [pad, setPad] = useState(false);
  return (
    <AgentSidebar
      agent={AYRA}
      avatar={
        <>
          <AyraFigure className="avatar-zone size-full" />
          <button
            type="button"
            aria-label="Expressions"
            aria-expanded={pad}
            title="Expressions"
            onClick={() => setPad(!pad)}
            className="key-3d absolute! top-2 left-2 z-20 grid size-8 cursor-pointer place-items-center rounded-full border border-offwhite/18"
          >
            <Smile strokeWidth={2} className="icon-3d size-[18px]" aria-hidden />
          </button>
        </>
      }
      drawer={pad ? <ExpressionPad /> : null}
      corner={corner}
      // On a phone the sidebar stays in front; a reply offers the page as a link instead.
      {...(phone ? {} : { open: go })}
    />
  );
}
