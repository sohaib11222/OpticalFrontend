import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"
import { useTranslation } from "@/i18n"
import "./crm-dialog.css"

const Dialog = DialogPrimitive.Root

/** For a workbench which mounts a dialog only while it has a selected task or record. */
function MountedDialog({ children, onDismiss, dismissDisabled = false }: { children: React.ReactNode; onDismiss: () => void; dismissDisabled?: boolean }) {
  const [open, setOpen] = React.useState(true)
  React.useEffect(() => {
    if (open) return
    const timer = window.setTimeout(onDismiss, 175)
    return () => window.clearTimeout(timer)
  }, [open, onDismiss])
  return <Dialog open={open} onOpenChange={next => {
    if (next || dismissDisabled) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onDismiss()
    else setOpen(false)
  }}>{children}</Dialog>
}
const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "crm-dialog-overlay fixed inset-0 z-50 bg-black/60",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onOpenAutoFocus, onCloseAutoFocus, ...props }, ref) => {
  const { t } = useTranslation()
  const opener = React.useRef<HTMLElement | null>(null)
  return (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "crm-dialog fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-22px)] max-w-[680px] max-h-[calc(100dvh-22px)] gap-2 overflow-y-auto border p-0 shadow-lg",
        className
      )}
      onOpenAutoFocus={(event) => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        onOpenAutoFocus?.(event)
      }}
      onCloseAutoFocus={(event) => {
        onCloseAutoFocus?.(event)
        if (!event.defaultPrevented && opener.current?.isConnected && opener.current !== document.body) {
          event.preventDefault()
          opener.current.focus({ preventScroll: true })
        }
      }}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="crm-dialog__close" aria-label={t("common.close")}><X className="h-3.5 w-3.5" aria-hidden="true" /></DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="dialog-header" className={cn(
      "crm-dialog__header",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogBody = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("crm-dialog__body", className)} {...props} />

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-slot="dialog-footer" className={cn(
      "crm-dialog__footer",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "crm-dialog__title",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("crm-dialog__description", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  MountedDialog,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogTitle,
  DialogDescription,
}
