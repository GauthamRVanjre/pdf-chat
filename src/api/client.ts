import type { StartSessionResponse } from './contracts'
import { createLiveApi } from './live'
import { createMockApi } from './mock'

export const usesMockApi = import.meta.env.VITE_ASK_PDF_API === 'mock'

export function createAskPdfApi(restoredSession?: StartSessionResponse) {
  return usesMockApi ? createMockApi({ restoredSession }) : createLiveApi()
}
