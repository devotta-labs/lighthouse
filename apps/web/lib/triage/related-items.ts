import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import {
  DUPLICATE_CATEGORIES,
  RELATED_CATEGORIES,
} from "@workspace/backend/verifier-rubric";

type Verdict = NonNullable<Doc<"triageRuns">["verifierVerdict"]>;
export type RelatedItem = Verdict["relatedItems"][number];

export function relatedItemCategory(item: RelatedItem) {
  if (!("grade" in item)) {
    return null;
  }
  const definition =
    item.relation === "potential_duplicate"
      ? DUPLICATE_CATEGORIES[item.grade]
      : RELATED_CATEGORIES[item.grade];
  return { grade: item.grade, ...definition };
}

export function relatedItemGroups(verdict: Verdict | undefined) {
  const graded = verdict !== undefined && "rubricVersion" in verdict;
  const groups = [
    { relation: "potential_duplicate", title: "Potential duplicates" },
    { relation: "related", title: graded ? "Related" : "Related tickets" },
  ] as const;
  return groups
    .map((group) => ({
      ...group,
      items: (verdict?.relatedItems ?? []).filter(
        (item) =>
          item.relation === group.relation &&
          ("grade" in item ||
            item.confidence === "medium" ||
            item.confidence === "high")
      ),
    }))
    .filter((group) => group.items.length > 0);
}
