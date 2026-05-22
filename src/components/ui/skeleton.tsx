
import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse bg-muted/20", // Lighter background for less visual "jump"
        "rounded-[1.5rem]", // Matches claymorphism radius
        "shadow-inner",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
