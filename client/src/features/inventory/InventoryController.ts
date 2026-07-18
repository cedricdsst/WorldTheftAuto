import { WEAPON_DEFINITIONS, type InventoryState } from "@mmo/shared";

export class InventoryController {
  private state?: InventoryState;
  private readonly hotbar = document.querySelector<HTMLElement>("#hotbar")!;
  private readonly panel = document.querySelector<HTMLElement>("#inventory-panel")!;
  private readonly grid = document.querySelector<HTMLElement>("#inventory-grid")!;

  constructor(private readonly onSelectionChanged: (slot: number) => void) {}

  get selectedQuickSlot(): number { return this.state?.selectedQuickSlot ?? 0; }

  update(state: InventoryState): void {
    this.state = state;
    this.renderHotbar();
    this.renderInventory();
  }

  select(index: number): void {
    if (!this.state || index < 0 || index >= 4 || index === this.state.selectedQuickSlot) return;
    this.state = { ...this.state, selectedQuickSlot: index };
    this.onSelectionChanged(index);
    this.renderHotbar();
  }

  cycle(direction: number): void {
    this.select((this.selectedQuickSlot + direction + 4) % 4);
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) document.exitPointerLock();
  }

  private renderHotbar(): void {
    if (!this.state) return;
    this.hotbar.replaceChildren(...this.state.quickSlots.map((inventoryIndex, quickIndex) => this.createSlot(inventoryIndex, quickIndex, quickIndex === this.state!.selectedQuickSlot)));
  }

  private renderInventory(): void {
    if (!this.state) return;
    this.grid.replaceChildren(...this.state.slots.map((_, index) => this.createSlot(index)));
  }

  private createSlot(inventoryIndex: number | null, quickIndex?: number, selected=false): HTMLElement {
    const element = document.createElement("div");
    element.className = `inventory-slot${selected ? " selected" : ""}`;
    const slot = inventoryIndex == null ? null : this.state?.slots[inventoryIndex];
    if (quickIndex != null) element.insertAdjacentHTML("beforeend", `<span class="key">${quickIndex + 1}</span>`);
    if (slot) {
      const definition = WEAPON_DEFINITIONS[slot.itemId];
      element.dataset.item = slot.itemId;
      element.insertAdjacentHTML("beforeend", `<span class="item-shape"></span><span class="label">${definition.name}</span>`);
    }
    return element;
  }
}
