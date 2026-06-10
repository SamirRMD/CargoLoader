
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { Container, LoadedItem, CargoItem, ItemSummaryRow } from '../types';

declare const d3: any;

interface Visualization3DProps {
  container: Container;
  loadedItems: LoadedItem[];
  cargoItems: CargoItem[];
  itemSummaryTable: ItemSummaryRow[];
  pdfRenderConfig?: { rotation?: { yaw: number, pitch: number }, labels: boolean } | null;
}

const Visualization3D: React.FC<Visualization3DProps> = ({ container, loadedItems, cargoItems, itemSummaryTable, pdfRenderConfig }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const rotation = useRef({ yaw: 0, pitch: -75 });
  const zoom = useRef(1);
  const colorScale = d3.scaleOrdinal(d3.schemeCategory10);
  const [tooltip, setTooltip] = useState<{ visible: boolean; content: string; x: number; y: number } | null>(null);

  const drawScene = useCallback(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    const parent = svg.node().parentElement;
    if (!parent) return;

    const width = parent.clientWidth;
    const height = parent.clientHeight;
    svg.attr('width', width).attr('height', height);

    const margin = { top: 20, right: 20, bottom: 20, left: 20 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;

    let chart = svg.select("g.chart-area");
    if (chart.empty()) {
      chart = svg.append("g").attr("class", "chart-area");
    }
    chart.attr('transform', `translate(${margin.left}, ${margin.top})`);
    chart.selectAll('*').remove();

    const maxDim = Math.max(container.l, container.w, container.h);
    const scale = (Math.min(chartWidth, chartHeight) / maxDim) * 1.0 * zoom.current;
    const origin = { x: chartWidth / 2, y: chartHeight / 2 - 40 };
    
    const currentRotation = pdfRenderConfig && pdfRenderConfig.rotation ? pdfRenderConfig.rotation : rotation.current;

    const project = (p: {x: number, y: number, z: number}) => {
        let { x, y, z } = p;
        x -= container.l / 2;
        y -= container.w / 2;
        z -= container.h / 2;

        const rad = Math.PI / 180;
        const yaw = currentRotation.yaw * rad;
        const pitch = currentRotation.pitch * rad;

        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

        // Standard 3D projection where:
        // x is Length (horizontal right)
        // y is Width (depth into screen)
        // z is Height (vertical up)
        const x1 = x * cosY - y * sinY;
        const y1 = x * sinY + y * cosY;
        const z1 = z;

        const x2 = x1;
        const y2 = y1 * cosP - z1 * sinP;
        const z2 = y1 * sinP + z1 * cosP;
        
        return { x: origin.x + x2 * scale, y: origin.y - y2 * scale, z: z2 };
    };

    const lightSource = { x: 0.5, y: -1, z: 2 }; // Light from top-left-front
    const lightVector = { 
        x: lightSource.x / Math.sqrt(lightSource.x**2 + lightSource.y**2 + lightSource.z**2),
        y: lightSource.y / Math.sqrt(lightSource.x**2 + lightSource.y**2 + lightSource.z**2),
        z: lightSource.z / Math.sqrt(lightSource.x**2 + lightSource.y**2 + lightSource.z**2)
    };

    const getShading = (normal: {x: number, y: number, z: number}) => {
        const dotProduct = normal.x * lightVector.x + normal.y * lightVector.y + normal.z * lightVector.z;
        return Math.max(0.3, Math.min(1, 0.5 + dotProduct * 0.7)); // Ambient + diffuse
    };

    const createCuboid = (c: {x: number, y: number, z: number, l: number, w: number, h: number}, color: string, opacity = 1, itemInfo: any = null, itemInstanceId: string | null = null) => {
        const { x, y, z, l, w, h } = c;
        const points = [
          {x, y, z}, {x:x+l, y, z}, {x:x+l, y:y+w, z}, {x, y:y+w, z},
          {x, y, z:z+h}, {x:x+l, y, z:z+h}, {x:x+l, y:y+w, z:z+h}, {x, y:y+w, z:z+h}
        ];
        
        const faces = [
            { points: [points[0], points[1], points[5], points[4]], normal: {x:0, y:-1, z:0} }, // front
            { points: [points[3], points[2], points[6], points[7]], normal: {x:0, y:1, z:0} }, // back
            { points: [points[1], points[2], points[6], points[5]], normal: {x:1, y:0, z:0} }, // right
            { points: [points[0], points[3], points[7], points[4]], normal: {x:-1, y:0, z:0} }, // left
            { points: [points[4], points[5], points[6], points[7]], normal: {x:0, y:0, z:1} }, // top
            { points: [points[0], points[1], points[2], points[3]], normal: {x:0, y:0, z:-1} }, // bottom
        ];

        return faces.map(face => {
            const projectedPoints = face.points.map(project);
            const avgZ = projectedPoints.reduce((sum, p) => sum + p.z, 0) / 4;
            const shade = getShading(face.normal);
            const finalColor = d3.color(color).brighter(shade - 1).toString();
            return { points: projectedPoints, color: finalColor, opacity, depth: avgZ, itemInfo, itemInstanceId };
        });
    };
    
    let allFaces: any[] = [];
    
    // Set opacity for items. For PDF, make them transparent to see through.
    const itemOpacity = pdfRenderConfig ? 0.75 : 1.0;

    // Add cargo items
    loadedItems.forEach(itemType => {
      const color = colorScale(itemType.name);
      const originalItem = cargoItems.find(ci => ci.name === itemType.name);
      
      itemType.placements.forEach((placement, index) => {
        const itemInstanceId = `${itemType.name.replace(/\s+/g, '-')}-${index}`;
        const itemInfo = originalItem ? {
            name: itemType.name,
            l: placement.l,
            w: placement.w,
            h: placement.h,
            weight: originalItem.weight
        } : null;
        
        const cuboidFaces = createCuboid(placement, color, itemOpacity, itemInfo, itemInstanceId);
        allFaces.push(...cuboidFaces);
      });
    });

    // Container geometry: draw back, left, right, top, and floor with custom opacities to simulate a realistic loading container
    const steelColor = '#cbd5e1'; // Premium bright silver shipping container look
    const railThickness = 6;

    // Thick steel frames of the shipping container along all 12 edges
    const frameBeams = [
        // Bottom perimeter rails
        { x: -railThickness, y: -railThickness, z: -railThickness, l: container.l + railThickness * 2, w: railThickness, h: railThickness },
        { x: -railThickness, y: container.w, z: -railThickness, l: container.l + railThickness * 2, w: railThickness, h: railThickness },
        { x: -railThickness, y: 0, z: -railThickness, l: railThickness, w: container.w, h: railThickness },
        { x: container.l, y: 0, z: -railThickness, l: railThickness, w: container.w, h: railThickness },
        // Top perimeter rails
        { x: -railThickness, y: -railThickness, z: container.h, l: container.l + railThickness * 2, w: railThickness, h: railThickness },
        { x: -railThickness, y: container.w, z: container.h, l: container.l + railThickness * 2, w: railThickness, h: railThickness },
        { x: -railThickness, y: 0, z: container.h, l: railThickness, w: container.w, h: railThickness },
        { x: container.l, y: 0, z: container.h, l: railThickness, w: container.w, h: railThickness },
        // Vertical Corner Posts
        { x: -railThickness, y: -railThickness, z: 0, l: railThickness, w: railThickness, h: container.h },
        { x: -railThickness, y: container.w, z: 0, l: railThickness, w: railThickness, h: container.h },
        { x: container.l, y: -railThickness, z: 0, l: railThickness, w: railThickness, h: container.h },
        { x: container.l, y: container.w, z: 0, l: railThickness, w: railThickness, h: container.h }
    ];

    frameBeams.forEach(beam => {
        const beamFaces = createCuboid(beam, '#94a3b8', pdfRenderConfig ? 0.35 : 0.85, null, 'container-frame');
        beamFaces.forEach(f => {
            f.stroke = '#475569';
            f.strokeWidth = 0.8;
            f.strokeOpacity = 0.85;
        });
        allFaces.push(...beamFaces);
    });

    // Sleek metallic silver ribbed floor panels (replacing wooden timber planks to match silver design)
    const panelCount = 12;
    const panelW = container.w / panelCount;
    for (let j = 0; j < panelCount; j++) {
        const y1 = j * panelW;
        const y2 = (j + 1) * panelW;
        const panelColor = j % 2 === 0 ? '#e2e8f0' : '#cbd5e1';
        const floorPts = [
            {x: 0, y: y1, z: 0},
            {x: container.l, y: y1, z: 0},
            {x: container.l, y: y2, z: 0},
            {x: 0, y: y2, z: 0}
        ];
        const projectedPoints = floorPts.map(project);
        const avgZ = projectedPoints.reduce((sum, p) => sum + p.z, 0) / 4;
        allFaces.push({
            points: projectedPoints,
            color: panelColor,
            opacity: pdfRenderConfig?.labels ? 0.08 : 0.22, // Faint metallic base
            depth: avgZ,
            itemInfo: null,
            itemInstanceId: null,
            stroke: '#94a3b8',
            strokeWidth: 0.5,
            strokeOpacity: 0.35
        });
    }

    // Corrugated LEFT Wall: draw vertical ribs for maximum industrial fidelity + view transparency
    const lFluteW = Math.max(15, container.l / 22);
    const lFluteDepth = 2.5;
    for (let i = 0; i * lFluteW < container.l; i++) {
        const x1 = i * lFluteW;
        const x2 = Math.min(container.l, (i + 0.5) * lFluteW);
        const x3 = Math.min(container.l, (i + 1) * lFluteW);

        // Inner panel (y = 0)
        const p1 = [{x: x1, y: 0, z: 0}, {x: x2, y: 0, z: 0}, {x: x2, y: 0, z: container.h}, {x: x1, y: 0, z: container.h}];
        // Join panel
        const p2 = [{x: x2, y: 0, z: 0}, {x: x2, y: -lFluteDepth, z: 0}, {x: x2, y: -lFluteDepth, z: container.h}, {x: x2, y: 0, z: container.h}];
        // Outer panel (y = -lFluteDepth)
        const p3 = [{x: x2, y: -lFluteDepth, z: 0}, {x: x3, y: -lFluteDepth, z: 0}, {x: x3, y: -lFluteDepth, z: container.h}, {x: x2, y: -lFluteDepth, z: container.h}];
        // Join panel
        const p4 = [{x: x3, y: -lFluteDepth, z: 0}, {x: x3, y: 0, z: 0}, {x: x3, y: 0, z: container.h}, {x: x3, y: -lFluteDepth, z: container.h}];

        [
            {pts: p1, norm: {x: 0, y: -1, z: 0}},
            {pts: p2, norm: {x: 1, y: 0, z: 0}},
            {pts: p3, norm: {x: 0, y: -1, z: 0}},
            {pts: p4, norm: {x: -1, y: 0, z: 0}}
        ].forEach(f => {
            const projPoints = f.pts.map(project);
            const avgZ = projPoints.reduce((sum, p) => sum + p.z, 0) / 4;
            const shade = getShading(f.norm);
            const col = d3.color('#e2e8f0').brighter(shade - 0.95).toString();
            allFaces.push({
                points: projPoints,
                color: col,
                opacity: pdfRenderConfig?.labels ? 0.01 : 0.02, // 98% transparent glass side
                depth: avgZ,
                itemInfo: null,
                itemInstanceId: null,
                stroke: '#94a3b8',
                strokeWidth: 0.4,
                strokeOpacity: 0.18
            });
        });
    }

    // Corrugated RIGHT Wall: draw vertical ribs
    for (let i = 0; i * lFluteW < container.l; i++) {
        const x1 = i * lFluteW;
        const x2 = Math.min(container.l, (i + 0.5) * lFluteW);
        const x3 = Math.min(container.l, (i + 1) * lFluteW);

        // Inner panel (y = w)
        const p1 = [{x: x1, y: container.w, z: 0}, {x: x2, y: container.w, z: 0}, {x: x2, y: container.w, z: container.h}, {x: x1, y: container.w, z: container.h}];
        // Join panel
        const p2 = [{x: x2, y: container.w, z: 0}, {x: x2, y: container.w + lFluteDepth, z: 0}, {x: x2, y: container.w + lFluteDepth, z: container.h}, {x: x2, y: container.w, z: container.h}];
        // Outer panel (y = w + lFluteDepth)
        const p3 = [{x: x2, y: container.w + lFluteDepth, z: 0}, {x: x3, y: container.w + lFluteDepth, z: 0}, {x: x3, y: container.w + lFluteDepth, z: container.h}, {x: x2, y: container.w + lFluteDepth, z: container.h}];
        // Join panel
        const p4 = [{x: x3, y: container.w + lFluteDepth, z: 0}, {x: x3, y: container.w, z: 0}, {x: x3, y: container.w, z: container.h}, {x: x3, y: container.w + lFluteDepth, z: container.h}];

        [
            {pts: p1, norm: {x: 0, y: 1, z: 0}},
            {pts: p2, norm: {x: 1, y: 0, z: 0}},
            {pts: p3, norm: {x: 0, y: 1, z: 0}},
            {pts: p4, norm: {x: -1, y: 0, z: 0}}
        ].forEach(f => {
            const projPoints = f.pts.map(project);
            const avgZ = projPoints.reduce((sum, p) => sum + p.z, 0) / 4;
            const shade = getShading(f.norm);
            const col = d3.color('#e2e8f0').brighter(shade - 0.95).toString();
            allFaces.push({
                points: projPoints,
                color: col,
                opacity: pdfRenderConfig?.labels ? 0.01 : 0.02, // 98% transparent glass side
                depth: avgZ,
                itemInfo: null,
                itemInstanceId: null,
                stroke: '#94a3b8',
                strokeWidth: 0.4,
                strokeOpacity: 0.18
            });
        });
    }

    // Corrugated BACK Wall (Nose, at x = 0)
    const wFluteW = Math.max(15, container.w / 14);
    const wFluteDepth = 2.5;
    for (let i = 0; i * wFluteW < container.w; i++) {
        const y1 = i * wFluteW;
        const y2 = Math.min(container.w, (i + 0.5) * wFluteW);
        const y3 = Math.min(container.w, (i + 1) * wFluteW);

        // Inner panel (x = 0)
        const p1 = [{x: 0, y: y1, z: 0}, {x: 0, y: y2, z: 0}, {x: 0, y: y2, z: container.h}, {x: 0, y: y1, z: container.h}];
        // Join panel
        const p2 = [{x: 0, y: y2, z: 0}, {x: -wFluteDepth, y: y2, z: 0}, {x: -wFluteDepth, y: y2, z: container.h}, {x: 0, y: y2, z: container.h}];
        // Outer panel (x = -wFluteDepth)
        const p3 = [{x: -wFluteDepth, y: y2, z: 0}, {x: -wFluteDepth, y: y3, z: 0}, {x: -wFluteDepth, y: y3, z: container.h}, {x: -wFluteDepth, y: y2, z: container.h}];
        // Join panel
        const p4 = [{x: -wFluteDepth, y: y3, z: 0}, {x: 0, y: y3, z: 0}, {x: 0, y: y3, z: container.h}, {x: -wFluteDepth, y: y3, z: container.h}];

        [
            {pts: p1, norm: {x: -1, y: 0, z: 0}},
            {pts: p2, norm: {x: 0, y: -1, z: 0}},
            {pts: p3, norm: {x: -1, y: 0, z: 0}},
            {pts: p4, norm: {x: 0, y: 1, z: 0}}
        ].forEach(f => {
            const projPoints = f.pts.map(project);
            const avgZ = projPoints.reduce((sum, p) => sum + p.z, 0) / 4;
            const shade = getShading(f.norm);
            const col = d3.color('#cbd5e1').brighter(shade - 0.95).toString();
            allFaces.push({
                points: projPoints,
                color: col,
                opacity: pdfRenderConfig?.labels ? 0.04 : 0.06, // Slightly solid far wall to give 3D depth, but mostly glassy
                depth: avgZ,
                itemInfo: null,
                itemInstanceId: null,
                stroke: '#94a3b8',
                strokeWidth: 0.4,
                strokeOpacity: 0.25
            });
        });
    }

    // Corrugated ROOF Panel (Ceiling, at z = h)
    for (let i = 0; i * lFluteW < container.l; i++) {
        const x1 = i * lFluteW;
        const x2 = Math.min(container.l, (i + 0.5) * lFluteW);
        const x3 = Math.min(container.l, (i + 1) * lFluteW);

        // Inner panel (z = h)
        const p1 = [{x: x1, y: 0, z: container.h}, {x: x2, y: 0, z: container.h}, {x: x2, y: container.w, z: container.h}, {x: x1, y: container.w, z: container.h}];
        // Join panel
        const p2 = [{x: x2, y: 0, z: container.h}, {x: x2, y: 0, z: container.h + lFluteDepth}, {x: x2, y: container.w, z: container.h + lFluteDepth}, {x: x2, y: container.w, z: container.h}];
        // Outer panel (z = h + lFluteDepth)
        const p3 = [{x: x2, y: 0, z: container.h + lFluteDepth}, {x: x3, y: 0, z: container.h + lFluteDepth}, {x: x3, y: container.w, z: container.h + lFluteDepth}, {x: x2, y: container.w, z: container.h + lFluteDepth}];
        // Join panel
        const p4 = [{x: x3, y: 0, z: container.h + lFluteDepth}, {x: x3, y: 0, z: container.h}, {x: x3, y: container.w, z: container.h}, {x: x3, y: container.w, z: container.h + lFluteDepth}];

        [
            {pts: p1, norm: {x: 0, y: 0, z: 1}},
            {pts: p2, norm: {x: 1, y: 0, z: 0}},
            {pts: p3, norm: {x: 0, y: 0, z: 1}},
            {pts: p4, norm: {x: -1, y: 0, z: 0}}
        ].forEach(f => {
            const projPoints = f.pts.map(project);
            const avgZ = projPoints.reduce((sum, p) => sum + p.z, 0) / 4;
            const shade = getShading(f.norm);
            const col = d3.color('#e2e8f0').brighter(shade - 0.95).toString();
            allFaces.push({
                points: projPoints,
                color: col,
                opacity: pdfRenderConfig?.labels ? 0.01 : 0.02, // Clear view transparent roof
                depth: avgZ,
                itemInfo: null,
                itemInstanceId: null,
                stroke: '#cbd5e1',
                strokeWidth: 0.4,
                strokeOpacity: 0.15
            });
        });
    }

    // Rear cargo doors: Left Door is CLOSED, Right Door is OPEN swinging wide outward
    const doorThickness = 4;
    const doorL = container.w * 0.485;

    // LEFT DOOR (CLOSED): Sits flat in the rear frame
    const leftDoorConfig = { x: container.l - doorThickness / 2, y: 0, z: 0, l: doorThickness, w: container.w * 0.495, h: container.h };
    // RIGHT DOOR (OPEN): Swung open 90 degrees outward
    const rightDoorConfig = { x: container.l, y: container.w + 1, z: 0, l: doorL, w: doorThickness, h: container.h };

    const leftDoorFaces = createCuboid(leftDoorConfig, '#cbd5e1', pdfRenderConfig ? 0.08 : 0.2, null, 'left-door');
    leftDoorFaces.forEach(f => {
        f.stroke = '#94a3b8';
        f.strokeWidth = 0.5;
        f.strokeOpacity = 0.45;
    });
    allFaces.push(...leftDoorFaces);

    const rightDoorFaces = createCuboid(rightDoorConfig, '#cbd5e1', pdfRenderConfig ? 0.08 : 0.2, null, 'right-door');
    rightDoorFaces.forEach(f => {
        f.stroke = '#94a3b8';
        f.strokeWidth = 0.5;
        f.strokeOpacity = 0.45;
    });
    allFaces.push(...rightDoorFaces);

    // Industrial dual locking bars (rods) on each door (customized for flat closed left door and open right door)
    // Left closed door locking bars (facing the viewer at rear)
    const leftRod1 = { x: container.l + 1.2, y: container.w * 0.16, z: -2, l: 2, w: 2, h: container.h + 4 };
    const leftRod2 = { x: container.l + 1.2, y: container.w * 0.36, z: -2, l: 2, w: 2, h: container.h + 4 };
    
    // Right open door locking bars (sitting on the swung outer side)
    const rightRod1 = { x: container.l + doorL * 0.35, y: container.w + doorThickness + 0.5, z: -2, l: 3, w: 2, h: container.h + 4 };
    const rightRod2 = { x: container.l + doorL * 0.75, y: container.w + doorThickness + 0.5, z: -2, l: 3, w: 2, h: container.h + 4 };

    const steelRodColor = '#94a3b8'; // Stainless galvanized silver look
    const leftRod1Faces = createCuboid(leftRod1, steelRodColor, pdfRenderConfig ? 0.4 : 0.9, null, 'left-door-rod-1');
    const leftRod2Faces = createCuboid(leftRod2, steelRodColor, pdfRenderConfig ? 0.4 : 0.9, null, 'left-door-rod-2');
    const rightRod1Faces = createCuboid(rightRod1, steelRodColor, pdfRenderConfig ? 0.4 : 0.9, null, 'right-door-rod-1');
    const rightRod2Faces = createCuboid(rightRod2, steelRodColor, pdfRenderConfig ? 0.4 : 0.9, null, 'right-door-rod-2');

    [leftRod1Faces, leftRod2Faces, rightRod1Faces, rightRod2Faces].forEach(facesGroup => {
        facesGroup.forEach(f => {
            f.stroke = '#475569';
            f.strokeWidth = 0.6;
            f.strokeOpacity = 0.85;
        });
        allFaces.push(...facesGroup);
    });

    // Sleek secure lock handles on both rods
    const lHandle1 = { x: container.l + 2.2, y: container.w * 0.16, z: container.h * 0.4, l: 2, w: 10, h: 2 };
    const lHandle2 = { x: container.l + 2.2, y: container.w * 0.36, z: container.h * 0.4, l: 2, w: -10, h: 2 };
    const rHandle = { x: container.l + doorL * 0.30, y: container.w + doorThickness + 2, z: container.h * 0.4, l: 15, w: 2, h: 2 };
    
    const lHandle1Faces = createCuboid(lHandle1, '#475569', 1.0, null, 'left-door-handle-1');
    const lHandle2Faces = createCuboid(lHandle2, '#475569', 1.0, null, 'left-door-handle-2');
    const rHandleFaces = createCuboid(rHandle, '#475569', 1.0, null, 'right-door-handle');

    [lHandle1Faces, lHandle2Faces, rHandleFaces].forEach(facesGroup => {
        facesGroup.forEach(f => {
            f.stroke = '#334155';
            f.strokeWidth = 0.5;
            f.strokeOpacity = 0.9;
        });
        allFaces.push(...facesGroup);
    });

    
    allFaces.sort((a, b) => b.depth - a.depth); // Painter's algorithm

    chart.append('g').selectAll('path')
      .data(allFaces)
      .enter().append('path')
      .attr('d', d => d3.line().x((p: any) => p.x).y((p: any) => p.y)(d.points) + 'Z')
      .attr('fill', d => d.color)
      .attr('fill-opacity', d => d.opacity)
      .attr('stroke', d => {
          if (d.itemInfo) {
              return d3.color(d.color).darker(1.6).toString(); // Darker crisp contrast borders for packed items
          }
          return d.stroke || d3.color(d.color).darker(2).toString();
      })
      .attr('stroke-width', d => {
          if (d.itemInfo) {
              return 1.8; // Bold outlines on cargo items so stacking is clearly defined
          }
          return d.strokeWidth !== undefined ? d.strokeWidth : 0.5;
      })
      .attr('stroke-opacity', d => {
          if (d.itemInfo) {
              return 0.95;
          }
          return d.strokeOpacity !== undefined ? d.strokeOpacity : 0.8;
      })
      .style('cursor', d => d.itemInfo ? 'pointer' : 'default')
      .attr('data-item-id', d => d.itemInfo ? d.itemInstanceId : null)
      .on('mouseover', function(event, d) {
          if (d.itemInfo && !pdfRenderConfig) {
              chart.selectAll(`[data-item-id='${d.itemInstanceId}']`)
                .attr('stroke', '#FBBF24')
                .attr('stroke-width', 2.5)
                .attr('stroke-opacity', 1.0);
          }
      })
      .on('mouseout', function(event, d) {
          if (d.itemInfo && !pdfRenderConfig) {
              chart.selectAll(`[data-item-id='${d.itemInstanceId}']`)
                .attr('stroke', (faceData: any) => d3.color(faceData.color).darker(1.6).toString())
                .attr('stroke-width', 1.8)
                .attr('stroke-opacity', 0.95);
          }
      })
      .on('click', (event, d) => {
          if (d.itemInfo && !pdfRenderConfig) {
              event.stopPropagation();
              const content = `
                  <div style="font-weight: 600; margin-bottom: 4px;">${d.itemInfo.name}</div>
                  <div><strong>Dims:</strong> ${d.itemInfo.l} x ${d.itemInfo.w} x ${d.itemInfo.h} cm</div>
                  <div><strong>Weight:</strong> ${d.itemInfo.weight} kg</div>
              `;
              const svgRect = svgRef.current.getBoundingClientRect();
              setTooltip({
                  visible: true,
                  content,
                  x: event.clientX - svgRect.left,
                  y: event.clientY - svgRect.top,
              });
          }
      });
    
    if (pdfRenderConfig?.labels && itemSummaryTable) {
        const labelsData: any[] = [];
        loadedItems.forEach(itemType => {
            const summaryRow = itemSummaryTable.find(row => row.description === itemType.name);
            const labelText = summaryRow ? summaryRow.code : itemType.name;
            if (!labelText) return;

            itemType.placements.forEach(placement => {
                const { x, y, z, l, w, h } = placement;
                const centerPoint = { x: x + l / 2, y: y + w / 2, z: z + h / 2 };
                const projectedCenter = project(centerPoint);

                const p1 = project({x, y: y + w/2, z: z + h/2});
                const p2 = project({x: x+l, y: y+w/2, z: z+h/2});
                const projectedWidth = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                const fontSize = Math.max(8, Math.min(18, projectedWidth / 9)); // Smaller font size for better fit

                labelsData.push({
                    x: projectedCenter.x,
                    y: projectedCenter.y,
                    text: labelText,
                    fontSize: fontSize
                });
            });
        });

        const labelsGroup = chart.append('g').attr('class', 'labels-group');
        
        labelsGroup.selectAll('text')
            .data(labelsData)
            .enter()
            .append('text')
            .attr('x', d => d.x)
            .attr('y', d => d.y)
            .attr('dy', '0.35em') // Vertically center
            .attr('font-family', 'sans-serif')
            .attr('font-size', d => `${d.fontSize}px`)
            .attr('font-weight', 'bold')
            .attr('text-anchor', 'middle')
            .attr('fill', 'black')
            .style('paint-order', 'stroke')
            .style('stroke', 'rgba(255,255,255,0.85)')
            .style('stroke-width', '3px')
            .style('stroke-linecap', 'butt')
            .style('stroke-linejoin', 'miter')
            .style('pointer-events', 'none')
            .text((d: any) => d.text);
    }

  }, [container, loadedItems, colorScale, cargoItems, itemSummaryTable, pdfRenderConfig]);

  useEffect(() => {
    rotation.current = { yaw: 0, pitch: -75 };
    zoom.current = 1.0;
    drawScene();
  }, [container, loadedItems, drawScene]);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    if (!svg.node()) return;

    const drag = d3.drag().on('drag', (event: any) => {
      if (pdfRenderConfig) return;
      rotation.current.yaw = (rotation.current.yaw + event.dx * 0.5) % 360;
      rotation.current.pitch = (rotation.current.pitch - event.dy * 0.5) % 360;
      drawScene();
    });

    svg.on('wheel', (event: any) => {
      if (pdfRenderConfig) return;
      event.preventDefault();
      zoom.current = Math.max(0.2, Math.min(5, zoom.current - event.deltaY * 0.001));
      drawScene();
    });

    svg.call(drag);

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      window.requestAnimationFrame(() => {
        if (svgRef.current) {
          drawScene();
        }
      });
    });
    resizeObserver.observe(svg.node().parentElement);

    drawScene();

    return () => {
        resizeObserver.disconnect();
        svg.on('.drag', null);
        svg.on('wheel', null);
    };
  }, [drawScene, pdfRenderConfig]);
  
  const handleContainerClick = () => {
    if (tooltip?.visible) {
        setTooltip(null);
    }
  };

  return (
    <div className="w-full h-full bg-brand-background rounded-lg overflow-hidden flex items-center justify-center cursor-move relative" onClick={handleContainerClick}>
      {/* 3D View Presets Controller Overlay */}
      {!pdfRenderConfig && (
        <div className="absolute top-4 left-4 flex flex-wrap md:flex-row bg-[#1e1e38]/90 border border-[#333659] rounded-lg p-1.5 gap-1 shadow-2xl z-20" onClick={(e) => e.stopPropagation()}>
          <button
            id="btn-view-iso"
            onClick={() => {
              rotation.current = { yaw: 220, pitch: -35 };
              zoom.current = 1.0;
              drawScene();
            }}
            className="px-2.5 py-1.5 text-xs font-semibold text-indigo-200 hover:text-white hover:bg-[#333659] rounded transition duration-150 flex items-center gap-1"
          >
            <span>🌐</span> Isometric View
          </button>
          <button
            id="btn-view-top"
            onClick={() => {
              rotation.current = { yaw: 90, pitch: 0 };
              zoom.current = 1.0;
              drawScene();
            }}
            className="px-2.5 py-1.5 text-xs font-semibold text-indigo-200 hover:text-white hover:bg-[#333659] rounded transition duration-150 flex items-center gap-1"
          >
            <span>📐</span> Top-Down View
          </button>
          <button
            id="btn-view-side"
            onClick={() => {
              rotation.current = { yaw: 0, pitch: -90 };
              zoom.current = 1.0;
              drawScene();
            }}
            className="px-2.5 py-1.5 text-xs font-semibold text-indigo-200 hover:text-white hover:bg-[#333659] rounded transition duration-150 flex items-center gap-1"
          >
            <span>🚪</span> Side View
          </button>

        </div>
      )}

      <svg ref={svgRef}></svg>
      {tooltip?.visible && (
        <div
            style={{
                position: 'absolute',
                left: `${tooltip.x}px`,
                top: `${tooltip.y}px`,
                backgroundColor: '#1C1D33',
                color: '#E0E7FF',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #333659',
                fontSize: '13px',
                lineHeight: '1.4',
                pointerEvents: 'none',
                transform: 'translate(15px, 15px)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                whiteSpace: 'nowrap',
                zIndex: 10,
            }}
            dangerouslySetInnerHTML={{ __html: tooltip.content }}
        />
      )}
    </div>
  );
};

export default Visualization3D;
