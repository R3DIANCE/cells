import { Tabs as TabsPrimitive } from "radix-ui"
import * as React from "react"

import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col", className)} {...props} />
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("flex gap-5 overflow-x-auto pb-1 [scrollbar-width:none]", className)}
      {...props}
    />
  )
}

/** Uppercase label over a hairline, with a rough red bar under the active one. */
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative shrink-0 border-b border-[#4a4a4a] pb-1 whitespace-nowrap text-[#8f8f8f] uppercase transition-colors outline-none hover:text-white focus-visible:text-white focus-visible:underline focus-visible:underline-offset-4 data-[state=active]:border-transparent data-[state=active]:text-white",
        "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[3px] after:bg-primary after:opacity-0 after:[filter:url(#stamp-1)] data-[state=active]:after:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("pt-3.5 outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
