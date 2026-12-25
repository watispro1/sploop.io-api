import type { StorageManager } from "../core/storage.js";

export type MenuControl =
  | { type: "toggle"; key: string; label: string; defaultValue: boolean; onChange?: (value: boolean) => void }
  | {
      type: "slider";
      key: string;
      label: string;
      min: number;
      max: number;
      step?: number;
      defaultValue: number;
      onChange?: (value: number) => void;
    }
  | {
      type: "select";
      key: string;
      label: string;
      options: string[];
      defaultValue: string;
      onChange?: (value: string) => void;
    }
  | { type: "text"; key: string; label: string; defaultValue: string; onChange?: (value: string) => void }
  | { type: "color"; key: string; label: string; defaultValue: string; onChange?: (value: string) => void }
  | { type: "keybind"; key: string; label: string; defaultValue: string; onChange?: (value: string) => void }
  | { type: "button"; label: string; onClick: () => void }
  | { type: "divider"; label?: string };

export interface MenuSection {
  id: string;
  title: string;
  controls: MenuControl[];
}

export interface MenuBuilderOptions {
  storage: StorageManager;
  title?: string;
  /** Isolate menu inside an open Shadow DOM so game CSS cannot break layout (default: true). */
  useShadowDom?: boolean;
}

export class MenuBuilder {
  private readonly storage: StorageManager;
  private readonly title: string;
  private readonly useShadowDom: boolean;
  private readonly sections: MenuSection[] = [];
  private host: HTMLDivElement | null = null;
  private panel: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private openState = false;
  private activeCaptureCleanup: (() => void) | null = null;

  constructor(options: MenuBuilderOptions) {
    this.storage = options.storage;
    this.title = options.title ?? "SploopAPI Settings";
    this.useShadowDom = options.useShadowDom ?? true;
  }

  getRoot(): ShadowRoot | HTMLDivElement | null {
    return this.shadow ?? this.panel;
  }

  addSection(section: MenuSection): void {
    this.sections.push(section);
    if (this.panel) {
      this.render();
    }
  }

  mount(): void {
    if (typeof document === "undefined" || this.host) return;
    const host = document.createElement("div");
    host.setAttribute("data-sploop-menu", "true");
    document.body.appendChild(host);
    this.host = host;

    const container: ShadowRoot | HTMLDivElement =
      this.useShadowDom && typeof host.attachShadow === "function"
        ? (this.shadow = host.attachShadow({ mode: "open" }))
        : host;

    const panel = document.createElement("div");
    panel.style.position = "fixed";
    panel.style.top = "50%";
    panel.style.left = "50%";
    panel.style.transform = "translate(-50%, -50%)";
    panel.style.width = "360px";
    panel.style.maxHeight = "75vh";
    panel.style.overflowY = "auto";
    panel.style.background = "rgba(18, 20, 28, 0.94)";
    panel.style.color = "#f3f4f6";
    panel.style.border = "1px solid rgba(255,255,255,0.14)";
    panel.style.borderRadius = "12px";
    panel.style.padding = "16px";
    panel.style.zIndex = "9999";
    panel.style.fontFamily = "Inter, system-ui, sans-serif";
    panel.style.display = this.openState ? "block" : "none";
    container.appendChild(panel);
    this.panel = panel;
    this.render();
  }

  unmount(): void {
    this.clearCapture();
    this.host?.remove();
    this.host = null;
    this.panel = null;
    this.shadow = null;
    this.openState = false;
  }

  open(): void {
    this.openState = true;
    if (this.panel) this.panel.style.display = "block";
  }

  close(): void {
    this.openState = false;
    if (this.panel) this.panel.style.display = "none";
  }

  toggle(): void {
    if (this.openState) this.close();
    else this.open();
  }

  isOpen(): boolean {
    return this.openState;
  }

  private clearCapture(): void {
    this.activeCaptureCleanup?.();
    this.activeCaptureCleanup = null;
  }

