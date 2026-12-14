import { messages } from "@/config/messages";

export default function FoundationPage() {
  const { hi, en } = messages;

  return (
    <main className="flex min-h-svh flex-col items-center justify-between text-center">
      <div className="flex flex-1 flex-col items-center justify-center px-4 pt-12 pb-6">
        <svg aria-hidden="true" viewBox="0 0 96 88" className="mb-5 w-20 sm:w-24">
          <path fill="var(--color-leaf)" d="M49 45Q43 7 89 4Q90 44 49 45" />
          <path fill="var(--color-primary)" d="M44 49Q9 51 6 17Q44 15 44 49" />
          <path fill="none" stroke="var(--color-primary)" strokeWidth="5" strokeLinecap="round"
            d="M48 64Q45 37 71 21M48 58L28 38M7 57Q49 56 66 78M18 70Q36 68 47 83M54 61Q71 53 89 54M68 68L81 65" />
        </svg>
        <h1 className="flex flex-col items-center gap-2 text-primary">
          <span lang="en" className="text-[clamp(2.8rem,10vw,5.75rem)] leading-tight font-bold tracking-[-0.055em]">
            {en.brand.name}
          </span>
          <span className="text-3xl leading-relaxed font-semibold sm:text-4xl">{hi.brand.name}</span>
        </h1>
        <div aria-hidden="true" className="my-6 h-1 w-12 rounded-full bg-earth sm:my-8" />
        <p className="text-xl leading-relaxed font-medium text-balance sm:text-3xl">{hi.brand.tagline}</p>
        <p lang="en" className="mt-2 text-base text-ink/80 sm:text-xl">{en.brand.tagline}</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 1440 250" preserveAspectRatio="xMidYMax slice"
        className="h-[clamp(8rem,18vw,32svh)] w-full">
        <circle cx="720" cy="128" r="89" fill="var(--color-earth)" />
        <path fill="var(--color-leaf)" opacity=".32" d="M0 97Q236 37 500 117T995 98T1440 80V250H0Z" />
        <path fill="var(--color-leaf)" d="M0 190Q480 46 945 154L1440 232V250H0Z" />
        <path fill="var(--color-success)" d="M1440 72Q940 84 424 250H1440Z" />
        <path fill="var(--color-primary)" d="M0 104Q485 125 886 250H0Z" />
        <g fill="none" stroke="var(--color-background)" strokeWidth="5" opacity=".48">
          <path d="M733 192Q991 129 1440 119M820 221Q1088 158 1440 173M969 250Q1157 208 1440 227" />
          <path d="M0 156Q346 158 706 250M0 203Q300 206 486 250" />
        </g>
      </svg>
    </main>
  );
}
