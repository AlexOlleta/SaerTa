// Lo único que se usa de la API de extensiones: evita una dependencia más.
interface MessageSender {
  origin?: string;
  url?: string;
  frameId?: number;
  tab?: { id?: number };
}

declare const APP_ORIGIN: string;
declare const chrome: {
  runtime: {
    /** Sin valor si la extensión se ha recargado con la página abierta. */
    id?: string;
    onStartup: { addListener(listener: () => void): void };
    sendMessage(message: unknown): Promise<unknown>;
    onMessage: {
      addListener(
        listener: (message: unknown, sender: MessageSender, respond: (answer: unknown) => void) => boolean | undefined,
      ): void;
    };
  };
  alarms: {
    create(name: string, info: { when: number }): Promise<void>;
    clear(name: string): Promise<boolean>;
    onAlarm: { addListener(listener: () => void): void };
  };
  storage: {
    session: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
  tabs: {
    create(options: { url: string }): Promise<{ id?: number }>;
    /** `url`: solo en las páginas de la app, que son las que tienen permiso. */
    get(tabId: number): Promise<{ url?: string; windowId?: number }>;
    update(tabId: number, options: { active: boolean }): Promise<unknown>;
    onRemoved: { addListener(listener: (tabId: number) => void): void };
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  windows: { update(windowId: number, options: { focused: boolean }): Promise<unknown> };
};
