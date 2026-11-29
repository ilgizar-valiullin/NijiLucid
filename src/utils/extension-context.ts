/**
 * Central guard for Chrome extension API calls that can throw
 * "Extension context invalidated" (chrome.storage.* / chrome.runtime.*) when an
 * async callback resolves after the owning page/service-worker context has been
 * torn down (MV3: tab closed, popup closed, options page reloaded, service
 * worker recycled, or an in-flight gpu-benchmark completes after the onboarding
 * tab died). Every call site that can outlive its context must go through these
 * helpers so the throw never becomes an uncaught error.
 */

export function isExtensionContextValid(): boolean {
  // The runtime id is undefined once the context is invalidated; guard checks both
  // the service-worker path (chrome.runtime exists but id is undefined) and the
  // window path (the page's globalThis is detached).
  if (typeof chrome === 'undefined' || !chrome.runtime) return false;
  if (typeof chrome.runtime.id === 'undefined') return false;
  if (typeof document !== 'undefined' && document.defaultView === null) return false;
  return true;
}

export async function safeStorageGet<T = Record<string, unknown>>(
  area: 'local' | 'sync' | 'session',
  keys: string | string[] | Record<string, unknown> | null,
): Promise<{ ok: boolean; value?: T; error?: string }> {
  if (!isExtensionContextValid()) return { ok: false, error: 'context invalidated' };
  try {
    const value = await chrome.storage[area].get<T>(keys as never);
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function safeStorageSet(
  area: 'local' | 'sync' | 'session',
  items: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  if (!isExtensionContextValid()) return { ok: false, error: 'context invalidated' };
  try {
    await chrome.storage[area].set(items);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function safeStorageRemove(
  area: 'local' | 'sync' | 'session',
  keys: string | string[],
): Promise<{ ok: boolean; error?: string }> {
  if (!isExtensionContextValid()) return { ok: false, error: 'context invalidated' };
  try {
    await chrome.storage[area].remove(keys as never);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function safeRuntimeSendMessage(message: unknown): Promise<{ ok: boolean; response?: any; error?: string }> {
  if (!isExtensionContextValid()) return Promise.resolve({ ok: false, error: 'context invalidated' });
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message ?? 'runtime lastError' });
        } else {
          resolve({ ok: true, response });
        }
      });
    } catch (error) {
      resolve({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });
}