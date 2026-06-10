export interface Container {
  name: string;
  l: number;
  w: number;
  h: number;
  maxWeight: number;
}

export interface CargoItem {
  id: string;
  name:string;
  l: number;
  w: number;
  h: number;
  weight: number;
  quantity: number;
  stackable: boolean;
  rotatable: boolean;
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  l: number;
  w: number;
  h: number;
}

export interface LoadedItem {
  name: string;
  quantity: number;
  placements: Placement[];
}

export interface UnloadedItem {
  name: string;
  quantity: number;
  reason: string;
}

export interface ItemSummaryRow {
    code: string;
    description: string;
    itemHeight: string;
    qtyPerPack: string;
    liftingMethod: string;
    packingInstruction: string;
    weightPerPack: string;
}

export interface LoadingPlan {
  summary: string;
  volumeUtilizationPercentage: number;
  totalLoadedWeight: number;
  remainingWeightCapacity: number;
  weightDistributionSummary: string;
  itemSummaryTable: ItemSummaryRow[];
  loadedItems: LoadedItem[];
  unloadedItems: UnloadedItem[];
  loadingSteps: string[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export type AppStatus = 'idle' | 'loading' | 'chatting' | 'success' | 'error';
export type ActiveTab = 'steps' | '3d';
export type AppChat = any | null;