  private render(): void {
    if (!this.panel || typeof document === "undefined") return;
    this.clearCapture();
    this.panel.innerHTML = "";

    const header = document.createElement("div");
    header.style.fontWeight = "700";
    header.style.fontSize = "15px";
    header.style.marginBottom = "12px";
    header.textContent = this.title;
    this.panel.appendChild(header);

    for (const section of this.sections) {
      const secEl = document.createElement("div");
      secEl.style.marginBottom = "14px";
      const secTitle = document.createElement("div");
      secTitle.textContent = section.title;
      secTitle.style.fontSize = "12px";
      secTitle.style.textTransform = "uppercase";
      secTitle.style.opacity = "0.7";
      secTitle.style.marginBottom = "8px";
      secEl.appendChild(secTitle);

      for (const ctrl of section.controls) {
        secEl.appendChild(this.renderControl(ctrl));
      }
      this.panel.appendChild(secEl);
    }
  }

  private renderControl(ctrl: MenuControl): HTMLElement {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.justifyContent = "space-between";
    row.style.marginBottom = "8px";
    row.style.fontSize = "13px";

    if (ctrl.type === "divider") {
      row.style.borderTop = "1px solid rgba(255,255,255,0.1)";
      row.style.paddingTop = "6px";
      if (ctrl.label) row.textContent = ctrl.label;
      return row;
    }

    if (ctrl.type === "button") {
      const btn = document.createElement("button");
      btn.textContent = ctrl.label;
      btn.style.width = "100%";
      btn.style.padding = "6px 10px";
      btn.style.borderRadius = "6px";
      btn.style.cursor = "pointer";
      btn.addEventListener("click", () => ctrl.onClick());
      row.appendChild(btn);
      return row;
    }

    const label = document.createElement("label");
    label.textContent = ctrl.label;
    row.appendChild(label);

    const storageKey = `menu:${ctrl.key}`;

    if (ctrl.type === "toggle") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("data-sploop-control", ctrl.key);
      input.checked = this.storage.get<boolean>(storageKey, ctrl.defaultValue);
      input.addEventListener("change", () => {
        this.storage.set(storageKey, input.checked);
        ctrl.onChange?.(input.checked);
      });
      row.appendChild(input);
    } else if (ctrl.type === "slider") {
      const input = document.createElement("input");
      input.type = "range";
      input.setAttribute("data-sploop-control", ctrl.key);
      input.min = String(ctrl.min);
      input.max = String(ctrl.max);
      input.step = String(ctrl.step ?? 1);
      input.value = String(this.storage.get<number>(storageKey, ctrl.defaultValue));
      input.addEventListener("input", () => {
        const val = Number(input.value);
        this.storage.set(storageKey, val);
        ctrl.onChange?.(val);
      });
      row.appendChild(input);
    } else if (ctrl.type === "select") {
      const select = document.createElement("select");
      select.setAttribute("data-sploop-control", ctrl.key);
      const current = this.storage.get<string>(storageKey, ctrl.defaultValue);
      for (const opt of ctrl.options) {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        o.selected = opt === current;
        select.appendChild(o);
      }
      select.addEventListener("change", () => {
        this.storage.set(storageKey, select.value);
        ctrl.onChange?.(select.value);
      });
      row.appendChild(select);
    } else if (ctrl.type === "color" || ctrl.type === "text") {
      const input = document.createElement("input");
      input.type = ctrl.type;
      input.setAttribute("data-sploop-control", ctrl.key);
      input.value = this.storage.get<string>(storageKey, ctrl.defaultValue);
      input.addEventListener("change", () => {
        this.storage.set(storageKey, input.value);
        ctrl.onChange?.(input.value);
      });
      row.appendChild(input);
    } else if (ctrl.type === "keybind") {
      const btn = document.createElement("button");
      btn.setAttribute("data-sploop-control", ctrl.key);
      btn.textContent = this.storage.get<string>(storageKey, ctrl.defaultValue);
      btn.addEventListener("click", () => {
        this.clearCapture();
        btn.textContent = "Press key...";
        const capture = (ev: KeyboardEvent) => {
          ev.preventDefault();
          const parts: string[] = [];
          if (ev.ctrlKey) parts.push("Ctrl");
          if (ev.shiftKey) parts.push("Shift");
          if (ev.altKey) parts.push("Alt");
          parts.push(ev.code);
          const combo = parts.join("+");
          btn.textContent = combo;
          this.storage.set(storageKey, combo);
          ctrl.onChange?.(combo);
          this.clearCapture();
        };
        window.addEventListener("keydown", capture, true);
        this.activeCaptureCleanup = () => window.removeEventListener("keydown", capture, true);
      });
      row.appendChild(btn);
    }

    return row;
  }
}
