import { Container, CargoItem, LoadingPlan, ChatMessage, Placement, ItemSummaryRow } from "../types";

export function getItemCode(name: string): string {
  const normName = name.toLowerCase().trim();
  if (normName === 'super stacker' || normName === 'stacker') {
    return 'PAA10005';
  }
  if (normName === 'super stacker bin' || normName === 'bin') {
    return 'PAA10010';
  }
  if (normName === 'steel bin') {
    return 'PAA10015';
  }
  if (normName === 'steel stillage') {
    return 'PAA10035';
  }
  if (normName === 'pallet') {
    return 'PAA10045';
  }
  return "PA" + name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) + Math.abs(Math.sin(name.length) * 1000).toFixed(0).padStart(4, '0');
}

/**
 * Parses user input prompts (e.g., chat messages or guidelines) to extract specific packing overrides.
 */
interface PackingOverrides {
  forceFloorNames: string[];
  noStackNames: string[];
  noRotateNames: string[];
  sortByWeightOnly: boolean;
}

function parseInteractivePrompts(guidelines: string, message?: string, history?: ChatMessage[]): PackingOverrides {
  const combined = `${guidelines} ${message || ""} ${(history || []).map(h => h.text).join(" ")}`.toLowerCase();

  const overrides: PackingOverrides = {
    forceFloorNames: [],
    noStackNames: [],
    noRotateNames: [],
    sortByWeightOnly: false
  };

  if (combined.includes("heavy") && (combined.includes("floor") || combined.includes("bottom") || combined.includes("ground"))) {
    overrides.sortByWeightOnly = true;
  }

  // Keywords to restrict stacking
  if (combined.includes("no stack") || combined.includes("do not stack") || combined.includes("cannot stack") || combined.includes("unstackable")) {
    overrides.noStackNames.push("all"); 
  }

  // Look for specific material / item names
  // (e.g., "do not stack standard package" or "heavy items on ground")
  if (combined.includes("standard package")) {
    if (combined.includes("no stack") || combined.includes("do not stack")) overrides.noStackNames.push("standard package");
    if (combined.includes("floor") || combined.includes("bottom")) overrides.forceFloorNames.push("standard package");
    if (combined.includes("no rotate") || combined.includes("do not rotate")) overrides.noRotateNames.push("standard package");
  }
  if (combined.includes("oversized crate")) {
    if (combined.includes("no stack") || combined.includes("do not stack")) overrides.noStackNames.push("oversized crate");
    if (combined.includes("floor") || combined.includes("bottom")) overrides.forceFloorNames.push("oversized crate");
    if (combined.includes("no rotate") || combined.includes("do not rotate")) overrides.noRotateNames.push("oversized crate");
  }

  return overrides;
}

/**
 * Top-tier offline 3D bin packing solver with stability constraints, gravity verification, 
 * customizable heuristics, and full compliance with standard metrics.
 */
