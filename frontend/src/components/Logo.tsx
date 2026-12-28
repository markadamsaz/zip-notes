import React from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { VisuallyHidden } from "./ui/visually-hidden";
import { AboutZipNotes } from "./About";

const Logo = React.forwardRef<HTMLButtonElement, { isCollapsed: boolean }>(({ isCollapsed }, ref) => (
  <Dialog aria-describedby={undefined}>
    <DialogTrigger asChild>
      <button
        ref={ref}
        type="button"
        aria-label="About Zip Notes"
        className={`flex items-center gap-2.5 rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isCollapsed ? "mb-2" : "mb-3 w-full px-1 py-0.5"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-collapsed.png" alt="" width={40} height={40} />
        {!isCollapsed && <span className="text-xl font-bold tracking-tight text-gray-900">Zip Notes</span>}
      </button>
    </DialogTrigger>
    <DialogContent>
      <VisuallyHidden>
        <DialogTitle>About Zip Notes</DialogTitle>
      </VisuallyHidden>
      <AboutZipNotes plain />
    </DialogContent>
  </Dialog>
));

Logo.displayName = "Logo";

export default Logo;
