import Image from "next/image";

interface AuthVisualProps {
  description: string;
  headline: string;
  lightImage: string;
}

export const AuthVisual = ({
  description,
  headline,
  lightImage,
}: AuthVisualProps) => (
  <aside className="bg-media relative hidden overflow-hidden lg:block">
    <Image
      alt=""
      className="object-cover opacity-100 dark:opacity-0"
      fetchPriority="high"
      fill
      loading="eager"
      sizes="50vw"
      src={lightImage}
    />
    <Image
      alt=""
      className="object-cover opacity-0 dark:opacity-100"
      fetchPriority="high"
      fill
      loading="eager"
      sizes="50vw"
      src="/auth/lighthouse-storm-night.png"
    />
    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
    <div className="relative flex h-full flex-col justify-end p-12 text-white drop-shadow-sm">
      <p className="max-w-md text-3xl font-semibold tracking-tight text-balance">
        {headline}
      </p>
      <p className="mt-3 max-w-md text-sm text-white/75">{description}</p>
    </div>
  </aside>
);