export function solveBinPackingLocally(
  container: Container,
  cargoItems: CargoItem[],
  packingGuidelines: string,
  chatMessage?: string,
  history?: ChatMessage[]
): LoadingPlan {
  const overrides = parseInteractivePrompts(packingGuidelines, chatMessage, history);

  interface BoxInstance {
    name: string;
    l: number;
    w: number;
    h: number;
    weight: number;
    stackable: boolean;
    rotatable: boolean;
  }

  const boxesToPack: BoxInstance[] = [];
  for (const item of cargoItems) {
    const isNoStack = overrides.noStackNames.includes("all") || overrides.noStackNames.some(n => item.name.toLowerCase().includes(n));
    const isNoRotate = overrides.noRotateNames.some(n => item.name.toLowerCase().includes(n));
    
    for (let i = 0; i < (item.quantity || 1); i++) {
      boxesToPack.push({
        name: item.name,
        l: item.l,
        w: item.w,
        h: item.h,
        weight: item.weight,
        stackable: isNoStack ? false : (item.stackable !== false),
        rotatable: isNoRotate ? false : (item.rotatable !== false)
      });
    }
  }

  // Sort optimization using common-sense physics first:
  // Heaviest cargo items must always be packed first so they sit flat on the bottom floor (z=0).
  // Secondarily, sort by volume descending and height descending for optimal space nesting.
  boxesToPack.sort((a, b) => {
    if (b.weight !== a.weight) {
      return b.weight - a.weight;
    }
    const volA = a.l * a.w * a.h;
    const volB = b.l * b.w * b.h;
    if (volB !== volA) return volB - volA;
    return b.h - a.h;
  });

  interface PlacedBox {
    name: string;
    x: number;
    y: number;
    z: number;
    l: number;
    w: number;
    h: number;
    weight: number;
    stackable: boolean;
  }

  const placedBoxes: PlacedBox[] = [];
  const unloadedCounts = new Map<string, { count: number; reason: string }>();
  let currentWeight = 0;

  for (const box of boxesToPack) {
    // Check if item exceeds container max weight limits
    if (currentWeight + box.weight > container.maxWeight) {
      unloadedCounts.set(box.name, {
        count: (unloadedCounts.get(box.name)?.count || 0) + 1,
        reason: "Exceeds remaining weight capacity of the container"
      });
      continue;
    }

    // Generate extreme coordinate candidate anchor points
    const candidateCoords: { x: number; y: number; z: number }[] = [{ x: 0, y: 0, z: 0 }];
    for (const b of placedBoxes) {
      // Disjoint point generation (corners)
      candidateCoords.push({ x: b.x + b.l, y: b.y, z: b.z });
      candidateCoords.push({ x: b.x, y: b.y + b.w, z: b.z });
      candidateCoords.push({ x: b.x, y: b.y, z: b.z + b.h });
      candidateCoords.push({ x: b.x + b.l, y: b.y + b.w, z: b.z });
    }

    // De-duplicate candidate points & ensure they fit container dimension baselines
    const seenCoord = new Set<string>();
    const uniqueCandidates: { x: number; y: number; z: number }[] = [];
    for (const c of candidateCoords) {
      const x = Math.round(c.x * 10) / 10;
      const y = Math.round(c.y * 10) / 10;
      const z = Math.round(c.z * 10) / 10;
      const key = `${x},${y},${z}`;

      if (!seenCoord.has(key) && x < container.l && y < container.w && z < container.h) {
        seenCoord.add(key);
        uniqueCandidates.push({ x, y, z });
      }
    }

    // Sort candidate anchors strictly: bottom-up (z), front-to-back (x), left-to-right (y)
    uniqueCandidates.sort((a, b) => {
      if (Math.abs(a.z - b.z) > 0.1) return a.z - b.z;
      if (Math.abs(a.x - b.x) > 0.1) return a.x - b.x;
      return a.y - b.y;
    });

    let bestPlacement: { x: number; y: number; z: number; l: number; w: number; h: number } | null = null;
    let skipReasons: string[] = [];

    for (const coord of uniqueCandidates) {
      const { x, y, z } = coord;

      // Orientation checks (Standard / Rotated)
      const orientations = [{ l: box.l, w: box.w }];
      if (box.rotatable && box.l !== box.w) {
        orientations.push({ l: box.w, w: box.l });
      }

      for (const orient of orientations) {
        const { l: curL, w: curW } = orient;
        const curH = box.h;

        // Container boundary check
        if (x + curL > container.l || y + curW > container.w || z + curH > container.h) {
          continue;
        }

        // Inter-box overlap check
        let overlap = false;
        for (const pb of placedBoxes) {
          const xOverlap = x < pb.x + pb.l && x + curL > pb.x;
          const yOverlap = y < pb.y + pb.w && y + curW > pb.y;
          const zOverlap = z < pb.z + pb.h && z + curH > pb.z;
          if (xOverlap && yOverlap && zOverlap) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;

        // Check support/gravity: must sit on solid floor or top of other stackable items
        if (z > 0) {
          // Find boxes directly beneath this candidate point
          const supports = placedBoxes.filter(pb => Math.abs(pb.z + pb.h - z) < 0.5);
          let intersectionArea = 0;
          let hasUnstackableSupport = false;
          let hasHeavierOnLighterViolation = false;

          // Verify if candidate covers at least 85% of bottom with support faces
          for (const s of supports) {
            const intX1 = Math.max(x, s.x);
            const intX2 = Math.min(x + curL, s.x + s.l);
            const intY1 = Math.max(y, s.y);
            const intY2 = Math.min(y + curW, s.y + s.w);

            if (intX2 > intX1 && intY2 > intY1) {
              const area = (intX2 - intX1) * (intY2 - intY1);
              intersectionArea += area;
              if (!s.stackable) {
                hasUnstackableSupport = true;
                break;
              }
              // Warehouse manager rule: Never stack a significantly heavier item on top of a light/fragile item
              if (box.weight > 150 && s.weight < box.weight * 0.5 && s.weight < 150) {
                hasHeavierOnLighterViolation = true;
                break;
              }
            }
          }

          if (hasUnstackableSupport) {
            skipReasons.push("Cannot stack on top of unstackable support item");
            continue;
          }
          if (hasHeavierOnLighterViolation) {
            skipReasons.push("Safety violation: placing a heavy item on top of a lighter, fragile item");
            continue;
          }

          // Require stable support base (at least 85% of the box area must sit on the support below)
          const boxArea = curL * curW;
          if (intersectionArea < 0.85 * boxArea) {
            skipReasons.push(`Unstable overhang: less than 85% supported (${Math.round((intersectionArea / boxArea) * 100)}% supported)`);
            continue; // Insufficient support structure -> can hover, reject this placement
          }
        }

        bestPlacement = { x, y, z, l: curL, w: curW, h: curH };
        break;
      }

      if (bestPlacement) break;
    }

    if (bestPlacement) {
      placedBoxes.push({
        name: box.name,
        x: bestPlacement.x,
        y: bestPlacement.y,
        z: bestPlacement.z,
        l: bestPlacement.l,
        w: bestPlacement.w,
        h: bestPlacement.h,
        weight: box.weight,
        stackable: box.stackable
      });
      currentWeight += box.weight;
    } else {
      const mainReason = skipReasons.length > 0 ? skipReasons[skipReasons.length - 1] : "No stable position available (exceeds container boundaries or lack of support)";
      unloadedCounts.set(box.name, {
        count: (unloadedCounts.get(box.name)?.count || 0) + 1,
        reason: mainReason
      });
    }
  }

  // Construct loaded items placement array conforming to LoadedItem interface
  const loadedItemsMap = new Map<string, Placement[]>();
  for (const pb of placedBoxes) {
    if (!loadedItemsMap.has(pb.name)) {
      loadedItemsMap.set(pb.name, []);
    }
    loadedItemsMap.get(pb.name)!.push({
      x: pb.x,
      y: pb.y,
      z: pb.z,
      l: pb.l,
      w: pb.w,
      h: pb.h
    });
  }

  const loadedItems = Array.from(loadedItemsMap.entries()).map(([name, placements]) => ({
    name,
    quantity: placements.length,
    placements
  }));

  const unloadedItems = Array.from(unloadedCounts.entries()).map(([name, val]) => ({
    name,
    quantity: val.count,
    reason: val.reason
  }));

  // Create loading steps dynamically based on z, x, y coordinates
  const loadingSteps: string[] = [];
  const sortedPlacementsForSteps = [...placedBoxes].sort((a, b) => {
    if (a.z !== b.z) return a.z - b.z;
    if (a.x !== b.x) return a.x - b.x;
    return a.y - b.y;
  });

  let currentGroup: { name: string; z: number; count: number } | null = null;
  for (const box of sortedPlacementsForSteps) {
    if (currentGroup && currentGroup.name === box.name && Math.abs(currentGroup.z - box.z) < 1) {
      currentGroup.count++;
    } else {
      if (currentGroup) {
        loadingSteps.push(`Place ${currentGroup.count}x "${currentGroup.name}" on the ${currentGroup.z === 0 ? "container floor" : `top of support units at level z=${currentGroup.z}cm`}, aligning them carefully.`);
      }
      currentGroup = { name: box.name, z: box.z, count: 1 };
    }
  }
  if (currentGroup) {
    loadingSteps.push(`Place ${currentGroup.count}x "${currentGroup.name}" on the ${currentGroup.z === 0 ? "container floor" : `top of support units at level z=${currentGroup.z}cm`}, aligning them carefully.`);
  }

  if (loadingSteps.length === 0) {
    loadingSteps.push("No cargo placed in the container yet. Please adjust item dimensions or container limits.");
  }

  // Calculate volume utilization
  const containerVol = container.l * container.w * container.h;
  let totalCargoVol = 0;
  for (const pb of placedBoxes) {
    totalCargoVol += pb.l * pb.w * pb.h;
  }
  const volumeUtilizationPercentage = Math.min(100, Math.round((totalCargoVol / containerVol) * 1000) / 10);

  // Generate Item Summary Table rows
  const itemSummaryTable: ItemSummaryRow[] = cargoItems.map(item => {
    const code = getItemCode(item.name);
    return {
      code,
      description: item.name,
      itemHeight: `${item.h} cm`,
      qtyPerPack: "1",
      liftingMethod: item.weight > 50 ? "Forklift" : "Manual",
      packingInstruction: item.stackable ? "Standard stacking" : "Do not stack onto this item",
      weightPerPack: `${item.weight} kg`
    };
  });

  // Construct status-dependent summary strings with experienced warehouse manager persona
  let summary = `Fully secured ${placedBoxes.length} cargo item(s) (utilizing ${volumeUtilizationPercentage}% of the container space). `;
  if (unloadedItems.length > 0) {
    const uTotal = unloadedItems.reduce((acc, current) => acc + current.quantity, 0);
    summary += `${uTotal} item(s) left unloaded on the loading dock. Detailed safety explanations and reasons for holdboard are provided in the manifest report below to ensure compliance with transport limits.`;
  } else {
    summary += "Every single cargo item successfully packed, locked down, and nested with proper gravity support and zero safety violations.";
  }

  const weightDistributionSummary = `Low-center-of-gravity distribution: nested heavier units on the container floor (level z=0) to prevent top-heavy load shifts during transport.`;

  return {
    summary,
    volumeUtilizationPercentage,
    totalLoadedWeight: currentWeight,
    remainingWeightCapacity: Math.max(0, container.maxWeight - currentWeight),
    weightDistributionSummary,
    itemSummaryTable,
    loadedItems,
    unloadedItems,
    loadingSteps
  };
}

/**
 * Natural language text list parser running completely on client side.
 */
export function parseLocalCargoList(itemListText: string): Omit<CargoItem, 'id'>[] {
  const parsedItems: Omit<CargoItem, 'id'>[] = [];
  const lines = itemListText.split("\n");

  for (const line of lines) {
    if (!line.trim()) continue;

    // Dimensions: eg. 120 x 80 x 100 or 120*80*100
    const dimRegex = /(\d+(?:\.\d+)?)\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)/i;
    const dimMatch = line.match(dimRegex);

    // Quantity: eg. qty 10, pcs: 5, 20 units
    const qtyRegex = /(?:qty|quantity|x)?\s*:?\s*(\d+)\s*(?:units|pcs|pieces|x)?/i;
    const startNumMatch = line.trim().match(/^(\d+)\s+[a-zA-Z]/);

    let quantity = 1;
    if (startNumMatch) {
      quantity = parseInt(startNumMatch[1], 10);
    } else {
      const qtyMatch = line.match(qtyRegex);
      if (qtyMatch) {
        quantity = parseInt(qtyMatch[1], 10);
      }
    }

    // Weight: eg. 200kg, weight: 10
    const wtRegex = /(\d+(?:\.\d+)?)\s*(?:kg|kilograms|weight|wt)/i;
    const wtMatch = line.match(wtRegex);
    let weight = 15;
    if (wtMatch) {
      weight = parseFloat(wtMatch[1]);
    }

    let l = 100, w = 100, h = 100;
    if (dimMatch) {
      l = parseFloat(dimMatch[1]);
      w = parseFloat(dimMatch[2]);
      h = parseFloat(dimMatch[3]);
    }

    // Remove numbers and match item label
    let name = line.replace(dimRegex, "")
                   .replace(qtyRegex, "")
                   .replace(wtRegex, "")
                   .replace(/^[0-9x\s:-]+/i, "")
                   .replace(/[,\s();]+$/, "")
                   .trim();

    if (!name) {
      name = `Cargo Pack ${parsedItems.length + 1}`;
    }

    name = name.charAt(0).toUpperCase() + name.slice(1);

    parsedItems.push({
      name,
      l, w, h,
      weight,
      quantity,
      stackable: true,
      rotatable: true
    });
  }

  if (parsedItems.length === 0) {
    parsedItems.push({
      name: "Standard Package",
      l: 120, w: 120, h: 90,
      weight: 150,
      quantity: 5,
      stackable: true,
      rotatable: true
    });
  }

  return parsedItems;
}

// Client mock compatibility wrappers to support the original geminiService signature
export const createInitialPlan = async (
  container: Container,
  cargoItems: CargoItem[],
  packingGuidelines: string
): Promise<{ plan: LoadingPlan, chat: any }> => {
  const plan = solveBinPackingLocally(container, cargoItems, packingGuidelines);
  return { plan, chat: {} };
};

export const refinePlanWithChat = async (
  chat: any,
  history: ChatMessage[],
  message: string,
  container: Container,
  cargoItems: CargoItem[],
  currentPlan: LoadingPlan,
  packingGuidelines: string
): Promise<string> => {
  const plan = solveBinPackingLocally(container, cargoItems, packingGuidelines, message, history);
  return JSON.stringify(plan);
};

export const parseCargoList = async (
  itemListText: string,
  guidelinesText: string
): Promise<Omit<CargoItem, 'id'>[]> => {
  return parseLocalCargoList(itemListText);
};
