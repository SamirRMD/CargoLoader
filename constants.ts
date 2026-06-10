import { Container, CargoItem } from './types';

export const CONTAINER_TYPES: Container[] = [
  { name: '20ft Standard', l: 589.8, w: 235.2, h: 239.3, maxWeight: 28180 },
  { name: '40ft Standard', l: 1203.2, w: 235.2, h: 239.3, maxWeight: 28750 },
  { name: '40ft High Cube', l: 1203.2, w: 235.2, h: 269.8, maxWeight: 28600 },
];

export const CARGO_ITEM_TEMPLATES: Omit<CargoItem, 'id'>[] = [
    {
        name: 'Super Stacker',
        l: 120, w: 120, h: 90,
        weight: 500, quantity: 1,
        stackable: true, rotatable: false,
    },
    {
        name: 'Super Stacker Bin',
        l: 120, w: 120, h: 90,
        weight: 500, quantity: 1,
        stackable: true, rotatable: false,
    },
    {
        name: 'Steel Bin',
        l: 120, w: 120, h: 90,
        weight: 500, quantity: 1,
        stackable: true, rotatable: false,
    },
    {
        name: 'Steel Stillage',
        l: 100, w: 100, h: 70,
        weight: 500, quantity: 1,
        stackable: true, rotatable: false,
    },
    {
        name: 'Pallet',
        l: 120, w: 120, h: 120,
        weight: 500, quantity: 1,
        stackable: true, rotatable: false,
    }
];


export const INITIAL_CARGO_ITEMS: Omit<CargoItem, 'id'>[] = [
  CARGO_ITEM_TEMPLATES[0],
  CARGO_ITEM_TEMPLATES[1],
  CARGO_ITEM_TEMPLATES[3]
];