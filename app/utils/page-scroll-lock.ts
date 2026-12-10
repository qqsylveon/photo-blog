import type { InjectionKey } from 'vue'

export const pageScrollLockKey: InjectionKey<(locked: boolean) => void> = Symbol('page-scroll-lock')
