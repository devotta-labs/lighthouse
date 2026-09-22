import Image from "next/image";

import { AuthVisual } from "@/components/auth-visual";
import { InviteRedemption } from "@/components/invite-redemption";

const InvitePage = async ({
  params,
}: {
  params: Promise<{ token: string }>;
}) => {
  const { token } = await params;

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center md:justify-start">
          <div className="flex items-center gap-2.5 font-medium">
            <Image
              alt=""
              className="h-auto w-7"
              height={182}
              priority
              src="/dhis2-logo.svg"
              width={200}
            />
            Lighthouse
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <InviteRedemption token={token} />
          </div>
        </div>
      </div>
      <AuthVisual
        description="Accept the invite to start working on issues with your teammates."
        headline="You’ve been invited to join the team."
        lightImage="/auth/lighthouse-cliffs-day.png"
      />
    </main>
  );
};

export default InvitePage;
