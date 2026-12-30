// Volver de Classroom a la página de SaerTa desde la que se mandó a rellenar.
export interface Home {
  tabId: number;
  url: string;
}

/** Su pestaña, si sigue en esa página; si no, una nueva: lo que tenga a medias en otra página no se toca. */
export async function goHome({ tabId, url }: Home): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab?.url || new URL(tab.url).pathname !== new URL(url).pathname) {
    await chrome.tabs.create({ url });
    return;
  }
  await chrome.tabs.update(tabId, { active: true });
  // Puede estar en otra ventana.
  if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
}
