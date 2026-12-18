import type { InjectionKey } from 'vue'

export const pageScrollLockKey: InjectionKey<(locked: boolean) => void> = Symbol('page-scroll-lock')
export const pageScrollTopKey: InjectionKey<() => void> = Symbol('page-scroll-top')
