import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { InvitePrototype, InviteStateToggle } from "./invite-prototype";
import { INVITE_STATES, type InviteState } from "./mock-invite";

const VARIANTS = [
  { key: "A", name: "Centered card" },
  { key: "B", name: "Split hero" },
  { key: "C", name: "Invitation first" },
];

export default async function InvitePrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; state?: string }>;
}) {
  const params = await searchParams;
  const variant = VARIANTS.some((v) => v.key === params.variant)
    ? (params.variant as string)
    : "A";
  const state = INVITE_STATES.includes(params.state as InviteState)
    ? (params.state as InviteState)
    : "valid";

  return (
    <>
      <InvitePrototype state={state} variant={variant} />
      <PrototypeSwitcher current={variant} variants={VARIANTS} />
      <InviteStateToggle current={state} />
    </>
  );
}
