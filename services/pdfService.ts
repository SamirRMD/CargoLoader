
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { LoadingPlan, Container } from '../types';

// Extend jsPDF with autoTable
interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => jsPDF;
}

// Helper function for A4 instructions
const addWrappedText = (doc: jsPDF, text: string, x: number, y: number, maxWidth: number, options: any = {}) => {
  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, x, y, options);
  // Calculate height based on number of lines and line height
  return (lines.length * doc.getLineHeight()) / doc.internal.scaleFactor;
};


export const generateInstructionsPdf = async (plan: LoadingPlan, container: Container) => {
  const doc = new jsPDF('p', 'mm', 'a4') as jsPDFWithAutoTable;
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let yPos = margin;

  // Header
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('Container Loading Instructions', pageWidth / 2, yPos, { align: 'center' });
  yPos += 8;

  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor('#4A55A2'); // brand-primary
  doc.text(container.name, pageWidth / 2, yPos, { align: 'center' });
  yPos += 8;
  doc.setTextColor(0, 0, 0); // Reset color

  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 10;

  // Packed Items Table
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Packed Items Overview', margin, yPos);
  yPos += 8;

  const tableHead = [['Code', 'Description', 'Qty/Pack', 'Pack Instr.', 'Lift Method', 'Weight/Pack']];
  const tableBody = plan.itemSummaryTable.map(item => [
      item.code,
      item.description,
      item.qtyPerPack,
      item.packingInstruction,
      item.liftingMethod,
      item.weightPerPack
  ]);

  doc.autoTable({
      head: tableHead,
      body: tableBody,
      startY: yPos,
      theme: 'grid',
      headStyles: {
          fillColor: [74, 85, 162] // brand-primary
      },
      styles: {
          fontSize: 8,
          cellPadding: 2,
      },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  // Stats
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Statistics', margin, yPos);
  yPos += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Volume Utilization: ${plan.volumeUtilizationPercentage.toFixed(1)}%`, margin, yPos);
  doc.text(`Total Loaded Weight: ${plan.totalLoadedWeight.toLocaleString()} kg`, margin + 70, yPos);
  yPos += 6;
  doc.text(`Remaining Capacity: ${plan.remainingWeightCapacity.toLocaleString()} kg`, margin, yPos);
  yPos += 10;

  // Loading Steps
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Loading Steps', margin, yPos);
  yPos += 8;

  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  
  plan.loadingSteps.forEach((step, index) => {
    if (yPos > pageHeight - margin) {
      doc.addPage();
      yPos = margin;
    }
    const stepText = `${index + 1}. ${step}`;
    const textHeight = addWrappedText(doc, stepText, margin + 5, yPos, pageWidth - margin * 2 - 5);
    yPos += textHeight + 4;
  });

  // Unloaded Items
  if (plan.unloadedItems && plan.unloadedItems.length > 0) {
    if (yPos > pageHeight - margin * 3) {
      doc.addPage();
      yPos = margin;
    }
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Unloaded Items', margin, yPos);
    yPos += 8;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    plan.unloadedItems.forEach(item => {
        if (yPos > pageHeight - margin) {
          doc.addPage();
          yPos = margin;
        }
        const text = `- ${item.quantity}x "${item.name}" (Reason: ${item.reason})`;
        const textHeight = addWrappedText(doc, text, margin, yPos, pageWidth - margin * 2);
        yPos += textHeight + 3;
    });
  }

  doc.save(`Loading-Instructions-${container.name.replace(/\s/g, '_')}.pdf`);
};


export const generateLayoutPdf = async (canvas: HTMLCanvasElement, plan: LoadingPlan, container: Container) => {
    const imgData = canvas.toDataURL('image/png');
    
    const doc = new jsPDF('l', 'mm', 'a3');
    const pdfWidth = doc.internal.pageSize.getWidth();
    const pdfHeight = doc.internal.pageSize.getHeight();
    const margin = 15;

    // Header
    let yPos = margin;
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('Container Layout', pdfWidth / 2, yPos, { align: 'center' });
    yPos += 8;
    
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor('#4A55A2'); // brand-primary
    doc.text(container.name, pdfWidth / 2, yPos, { align: 'center' });
    doc.setTextColor(0, 0, 0); // Reset color
    yPos += 4;
    
    doc.setLineWidth(0.5);
    doc.line(margin, yPos, pdfWidth - margin, yPos);
    
    // Layout
    const imageSectionWidth = pdfWidth * 0.7 - (margin * 1.5);
    const legendSectionWidth = pdfWidth - imageSectionWidth - (margin * 2.5);
    const imageX = margin;
    const legendX = imageX + imageSectionWidth + margin;

    const contentStartY = yPos + 5;
    const contentHeight = pdfHeight - contentStartY - margin;

    // Add Image
    const imgProps = doc.getImageProperties(imgData);
    const aspectRatio = imgProps.width / imgProps.height;
    let imgWidth = imageSectionWidth;
    let imgHeight = imgWidth / aspectRatio;
    if (imgHeight > contentHeight) {
        imgHeight = contentHeight;
        imgWidth = imgHeight * aspectRatio;
    }
    const imageY = contentStartY + (contentHeight - imgHeight) / 2;
    doc.addImage(imgData, 'PNG', imageX, imageY, imgWidth, imgHeight);

    // Add Legend
    let legendY = contentStartY + 5;
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Legend', legendX, legendY);
    legendY += 10;
    
    const D3_CATEGORY10_COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];
    const uniqueItemNames = [...new Set(plan.loadedItems.map(item => item.name))];
    const colorScale = (name: string) => D3_CATEGORY10_COLORS[uniqueItemNames.indexOf(name) % D3_CATEGORY10_COLORS.length];

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    
    uniqueItemNames.forEach(name => {
        if (legendY > pdfHeight - margin - 10) return; // Stop if legend overflows

        const color = colorScale(name);
        const summaryItem = plan.itemSummaryTable.find(item => item.description === name);
        const loadedItem = plan.loadedItems.find(item => item.name === name);
        const quantity = loadedItem ? loadedItem.placements.length : 0;
        
        let text = summaryItem ? `${summaryItem.code}: ${summaryItem.description}` : name;
        if(quantity > 0) {
            text += ` (x ${quantity} packs)`;
        }
        
        doc.setFillColor(color.substring(1)); // jsPDF needs hex without '#'
        doc.rect(legendX, legendY - 4, 8, 8, 'F'); // Color swatch
        
        const textHeight = addWrappedText(doc, text, legendX + 12, legendY, legendSectionWidth - 12);
        
        legendY += textHeight + 6; // Spacing for next item
    });


    doc.save('Container-Layout-Visual.pdf');
};
