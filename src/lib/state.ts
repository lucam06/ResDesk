// Seitenübergreifender Zustand
import { ref } from 'vue'
import { firstWorkday } from './dates'

/** Gewählter Tag auf der Buchungsseite (bleibt beim Seitenwechsel erhalten) */
export const selectedDay = ref(firstWorkday())
