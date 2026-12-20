"use client"

import { Toaster as SonnerToast } from "sonner"
import type { ToasterProps as SonnerToastProps } from "sonner"

import { useToast, toast, type ToastProps } from "./use-toast"

export type { ToastProps }

function Toaster({ ...props }: SonnerToastProps) {
  return <SonnerToast {...props} />
}

export { Toaster, useToast, toast }
