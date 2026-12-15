/** Injected into document editor iframes by SilverBullet */
interface SilverBullet extends EventTarget {
  syscall(name: string, ...args: unknown[]): Promise<unknown>;
  sendMessage(type: "file-changed"): void;
  sendMessage(type: "file-saved", data: { data: Uint8Array }): void;
}

interface Window {
  silverbullet: SilverBullet;
}
