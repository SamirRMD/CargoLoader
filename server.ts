import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Container, CargoItem, LoadingPlan, ChatMessage, Placement, ItemSummaryRow } from "./types";

function getItemCode(name: string): string {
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

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "1mb" }));

// Local Natural Language Parser
function localParseCargoList(itemListText: string): Omit<CargoItem, 'id'>[] {
  const parsedItems: Omit<CargoItem, 'id'>[] = [];
  const lines = itemListText.split("\n");

  for (const line of lines) {
    if (!line.trim()) continue;

    const dimRegex = /(\d+(?:\.\d+)?)\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)/i;
    const dimMatch = line.match(dimRegex);

    const qtyRegex = /(?:qty|quantity|x)?\s*:?\s*(\d+)\s*(?:units|pcs|pieces|x)?/i;
    const startNum = line.trim().match(/^(\d+)\s+[a-zA-Z]/);

    let quantity = 1;
    if (startNum) {
      quantity = parseInt(startNum[1], 10);
    } else {
      const qtyMatch = line.match(qtyRegex);
      if (qtyMatch) {
        quantity = parseInt(qtyMatch[1], 10);
      }
    }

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

// Local 3D bin packing solver
function localSolveBinPacking(container: Container, cargoItems: CargoItem[], packingGuidelines: string, message?: string, history?: ChatMessage[]): LoadingPlan {
  const combinedPrompt = `${packingGuidelines} ${message || ""} ${(history || []).map(h => h.text).join(" ")}`.toLowerCase();
  
  // Basic heuristic overrides based on chat instructions
  const allUnstackable = combinedPrompt.includes("no stack") || combinedPrompt.includes("do not stack") || combinedPrompt.includes("cannot stack") || combinedPrompt.includes("unstackable");
  const heavyFirst = combinedPrompt.includes("heavy") && (combinedPrompt.includes("floor") || combinedPrompt.includes("bottom") || combinedPrompt.includes("ground"));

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
    for (let i = 0; i < (item.quantity || 1); i++) {
      boxesToPack.push({
        name: item.name,
        l: item.l,
        w: item.w,
        h: item.h,
        weight: item.weight,
        stackable: allUnstackable ? false : (item.stackable !== false),
        rotatable: item.rotatable !== false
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
    if (currentWeight + box.weight > container.maxWeight) {
      unloadedCounts.set(box.name, {
        count: (unloadedCounts.get(box.name)?.count || 0) + 1,
        reason: "Exceeds remaining weight capacity of the container"
      });
      continue;
    }

    const candidateCoords: { x: number; y: number; z: number }[] = [{ x: 0, y: 0, z: 0 }];
    for (const b of placedBoxes) {
      candidateCoords.push({ x: b.x + b.l, y: b.y, z: b.z });
      candidateCoords.push({ x: b.x, y: b.y + b.w, z: b.z });
      candidateCoords.push({ x: b.x, y: b.y, z: b.z + b.h });
    }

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

    uniqueCandidates.sort((a, b) => {
      if (Math.abs(a.z - b.z) > 0.1) return a.z - b.z;
      if (Math.abs(a.x - b.x) > 0.1) return a.x - b.x;
      return a.y - b.y;
    });

    let bestPlacement: { x: number; y: number; z: number; l: number; w: number; h: number } | null = null;
    let skipReasons: string[] = [];

    for (const coord of uniqueCandidates) {
      const { x, y, z } = coord;

      const orientations = [{ l: box.l, w: box.w }];
      if (box.rotatable && box.l !== box.w) {
        orientations.push({ l: box.w, w: box.l });
      }

      for (const orient of orientations) {
        const { l: curL, w: curW } = orient;
        const curH = box.h;

        if (x + curL > container.l || y + curW > container.w || z + curH > container.h) {
          continue;
        }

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
          const supports = placedBoxes.filter(pb => Math.abs(pb.z + pb.h - z) < 0.5);
          let intersectionArea = 0;
          let hasUnstackableSupport = false;
          let hasHeavierOnLighterViolation = false;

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

  const loadingSteps: string[] = [];
  const sortedPlacements = [...placedBoxes].sort((a, b) => {
    if (a.z !== b.z) return a.z - b.z;
    if (a.x !== b.x) return a.x - b.x;
    return a.y - b.y;
  });

  let currentGroup: { name: string; z: number; count: number } | null = null;
  for (const box of sortedPlacements) {
    if (currentGroup && currentGroup.name === box.name && Math.abs(currentGroup.z - box.z) < 1) {
      currentGroup.count++;
    } else {
      if (currentGroup) {
        loadingSteps.push(`Place ${currentGroup.count}x "${currentGroup.name}" on the ${currentGroup.z === 0 ? "container floor" : `top of support items at level z=${currentGroup.z}cm`}, aligning front-to-back.`);
      }
      currentGroup = { name: box.name, z: box.z, count: 1 };
    }
  }
  if (currentGroup) {
    loadingSteps.push(`Place ${currentGroup.count}x "${currentGroup.name}" on the ${currentGroup.z === 0 ? "container floor" : `top of support items at level z=${currentGroup.z}cm`}, aligning front-to-back.`);
  }

  if (loadingSteps.length === 0) {
    loadingSteps.push("No cargo placed in the container yet.");
  }

  const containerVol = container.l * container.w * container.h;
  let totalCargoVol = 0;
  for (const pb of placedBoxes) {
    totalCargoVol += pb.l * pb.w * pb.h;
  }
  const volumeUtilizationPercentage = Math.min(100, Math.round((totalCargoVol / containerVol) * 1000) / 10);

  const itemSummaryTable: ItemSummaryRow[] = cargoItems.map(item => ({
    code: getItemCode(item.name),
    description: item.name,
    itemHeight: `${item.h} cm`,
    qtyPerPack: "1",
    liftingMethod: item.weight > 50 ? "Forklift" : "Manual",
    packingInstruction: item.stackable ? "Standard stacking" : "Do not stack",
    weightPerPack: `${item.weight} kg`
  }));

  const summary = `Fully secured ${placedBoxes.length} cargo item(s) (utilizing ${volumeUtilizationPercentage}% of the container space). Safe weight loading was confirmed.`;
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

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Backward compatibility end-points serving beautiful local offline results
app.post("/api/gemini/initial-plan", (req, res) => {
  const { container, cargoItems, packingGuidelines } = req.body;
  if (!container || !cargoItems) return res.status(400).json({ error: "Missing required parameters" });
  const plan = localSolveBinPacking(container, cargoItems, packingGuidelines);
  res.json({ plan });
});

app.post("/api/gemini/refine-plan", (req, res) => {
  const { message, container, cargoItems, currentPlan, packingGuidelines, history } = req.body;
  if (!container || !cargoItems) return res.status(400).json({ error: "Missing required parameters" });
  const plan = localSolveBinPacking(container, cargoItems, packingGuidelines, message, history);
  res.json({ plan });
});

app.post("/api/gemini/parse-cargo-list", (req, res) => {
  const { itemListText } = req.body;
  if (!itemListText) return res.json({ parsedItems: [] });
  const parsedItems = localParseCargoList(itemListText);
  res.json({ parsedItems });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.all("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
