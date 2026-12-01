import { ref } from 'vue'
import { tryApi } from './api'
import { showToast } from './toast'

/** API-Aktion ausführen, bei Erfolg Meldung zeigen und danach neu laden. */
export function useAction(reload: () => Promise<unknown>) {
  const busy = ref(false)

  async function act(
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body: unknown,
    message: string,
  ): Promise<boolean> {
    busy.value = true
    const ok = await tryApi(method, path, body)
    busy.value = false
    if (ok) showToast(message)
    await reload()
    return Boolean(ok)
  }

  return { busy, act }
}
