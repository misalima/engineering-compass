import { Bone, SkeletonHeader, SkeletonPage } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonHeader />
      <div className="flex flex-wrap justify-between gap-4">
        <Bone onCanvas className="h-4 w-96 max-w-full" />
        <Bone onCanvas className="h-11 w-52" />
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} onCanvas className="h-10 w-36 rounded-full!" />
        ))}
      </div>
      <div className="grid gap-7 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-6">
            <Bone onCanvas className="h-5 w-32" />
            {[0, 1, 2].map((j) => (
              <Bone key={j} onCanvas className="h-14 w-full" />
            ))}
          </div>
        ))}
      </div>
      <Bone onCanvas className="h-5 w-72 max-w-full" />
    </SkeletonPage>
  );
}
