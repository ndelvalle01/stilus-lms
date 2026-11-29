// Grey placeholder shapes shown while a page's data loads, so the layout
// does not jump when the real content arrives.
const Line = ({ w, h = "0.9rem" }: { w: string; h?: string }) => (
  <span className="ui-skel block" style={{ width: w, height: h }} />
);

function HeroSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <header className="ui-hero" aria-hidden="true">
      <div className={`mx-auto max-w-6xl space-y-4 px-6 ${tall ? "py-12" : "pb-10 pt-8"}`}>
        <Line w="14rem" h="0.7rem" />
        <Line w="min(26rem, 70%)" h="2.4rem" />
        <Line w="min(34rem, 85%)" />
        {tall && <Line w="20rem" h="2.6rem" />}
      </div>
    </header>
  );
}

function CardSkeleton() {
  return (
    <div className="ui-card space-y-3 p-6">
      <Line w="6rem" h="2.2rem" />
      <Line w="70%" h="1.2rem" />
      <Line w="100%" />
      <Line w="85%" />
      <Line w="40%" />
    </div>
  );
}

export function LibrarySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the Course Library">
      <HeroSkeleton tall />
      <div className="mx-auto grid w-full max-w-6xl gap-5 px-6 py-10 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function CourseSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the course">
      <HeroSkeleton tall />
      <div className="mx-auto grid w-full max-w-6xl gap-4 px-6 py-10 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function LessonSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the lesson">
      <HeroSkeleton />
      <div className="lesson-layout mx-auto grid w-full max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[17rem_1fr]" aria-hidden="true">
        <div className="ui-card order-last space-y-3 p-4 lg:order-first">
          {Array.from({ length: 7 }, (_, i) => (
            <Line key={i} w={`${60 + ((i * 17) % 35)}%`} />
          ))}
        </div>
        <div className="ui-card space-y-4 p-6 sm:p-10">
          <Line w="45%" h="1.6rem" />
          {Array.from({ length: 9 }, (_, i) => (
            <Line key={i} w={`${82 + ((i * 7) % 18)}%`} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PanelsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <HeroSkeleton />
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-6 py-8 lg:grid-cols-2" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
