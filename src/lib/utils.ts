import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3)
export const deepClone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
