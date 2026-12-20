"use client"

import { toast as sonnerToast, type Action, type ExternalToast } from "sonner"

export type { Action, ExternalToast }

export interface ToastProps {
  title?: string
  description?: string
  action?: Action
}

export function toast(props: ToastProps): ReturnType<typeof sonnerToast> {
  return sonnerToast(props.title ?? "", {
    description: props.description,
    action: props.action,
  })
}

export function useToast() {
  return { toast }
}
